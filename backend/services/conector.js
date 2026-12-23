// explicación del archivo: CONECTOR para la app de cuidadoras (la app se hace después: esto deja lista la parte del servidor).
//
// Cómo funciona (pensado para cumplir la Ley 25.326 de Protección de Datos Personales y la Ley 26.529 de Derechos del Paciente):
//   - Viene APAGADO. Se prende con CONECTOR_CUIDADORAS=activo en Render. Apagado, las rutas responden 404.
//   - Las directoras crean la cuenta y le pasan a la cuidadora un CÓDIGO de un solo uso (vence en 24 horas). Ella lo escribe en
//     su app, elige un PIN y recibe una LLAVE que no vence: entra una sola vez. De código, PIN y llave se guarda solo el "hash".
//   - El celular queda registrado a su nombre. Si reinstala la app, el servidor lo reconoce y pide solo el PIN: no se puede
//     usar otra cuenta en ese celular. Si cambia de celular, una directora le da un código nuevo.
//   - Si con su llave se intenta algo que la app nunca hace, la cuenta se bloquea sola (ver services/seguridad.js).
//   - Cada llave sirve solo para los datos de ESA cuidadora: sus guardias y sus pagos. Nunca ve otras cuidadoras.
//   - Antes de ver cualquier dato, la cuidadora tiene que aceptar el aviso de privacidad (consentimiento informado,
//     art. 5 y 6 de la Ley 25.326). Queda registrado con la versión del texto y la fecha. Lo puede retirar cuando quiera.
//   - Del paciente se manda lo MÍNIMO para trabajar (nombre, dirección, localidad y a quién llamar en una emergencia).
//     NO se mandan diagnóstico, tratamiento, obra social, n° de afiliado ni datos de la familia: son datos de salud
//     (datos sensibles, art. 2 y 7 Ley 25.326) y quedan solo en la app de las directoras.
//   - Las directoras pueden cortar el acceso de una cuidadora en cualquier momento (por ejemplo, si deja la agencia).
//   - Ubicación (GPS): solo en el momento de tocar "Llegué" o "Me voy", con permiso aparte que se puede negar. Nunca
//     seguimiento continuo (ver services/fichajes.js).
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import pool, { transaccion } from '../config/conexion.js';
import { ErrorHttp } from '../config/utiles.js';
import { DIAS_UBICACION } from './fichajes.js';
import { avisar, bloquear, hash, pedidoConInyeccion, textoAlerta } from './seguridad.js';

export const VERSION_API = 1;
const HORAS_CODIGO = 24;
const INTENTOS_PIN = 5;

// Lo primero que lee la cuidadora: qué hace la app, cómo se usa y qué datos se juntan. "## " es un subtítulo.
// Si se cambia el texto, se sube la versión y cada cuidadora lo tiene que aceptar de nuevo.
// BORRADOR: un/a abogado/a lo tiene que revisar antes de usar la app con cuidadoras reales (eso lo resuelve la agencia, no va en el texto).
export const AVISO_PRIVACIDAD = {
  version: '2026-12-borrador-4',
  texto: [
    '## Para qué sirve la app',
    'Para que veas tus guardias (día, horario, paciente y dirección), marques cuándo llegás y cuándo te vas, y sepas qué guardias están pagadas y cuáles faltan pagar.',
    '## Cómo se usa',
    '1. Al llegar al domicilio, tocá «Llegué».\n2. Al terminar, tocá «Me voy».\n3. La guardia terminada queda con el pago pendiente. Cuando la agencia registra el pago, ves qué día fue, si fue por transferencia o en efectivo y quién lo hizo.',
    'Si no tenés internet, marcá igual: se guarda en el celular y se manda solo después.',
    '## Qué datos se juntan',
    '• Tu nombre y tu teléfono.\n• Tus guardias: día, horario, paciente y localidad.\n• La hora en que tocaste «Llegué» y «Me voy», y dónde estabas en ese momento.\n• Tus pagos: fecha, monto, horas, medio y quién pagó.\n• El modelo y un identificador de tu celular, y cuándo usaste la app, para que nadie más entre con tu cuenta.',
    `La ubicación se toma solo cuando tocás esos dos botones y si le das permiso. La app no te sigue durante la guardia ni cuando está cerrada. El lugar se borra a los ${DIAS_UBICACION} días; la hora queda. Si no querés darla, podés marcar igual: la agencia ve que falta la ubicación.`,
    '## Qué va en los informes de la agencia',
    'Los días y las horas que trabajaste, con qué paciente, en qué localidad, el tipo de guardia, el valor de la hora, el total y los pagos. La ubicación no va en los informes.',
    '## Quién ve tus datos',
    'La agencia para la que trabajás, que es la responsable de cuidarlos, y quien mantiene la app. No se venden ni se usan para otra cosa. Otras cuidadoras no los ven.',
    'Si alguien intenta entrar a tu cuenta o hacer algo raro con ella, la app la pausa y le avisa a la agencia y a quien mantiene la app.',
    '## Los datos del paciente',
    'Vas a ver solo lo necesario para la guardia: nombre, dirección y a quién llamar en una emergencia. Es información privada: no la compartas.',
    '## Qué podés pedir',
    'Podés pedirle a la agencia ver, corregir o borrar tus datos (Ley 25.326). Tiene 10 días corridos para mostrártelos y 5 días hábiles para corregirlos o borrarlos. Si no responde, podés reclamar en la Agencia de Acceso a la Información Pública (AAIP).',
    'También podés dejar de usar la app cuando quieras: en Configuración, tocá «Retirar mi consentimiento».'
  ].join('\n\n')
};

// Código fácil de dictar por teléfono: 8 letras/números sin los que se confunden (0/O, 1/I/L).
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const nuevoCodigo = () => {
  const bytes = crypto.randomBytes(8);
  const t = Array.from(bytes, (b) => LETRAS[b % LETRAS.length]).join('');
  return `${t.slice(0, 4)}-${t.slice(4)}`;
};
const limpiarCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Identificador del celular: lo manda la app (en Android, el ANDROID_ID, que no cambia al reinstalar). Se guarda solo el hash.
// Se puede falsificar, así que nunca alcanza para entrar: siempre va junto con el código, el PIN o la llave.
const leerDispositivo = (d) => {
  const id = typeof d?.id === 'string' ? d.id.trim() : '';
  if (id.length < 8 || id.length > 200) throw new ErrorHttp(400, 'No se pudo identificar el celular');
  return { hash: hash(id), nombre: String(d.modelo || '').trim().slice(0, 80) || 'Celular sin nombre' };
};

// El PIN son 6 números, sin los más fáciles de adivinar. Se guarda con scrypt (lento a propósito para quien quiera probar todos).
const scrypt = promisify(crypto.scrypt);
const leerPin = (v) => {
  const pin = String(v ?? '');
  if (!/^\d{6}$/.test(pin)) throw new ErrorHttp(400, 'El PIN tiene que tener 6 números');
  return pin;
};
const pinFacil = (pin) => /^(\d)\1{5}$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);
const hashPin = async (pin) => {
  const sal = crypto.randomBytes(16);
  return `${sal.toString('hex')}:${(await scrypt(pin, sal, 32)).toString('hex')}`;
};
const pinCorrecto = async (pin, guardado) => {
  const [sal, esperado] = String(guardado || '').split(':');
  if (!sal || !esperado) return false;
  return crypto.timingSafeEqual(await scrypt(pin, Buffer.from(sal, 'hex'), 32), Buffer.from(esperado, 'hex'));
};
const errorBloqueada = () => new ErrorHttp(403, 'Tu acceso está en pausa. Comunicate con la agencia.', { bloqueada: true });

// ---------- lado directoras ----------
// Crea la cuenta (si no la tenía) y un código de un solo uso. También sirve si cambió de celular o se olvidó el PIN.
export async function crearCodigo(idCuidador) {
  const [[cuidador]] = await pool.query('SELECT id, nombre_completo FROM cuidadores WHERE id = ? AND eliminado = 0 AND activo = 1', [idCuidador]);
  if (!cuidador) throw new ErrorHttp(404, 'No existe esa cuidadora (o está dada de baja). Si la acabás de cargar, sincronizá y probá de nuevo.');
  const codigo = nuevoCodigo();
  await transaccion(async (c) => {
    await c.query('INSERT IGNORE INTO cuentas_cuidadoras (id_cuidador) VALUES (?)', [idCuidador]);
    const [[cuenta]] = await c.query('SELECT bloqueada FROM cuentas_cuidadoras WHERE id_cuidador = ? FOR UPDATE', [idCuidador]);
    if (cuenta.bloqueada) throw new ErrorHttp(409, 'La cuenta está bloqueada. Desbloqueala antes de darle un código.');
    // Vale solo el último código: los anteriores sin usar se anulan.
    await c.query('UPDATE accesos_cuidadoras SET revocado = NOW(), codigo_hash = NULL WHERE id_cuidador = ? AND llave_hash IS NULL AND revocado IS NULL', [idCuidador]);
    await c.query(
      'INSERT INTO accesos_cuidadoras (id, id_cuidador, codigo_hash, codigo_vence) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))',
      [crypto.randomUUID(), idCuidador, hash(limpiarCodigo(codigo)), HORAS_CODIGO]
    );
  });
  return { codigo, horas: HORAS_CODIGO, cuidadora: cuidador.nombre_completo };
}

// Estado de cada cuenta: bloqueada | activa | sin-sesion (celular registrado, tiene que poner el PIN) | codigo (falta que entre) | sin-codigo
export async function listarCuentas() {
  const [filas] = await pool.query(
    `SELECT c.id AS id_cuidador, c.nombre_completo AS cuidadora, cu.dispositivo, cu.motivo_bloqueo,
            DATE_FORMAT(cu.registrado, '%Y-%m-%d %H:%i') AS registrado, DATE_FORMAT(cu.bloqueada, '%Y-%m-%d %H:%i') AS bloqueada,
            (SELECT DATE_FORMAT(MAX(a.ultimo_uso), '%Y-%m-%d %H:%i') FROM accesos_cuidadoras a WHERE a.id_cuidador = c.id) AS ultimo_uso,
            EXISTS (SELECT 1 FROM accesos_cuidadoras a WHERE a.id_cuidador = c.id AND a.llave_hash IS NOT NULL AND a.revocado IS NULL) AS con_sesion,
            EXISTS (SELECT 1 FROM accesos_cuidadoras a WHERE a.id_cuidador = c.id AND a.codigo_hash IS NOT NULL AND a.revocado IS NULL AND a.codigo_vence >= NOW()) AS con_codigo
       FROM cuentas_cuidadoras cu JOIN cuidadores c ON c.id = cu.id_cuidador
      WHERE c.eliminado = 0 AND c.activo = 1 ORDER BY c.nombre_completo`
  );
  return filas.map(({ con_sesion: sesion, con_codigo: codigo, ...f }) => ({
    ...f,
    motivo: f.motivo_bloqueo ? (f.motivo_bloqueo === 'manual' ? 'La bloqueó una directora.' : textoAlerta(f.motivo_bloqueo)) : null,
    codigo_pendiente: Boolean(codigo),
    estado: f.bloqueada ? 'bloqueada' : sesion ? 'activa' : codigo ? 'codigo' : f.registrado ? 'sin-sesion' : 'sin-codigo'
  }));
}

const exigirCuenta = async (idCuidador) => {
  const [[cuenta]] = await pool.query('SELECT id_cuidador FROM cuentas_cuidadoras WHERE id_cuidador = ?', [idCuidador]);
  if (!cuenta) throw new ErrorHttp(404, 'Esa cuidadora no tiene cuenta');
};
export async function bloquearAMano(idCuidador) {
  await exigirCuenta(idCuidador);
  await bloquear(idCuidador, { tipo: 'manual', manual: true });
}
// Al desbloquear, la cuidadora vuelve a entrar con su PIN desde su celular registrado (la llave vieja no revive: pudo ser copiada).
export async function desbloquear(idCuidador) {
  await exigirCuenta(idCuidador);
  await transaccion(async (c) => {
    await c.query('UPDATE cuentas_cuidadoras SET bloqueada = NULL, motivo_bloqueo = NULL WHERE id_cuidador = ?', [idCuidador]);
    await c.query('UPDATE alertas_seguridad SET vista = NOW() WHERE id_cuidador = ? AND vista IS NULL', [idCuidador]);
  });
}
// Deja libre el celular (por ejemplo, si lo va a usar otra cuidadora). Para volver a entrar hace falta un código nuevo.
export async function liberarCelular(idCuidador) {
  await exigirCuenta(idCuidador);
  await transaccion(async (c) => {
    await c.query('UPDATE cuentas_cuidadoras SET dispositivo_hash = NULL, dispositivo = NULL, registrado = NULL, pin_hash = NULL, pin_intentos = 0 WHERE id_cuidador = ?', [idCuidador]);
    await c.query('UPDATE accesos_cuidadoras SET revocado = NOW(), codigo_hash = NULL WHERE id_cuidador = ? AND revocado IS NULL', [idCuidador]);
  });
}

// ---------- lado cuidadora: entrar ----------
// Una sola sesión por cuenta: la llave nueva corta las anteriores.
const nuevaLlave = async (c, idCuidador, dispositivo, idAcceso = null) => {
  const llave = crypto.randomBytes(32).toString('base64url');
  await c.query('UPDATE accesos_cuidadoras SET revocado = NOW() WHERE id_cuidador = ? AND llave_hash IS NOT NULL AND revocado IS NULL', [idCuidador]);
  if (idAcceso) {
    // El código se borra: sirve una sola vez.
    await c.query('UPDATE accesos_cuidadoras SET llave_hash = ?, codigo_hash = NULL, vinculado = NOW(), dispositivo = ? WHERE id = ?', [hash(llave), dispositivo, idAcceso]);
  } else {
    await c.query('INSERT INTO accesos_cuidadoras (id, id_cuidador, llave_hash, vinculado, dispositivo) VALUES (?, ?, ?, NOW(), ?)', [crypto.randomUUID(), idCuidador, hash(llave), dispositivo]);
  }
  return llave;
};

// Primera vez (o celular nuevo): código de la agencia + PIN que elige la cuidadora. El celular queda registrado a su nombre.
export async function vincular({ codigo, pin: pinCrudo, dispositivo: d } = {}) {
  const limpio = limpiarCodigo(codigo);
  if (limpio.length !== 8) throw new ErrorHttp(400, 'El código tiene 8 letras y números');
  const pin = leerPin(pinCrudo);
  if (pinFacil(pin)) throw new ErrorHttp(400, 'Ese PIN es muy fácil de adivinar. Elegí otro.');
  const celular = leerDispositivo(d);
  const pinHash = await hashPin(pin);
  const r = await transaccion(async (c) => {
    const [[acceso]] = await c.query(
      `SELECT a.id, a.id_cuidador, cu.bloqueada, c.nombre_completo FROM accesos_cuidadoras a
         JOIN cuentas_cuidadoras cu ON cu.id_cuidador = a.id_cuidador JOIN cuidadores c ON c.id = a.id_cuidador
        WHERE a.codigo_hash = ? AND a.llave_hash IS NULL AND a.revocado IS NULL AND a.codigo_vence >= NOW()
          AND c.eliminado = 0 AND c.activo = 1 FOR UPDATE`,
      [hash(limpio)]
    );
    if (!acceso) throw new ErrorHttp(401, 'El código no es válido o ya venció. Pedile uno nuevo a la agencia.');
    if (acceso.bloqueada) throw errorBloqueada();
    // El celular ya es de otra cuidadora: no se puede cambiar de cuenta (el código queda sin usar).
    const [[duenia]] = await c.query('SELECT id_cuidador, dispositivo FROM cuentas_cuidadoras WHERE dispositivo_hash = ? AND id_cuidador <> ?', [celular.hash, acceso.id_cuidador]);
    if (duenia) return { duenia, intentada: acceso.nombre_completo };
    await c.query(
      'UPDATE cuentas_cuidadoras SET pin_hash = ?, pin_intentos = 0, dispositivo_hash = ?, dispositivo = ?, registrado = NOW() WHERE id_cuidador = ?',
      [pinHash, celular.hash, celular.nombre, acceso.id_cuidador]
    );
    return { llave: await nuevaLlave(c, acceso.id_cuidador, celular.nombre, acceso.id) };
  });
  if (r.duenia) {
    await avisar({ tipo: 'otra-cuenta', id_cuidador: r.duenia.id_cuidador, dispositivo: r.duenia.dispositivo, detalle: `Cuenta que quisieron usar: ${r.intentada}` });
    throw new ErrorHttp(409, 'Este celular ya está registrado con otra cuenta. Hablá con la agencia.');
  }
  return r;
}

// Al reinstalar, la app pregunta si el celular ya está registrado: si lo está, pide solo el PIN (nunca otra cuenta).
export async function celularRegistrado(d) {
  const [[cuenta]] = await pool.query('SELECT id_cuidador FROM cuentas_cuidadoras WHERE dispositivo_hash = ?', [leerDispositivo(d).hash]);
  return Boolean(cuenta);
}

// Volver a entrar en el celular registrado con el PIN. Con 5 PIN equivocados hace falta un código nuevo de la agencia.
export async function reingresar({ pin: pinCrudo, dispositivo: d } = {}) {
  const pin = leerPin(pinCrudo);
  const celular = leerDispositivo(d);
  const r = await transaccion(async (c) => {
    const [[cuenta]] = await c.query(
      `SELECT cu.id_cuidador, cu.pin_hash, cu.pin_intentos, cu.bloqueada, cu.dispositivo FROM cuentas_cuidadoras cu
         JOIN cuidadores c ON c.id = cu.id_cuidador WHERE cu.dispositivo_hash = ? AND c.eliminado = 0 AND c.activo = 1 FOR UPDATE`,
      [celular.hash]
    );
    if (!cuenta) throw new ErrorHttp(404, 'Este celular no está registrado. Pedile un código a la agencia.');
    if (cuenta.bloqueada) throw errorBloqueada();
    if (cuenta.pin_intentos >= INTENTOS_PIN) return { agotado: true };
    if (await pinCorrecto(pin, cuenta.pin_hash)) {
      await c.query('UPDATE cuentas_cuidadoras SET pin_intentos = 0 WHERE id_cuidador = ?', [cuenta.id_cuidador]);
      return { llave: await nuevaLlave(c, cuenta.id_cuidador, cuenta.dispositivo) };
    }
    // Se devuelve (en vez de lanzar el error acá) para que el intento quede contado: un error desharía la transacción.
    await c.query('UPDATE cuentas_cuidadoras SET pin_intentos = pin_intentos + 1 WHERE id_cuidador = ?', [cuenta.id_cuidador]);
    return { quedan: INTENTOS_PIN - cuenta.pin_intentos - 1, cuenta };
  });
  if (r.llave) return r;
  if (r.quedan > 0) throw new ErrorHttp(401, `El PIN no es correcto. Te ${r.quedan === 1 ? 'queda 1 intento' : `quedan ${r.quedan} intentos`}.`);
  if (r.cuenta) await avisar({ tipo: 'pin-equivocado', id_cuidador: r.cuenta.id_cuidador, dispositivo: r.cuenta.dispositivo });
  throw new ErrorHttp(403, 'Se terminaron los intentos. Pedile un código nuevo a la agencia.');
}

// Middleware: lee "Authorization: Bearer <llave>" + "X-Dispositivo: <id del celular>" y deja req.cuidadora.
// Una llave usada desde otro celular quiere decir que la copiaron: se bloquea la cuenta.
export const autenticarCuidadora = async (req, res, next) => {
  try {
    const m = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
    if (!m) throw new ErrorHttp(401, 'Falta la llave de la app de cuidadoras');
    const celular = leerDispositivo({ id: req.get('x-dispositivo') || '' });
    const [[acceso]] = await pool.query(
      `SELECT a.id, a.id_cuidador, a.revocado, cu.bloqueada, cu.dispositivo, cu.dispositivo_hash
         FROM accesos_cuidadoras a JOIN cuentas_cuidadoras cu ON cu.id_cuidador = a.id_cuidador JOIN cuidadores c ON c.id = a.id_cuidador
        WHERE a.llave_hash = ? AND c.eliminado = 0 AND c.activo = 1`,
      [hash(m[1])]
    );
    if (acceso?.bloqueada) throw errorBloqueada();
    if (!acceso || acceso.revocado) throw new ErrorHttp(401, 'La sesión de este celular se cerró. Entrá con tu PIN o pedile un código a la agencia.');
    req.cuidadora = { id_acceso: acceso.id, id_cuidador: acceso.id_cuidador, dispositivo: acceso.dispositivo };
    if (celular.hash !== acceso.dispositivo_hash) {
      await bloquear(acceso.id_cuidador, { tipo: 'llave-copiada', dispositivo: acceso.dispositivo, detalle: `IP desde donde la usaron: ${req.ip}` });
      throw errorBloqueada();
    }
    pool.query('UPDATE accesos_cuidadoras SET ultimo_uso = NOW() WHERE id = ?', [acceso.id]).catch(() => {});
    next();
  } catch (error) {
    next(error);
  }
};

// Middleware (después de autenticar): si el pedido trae una inyección SQL, se bloquea la cuenta.
export const vigilar = async (req, res, next) => {
  try {
    if (!pedidoConInyeccion(req)) return next();
    await bloquear(req.cuidadora.id_cuidador, { tipo: 'inyeccion-sql', dispositivo: req.cuidadora.dispositivo, detalle: `${req.method} ${req.originalUrl.split('?')[0]}` });
    throw errorBloqueada();
  } catch (error) {
    next(error);
  }
};

// Lo mismo en las rutas sin llave: ahí no se sabe quién es, así que se rechaza y se anota sin culpar a nadie.
export const vigilarSinLlave = (req, res, next) => {
  if (!pedidoConInyeccion(req)) return next();
  avisar({ tipo: 'inyeccion-sql', detalle: `Sin cuenta. ${req.method} ${req.originalUrl.split('?')[0]}` });
  next(new ErrorHttp(400, 'Hay datos que no son válidos'));
};

// Rutas que no existen: una sola puede ser una app vieja; 5 en 10 minutos es alguien probando direcciones.
const perdidas = new Map();
export const rutaInexistente = async (req, res, next) => {
  try {
    const { id_cuidador: id, dispositivo } = req.cuidadora;
    const ahora = Date.now();
    const p = perdidas.get(id);
    const cuenta = p && ahora - p.inicio < 10 * 60_000 ? p : { inicio: ahora, n: 0 };
    cuenta.n += 1;
    perdidas.set(id, cuenta);
    if (cuenta.n >= 5) {
      perdidas.delete(id);
      await bloquear(id, { tipo: 'rutas-inventadas', dispositivo, detalle: `Última: ${req.method} ${req.originalUrl.split('?')[0]}` });
      throw errorBloqueada();
    }
    throw new ErrorHttp(404, 'Ruta inexistente');
  } catch (error) {
    next(error);
  }
};

// Lo que detecta la propia app en el celular. Una app modificada bloquea; el root solo se avisa (hay gente que lo tiene por otros motivos).
export async function alertaDesdeLaApp(cuidadora, tipo) {
  const datos = { tipo, dispositivo: cuidadora.dispositivo, detalle: 'Lo informó la app' };
  if (tipo === 'app-modificada') await bloquear(cuidadora.id_cuidador, datos);
  else if (tipo === 'celular-root') await avisar({ ...datos, id_cuidador: cuidadora.id_cuidador });
  else throw new ErrorHttp(400, 'Tipo de alerta desconocido');
}

export async function consentimientoVigente(idCuidador) {
  const [[fila]] = await pool.query(
    'SELECT version_aviso, aceptado FROM consentimientos WHERE id_cuidador = ? AND retirado IS NULL ORDER BY aceptado DESC, id DESC LIMIT 1',
    [idCuidador]
  );
  return fila && fila.version_aviso === AVISO_PRIVACIDAD.version ? fila : null;
}

// Sin consentimiento vigente (de la versión actual del aviso) no se muestra ningún dato.
export const exigirConsentimiento = async (req, res, next) => {
  try {
    if (!(await consentimientoVigente(req.cuidadora.id_cuidador))) {
      throw new ErrorHttp(403, 'Antes de ver tus guardias tenés que leer y aceptar el aviso de privacidad');
    }
    next();
  } catch (error) {
    next(error);
  }
};

export async function aceptarConsentimiento(idCuidador, version) {
  if (version !== AVISO_PRIVACIDAD.version) throw new ErrorHttp(409, 'El aviso de privacidad cambió: volvé a leerlo');
  await pool.query('INSERT INTO consentimientos (id_cuidador, version_aviso) VALUES (?, ?)', [idCuidador, version]);
}

// Retirar el consentimiento también corta la llave de ese celular (art. 6 Ley 25.326: se puede revocar).
export async function retirarConsentimiento(idCuidador, idAcceso) {
  await pool.query('UPDATE consentimientos SET retirado = NOW() WHERE id_cuidador = ? AND retirado IS NULL', [idCuidador]);
  await pool.query('UPDATE accesos_cuidadoras SET revocado = NOW() WHERE id = ?', [idAcceso]);
}

export async function datosPropios(idCuidador) {
  const [[c]] = await pool.query('SELECT id, nombre_completo, telefono, forma_pago FROM cuidadores WHERE id = ?', [idCuidador]);
  return c;
}

// Pago de cada guardia: null = todavía no se registró. El comprobante no se manda: eso lo ven solo las directoras.
// Guardias de la cuidadora, con lo MÍNIMO del paciente (sin datos de salud ni de la familia).
export async function guardiasPropias(idCuidador, desde, hasta) {
  const [filas] = await pool.query(
    `SELECT g.id, DATE_FORMAT(g.ingreso, '%Y-%m-%d %H:%i') AS ingreso, DATE_FORMAT(g.salida, '%Y-%m-%d %H:%i') AS salida,
            g.tipo_guardia, g.estado, g.horas, g.horas_dobles, g.valor_hora, g.localidad,
            p.nombre_completo AS paciente, p.direccion, p.localidad AS localidad_paciente,
            p.emergencia_servicio, p.emergencia_telefono,
            (SELECT f.momento FROM fichajes f WHERE f.id_guardia = g.id AND f.id_cuidador = g.id_cuidador AND f.tipo = 'entrada') AS entrada_real,
            (SELECT f.momento FROM fichajes f WHERE f.id_guardia = g.id AND f.id_cuidador = g.id_cuidador AND f.tipo = 'salida') AS salida_real,
            DATE_FORMAT(pa.fecha, '%Y-%m-%d') AS pago_fecha, pa.medio AS pago_medio, pa.pagado_por AS pago_por
       FROM guardias g LEFT JOIN pacientes p ON p.id = g.id_paciente AND p.eliminado = 0
            LEFT JOIN pagos pa ON pa.id = g.id_pago AND pa.eliminado = 0
      WHERE g.id_cuidador = ? AND g.eliminado = 0 AND g.ingreso >= ? AND g.ingreso < DATE_ADD(?, INTERVAL 1 DAY)
      ORDER BY g.ingreso`,
    [idCuidador, desde, hasta]
  );
  return filas.map(({ pago_fecha: dia, pago_medio: medio, pago_por: por, ...g }) => ({ ...g, pago: dia ? { fecha: dia, medio, pagado_por: por } : null }));
}

export async function pagosPropios(idCuidador) {
  const [filas] = await pool.query(
    `SELECT id, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, monto, horas, medio, concepto, pagado_por,
            DATE_FORMAT(periodo_desde, '%Y-%m-%d') AS periodo_desde, DATE_FORMAT(periodo_hasta, '%Y-%m-%d') AS periodo_hasta
       FROM pagos WHERE id_cuidador = ? AND eliminado = 0 ORDER BY fecha DESC LIMIT 200`,
    [idCuidador]
  );
  return filas;
}
