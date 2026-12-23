// Pruebas de integración: levantan la API real y la prueban contra MySQL/MariaDB.
// Usan una base de PRUEBA (el nombre tiene que contener "test" o "prueba") porque crean y modifican datos.
//   1) Instalá la base:  DB_NAME=badante_test npm run db:datos-prueba
//   2) Corré:            DB_NAME=badante_test npm test
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import 'dotenv/config';

const nombreBD = process.env.MYSQL_ADDON_DB || process.env.DB_NAME || '';
if (!/test|prueba/i.test(nombreBD)) {
  console.error(`Por seguridad las pruebas solo corren en una base cuyo nombre contenga "test" o "prueba" (ahora: "${nombreBD}")`);
  process.exit(1);
}
process.env.SIN_COMPROBAR_BD = '1';
process.env.SIN_ESCUCHAR = '1';
// Las pruebas hacen muchos pedidos seguidos desde la misma compu.
process.env.LIMITE_INGRESOS = '1000';
process.env.LIMITE_PEDIDOS = '5000';
const { default: app } = await import('../index.js');
const { default: pool } = await import('../config/conexion.js');
const { borrarUbicacionesViejas } = await import('../services/fichajes.js');

let servidor;
let base;
// Clave interna al azar solo para las pruebas (el repositorio no tiene ninguna clave escrita).
process.env.CLAVE_APP = `prueba-${crypto.randomBytes(16).toString('hex')}`;
let clave = process.env.CLAVE_APP;
const id = () => crypto.randomUUID();

const llamar = async (metodo, ruta, cuerpo, conClave = true) => {
  const r = await fetch(`${base}/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(conClave && clave ? { 'X-Clave-App': clave } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  return { estado: r.status, datos: await r.json().catch(() => null) };
};

before(async () => {
  servidor = app.listen(0);
  base = `http://localhost:${servidor.address().port}`;
});
after(async () => {
  servidor.close();
  await pool.end();
});

describe('Clave interna de la app (no hay cuentas)', () => {
  it('sin la clave no deja sincronizar', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 }, false);
    assert.equal(r.estado, 401);
  });
  it('con una clave equivocada tampoco', async () => {
    const buena = clave; clave = 'otra-clave-cualquiera-123';
    const r = await llamar('POST', '/sync', { desde: 0 });
    clave = buena;
    assert.equal(r.estado, 401);
  });
  it('con la clave correcta sincroniza', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
  });
  it('la ruta de salud responde sin clave (la usa la app para despertar a Render)', async () => {
    const r = await llamar('GET', '/salud', null, false);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.base, 'ok');
  });
});

describe('Sincronización', () => {
  const cuidador = { id: id(), nombre_completo: 'Cuidadora Sync', edad: 40, localidad: 'Olivos', actualizado_en: Date.now() };
  const paciente = { id: id(), nombre_completo: 'Paciente Sync', id_cuidador: cuidador.id, actualizado_en: Date.now() };
  const guardia = {
    id: id(), id_cuidador: cuidador.id, id_paciente: paciente.id, ingreso: '2026-11-01 19:00', salida: '2026-11-02 07:30',
    tipo_guardia: '12 horas', estado: 'finalizada', valor_hora: 100000 / 24, actualizado_en: Date.now()
  };
  let version = 0;

  it('la primera sincronización baja todo lo que hay', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.ok(r.datos.version > 0);
    assert.ok(r.datos.cambios.cuidadores.length >= 1);
    version = r.datos.version;
  });

  it('sube un cuidador, un paciente y una guardia en un solo viaje; el servidor calcula las horas', async () => {
    // Se mandan "desordenados": el servidor los guarda en el orden correcto (primero el cuidador).
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [guardia], pacientes: [paciente], cuidadores: [cuidador] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.aplicados.length, 3);
    assert.equal(r.datos.rechazados.length, 0);
    const g = r.datos.cambios.guardias.find((x) => x.id === guardia.id);
    assert.equal(g.horas, 12.5);
    assert.equal(g.ingreso, '2026-11-01 19:00');
    version = r.datos.version;
  });

  it('si no hubo cambios no baja nada', async () => {
    const r = await llamar('POST', '/sync', { desde: version });
    assert.deepEqual(r.datos.cambios, {});
    assert.equal(r.datos.version, version);
  });

  it('un cambio viejo no pisa uno más nuevo (gana el último)', async () => {
    const nuevo = { ...cuidador, telefono: '111', actualizado_en: Date.now() + 1000 };
    await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [nuevo] } });
    const viejo = { ...cuidador, telefono: '999', actualizado_en: cuidador.actualizado_en };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [viejo] } });
    assert.equal(r.datos.rechazados.length, 1);
    const enServidor = r.datos.cambios.cuidadores.find((x) => x.id === cuidador.id);
    assert.equal(enServidor.telefono, '111');
    version = r.datos.version;
  });

  it('rechaza una guardia de un cuidador que no existe sin frenar a las demás', async () => {
    const mala = { ...guardia, id: id(), id_cuidador: id(), actualizado_en: Date.now() };
    const buena = { ...guardia, id: id(), ingreso: '2026-11-03 07:00', salida: '2026-11-03 19:00', actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [mala, buena] } });
    assert.equal(r.estado, 200);
    assert.equal(r.datos.aplicados.length, 1);
    assert.equal(r.datos.rechazados.length, 1);
    assert.equal(r.datos.rechazados[0].reintentar, true);
    version = r.datos.version;
  });

  it('rechaza una guardia con la salida antes del ingreso (trigger)', async () => {
    const mala = { ...guardia, id: id(), ingreso: '2026-11-05 19:00', salida: '2026-11-05 07:00', actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [mala] } });
    assert.equal(r.datos.rechazados.length, 1);
    assert.match(r.datos.rechazados[0].motivo, /salida/i);
  });

  it('valida los datos (nombre obligatorio)', async () => {
    const r = await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [{ id: id(), nombre_completo: '  ', actualizado_en: Date.now() }] } });
    assert.equal(r.datos.rechazados.length, 1);
    assert.match(r.datos.rechazados[0].motivo, /nombre completo/i);
  });

  it('registra un pago y marca la guardia como pagada', async () => {
    const pago = { id: id(), id_cuidador: cuidador.id, titular_cuenta: 'Cuidadora Sync', fecha: '2026-11-04', monto: 52083.33, horas: 12.5, medio: 'Transf bancaria', concepto: 'Honorarios', cuenta: 'Santander', actualizado_en: Date.now() };
    const pagada = { ...guardia, id_pago: pago.id, actualizado_en: Date.now() + 5 };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [pagada], pagos: [pago] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const inf = await llamar('GET', '/informes?desde=2026-11-01&hasta=2026-11-30');
    const fila = inf.datos.resumen.find((x) => x.id_cuidador === cuidador.id);
    assert.equal(fila.pagado, 52083.33);
    assert.equal(inf.datos.pagos.some((p) => p.titular_cuenta === 'Cuidadora Sync'), true);
    version = r.datos.version;
  });

  it('una baja lógica viaja a los otros celulares', async () => {
    const baja = { ...paciente, eliminado: 1, actualizado_en: Date.now() + 10 };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { pacientes: [baja] } });
    const p = r.datos.cambios.pacientes.find((x) => x.id === paciente.id);
    assert.equal(p.eliminado, 1);
    const lista = await llamar('GET', '/datos/pacientes');
    assert.equal(lista.datos.some((x) => x.id === paciente.id), false);
  });
});

describe('Archivos (CV y foto)', () => {
  const cuidador = { id: id(), nombre_completo: 'Cuidadora con CV', actualizado_en: Date.now() };
  // Bytes "raros" a propósito (todos los valores 0..255) para comprobar que vuelve exactamente igual.
  const bytes = Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 7) % 256));
  const cv = { id: id(), id_cuidador: cuidador.id, tipo: 'cv', nombre: 'CV Ñandú.pdf', mime: 'application/pdf', tamanio: bytes.length, actualizado_en: Date.now() };

  it('sube el CV dentro de la sincronización, pero /sync no devuelve los bytes', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { cuidadores: [cuidador], archivos: [{ ...cv, contenido: bytes.toString('base64') }] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const fila = r.datos.cambios.archivos.find((x) => x.id === cv.id);
    assert.equal(fila.nombre, 'CV Ñandú.pdf');
    assert.equal('contenido' in fila, false);
  });

  it('se descarga byte por byte igual (JSON y archivo directo)', async () => {
    const r = await llamar('GET', `/archivos/${cv.id}`);
    assert.equal(r.estado, 200);
    assert.ok(Buffer.from(r.datos.contenido, 'base64').equals(bytes));
    const d = await fetch(`${base}/api/archivos/${cv.id}/descargar`, { headers: { 'X-Clave-App': clave } });
    assert.equal(d.headers.get('content-type'), 'application/pdf');
    assert.ok(Buffer.from(await d.arrayBuffer()).equals(bytes));
  });

  it('rechaza un archivo que llegó incompleto y no deja pisar el contenido', async () => {
    const otro = { ...cv, id: id(), tamanio: bytes.length + 1, actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...otro, contenido: bytes.toString('base64') }] } });
    assert.match(r.datos.rechazados[0].motivo, /incompleto/);
    const pisar = { ...cv, actualizado_en: Date.now() + 5, contenido: Buffer.from('otro').toString('base64'), tamanio: 4 };
    await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [pisar] } });
    const d = await llamar('GET', `/archivos/${cv.id}`);
    assert.ok(Buffer.from(d.datos.contenido, 'base64').equals(bytes));
    assert.equal(d.datos.tamanio, bytes.length);
  });
  it('guarda antecedentes con fecha de emisión y recomendaciones escritas sin archivo', async () => {
    const pdf = Buffer.from('%PDF-1.4 certificado');
    const ant = { id: id(), id_cuidador: cuidador.id, tipo: 'antecedentes', nombre: 'Antecedentes.pdf', mime: 'application/pdf', tamanio: pdf.length, fecha: '2026-11-02', descripcion: 'Sin antecedentes', actualizado_en: Date.now() };
    const rec = { id: id(), id_cuidador: cuidador.id, tipo: 'recomendacion', nombre: 'Recomendación', mime: 'text/plain', tamanio: 0, fecha: '2026-10-01', descripcion: 'Familia Ejemplo, tel. 000-0000', actualizado_en: Date.now() };
    const rec2 = { ...rec, id: id(), descripcion: 'Otra familia' };
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...ant, contenido: pdf.toString('base64') }, rec, rec2] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const lista = await llamar('GET', '/datos/archivos');
    const a = lista.datos.find((x) => x.id === ant.id);
    assert.equal(String(a.fecha).slice(0, 10), '2026-11-02');
    assert.equal(a.descripcion, 'Sin antecedentes');
    const recs = lista.datos.filter((x) => x.id_cuidador === cuidador.id && x.tipo === 'recomendacion');
    assert.equal(recs.length, 2);
    assert.equal(recs.find((x) => x.id === rec.id).tamanio, 0);
    const otro = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...rec, id: id(), tipo: 'otra cosa' }] } });
    assert.equal(otro.datos.rechazados.length, 1);
  });
});

describe('Pedidos de las directoras (fase 1)', () => {
  const cuidador = { id: id(), nombre_completo: 'Cuidadora Fase 1', forma_pago: 'al_terminar', actualizado_en: Date.now() };
  const paciente = { id: id(), nombre_completo: 'Paciente Fase 1', obra_social: 'OSDE', jurisdiccion: 'CABA', emergencia_telefono: '0800-111', actualizado_en: Date.now() };
  const tarifa = { id: id(), id_paciente: paciente.id, valor_hora_familia: 5000, porcentaje_cuidadora: 70, vigente_desde: '2026-12-01', actualizado_en: Date.now() };
  const feriado = { id: id(), fecha: '2027-04-12', nombre: 'Puente de prueba', alcance: 'nacional', tipo: 'puente', actualizado_en: Date.now() };
  const guardia = {
    id: id(), id_cuidador: cuidador.id, id_paciente: paciente.id, ingreso: '2026-12-24 19:00', salida: '2026-12-25 07:00',
    valor_hora: 3500, valor_hora_familia: 5000, porcentaje_cuidadora: 70, horas_dobles: 7, pago_al_terminar: true, actualizado_en: Date.now()
  };

  it('sincroniza tarifas, feriados y las columnas nuevas de guardias, pacientes y cuidadores', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { feriados: [feriado], tarifas: [tarifa], guardias: [guardia], pacientes: [paciente], cuidadores: [cuidador] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const t = r.datos.cambios.tarifas.find((x) => x.id === tarifa.id);
    assert.equal(Number(t.porcentaje_cuidadora), 70);
    assert.ok(r.datos.cambios.feriados.some((x) => x.id === feriado.id));
    const g = r.datos.cambios.guardias.find((x) => x.id === guardia.id);
    assert.equal(Number(g.horas_dobles), 7);
    assert.equal(g.pago_al_terminar, 1);
    assert.equal(r.datos.cambios.pacientes.find((x) => x.id === paciente.id).obra_social, 'OSDE');
    assert.equal(r.datos.cambios.cuidadores.find((x) => x.id === cuidador.id).forma_pago, 'al_terminar');
  });

  it('rechaza un porcentaje de la cuidadora mayor a 100', async () => {
    const mala = { ...tarifa, id: id(), porcentaje_cuidadora: 150, actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { tarifas: [mala] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.rechazados.length, 1);
  });
});

describe('Finanzas de la agencia', () => {
  const categoria = { id: id(), nombre: 'Oficina', icono: '🏢', tope_mensual: 500000, orden: 1, actualizado_en: Date.now() };
  const gasto = { id: id(), fecha: '2027-01-03', concepto: 'Luz', id_categoria: categoria.id, monto: 95000, medio: 'Efectivo', actualizado_en: Date.now() };
  const fijo = { id: id(), concepto: 'Alquiler', id_categoria: categoria.id, monto: 480000, desde_mes: '2027-01', hasta_mes: null, actualizado_en: Date.now() };
  const cuota = { id: id(), concepto: 'Silla', id_categoria: categoria.id, valor_cuota: 30000, cantidad_cuotas: 3, primer_mes: '2027-01', actualizado_en: Date.now() };
  const ingreso = { id: id(), fecha: '2027-01-05', concepto: 'Inscripción', monto: 28000, actualizado_en: Date.now() };

  it('sincroniza categorías, gastos, fijos, cuotas e ingresos', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { categorias_gasto: [categoria], gastos: [gasto], gastos_fijos: [fijo], cuotas: [cuota], ingresos: [ingreso] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    assert.equal(r.datos.cambios.categorias_gasto.find((x) => x.id === categoria.id).icono, '🏢');
    assert.equal(Number(r.datos.cambios.gastos.find((x) => x.id === gasto.id).monto), 95000);
    assert.equal(r.datos.cambios.gastos_fijos.find((x) => x.id === fijo.id).desde_mes, '2027-01');
    assert.equal(Number(r.datos.cambios.cuotas.find((x) => x.id === cuota.id).cantidad_cuotas), 3);
    assert.ok(r.datos.cambios.ingresos.some((x) => x.id === ingreso.id));
  });

  it('rechaza un mes mal escrito y más de 120 cuotas', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: {
      gastos_fijos: [{ ...fijo, id: id(), desde_mes: '2027-13', actualizado_en: Date.now() }],
      cuotas: [{ ...cuota, id: id(), cantidad_cuotas: 500, actualizado_en: Date.now() }]
    } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.rechazados.length, 2);
  });
});

describe('Inyección SQL', () => {
  const malos = ["x' OR '1'='1", "'; DROP TABLE cuidadores; -- ", "1 UNION SELECT * FROM pagos", '\\\' OR 1=1 #'];
  it('los textos con SQL adentro se guardan tal cual, sin ejecutarse', async () => {
    const filas = malos.map((nombre_completo) => ({ id: id(), nombre_completo, descripcion: nombre_completo, actualizado_en: Date.now() }));
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { cuidadores: filas } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    for (const f of filas) assert.equal(r.datos.cambios.cuidadores.find((x) => x.id === f.id).nombre_completo, f.nombre_completo.trim());
  });
  it('un objeto en lugar de un texto no cambia la consulta', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { cuidadores: [
      { id: { id: 1 }, nombre_completo: 'Objeto', actualizado_en: Date.now() },
      { id: id(), nombre_completo: { eliminado: 0 }, actualizado_en: Date.now() }
    ] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.rechazados.length, 1); // el id inválido; el nombre queda como texto
    const [filas] = await pool.query('SELECT COUNT(*) AS n FROM cuidadores WHERE id = ?', [{ id: 1 }]);
    assert.equal(Number(filas[0].n), 0);
  });
  it('la búsqueda y las tablas de /datos no aceptan SQL ni nombres raros', async () => {
    const r = await llamar('GET', `/datos/cuidadores?buscar=${encodeURIComponent("zzz' OR '1'='1")}`);
    assert.deepEqual(r.datos, []);
    assert.equal((await llamar('GET', '/datos/constructor')).estado, 404);
    assert.equal((await llamar('GET', `/datos/${encodeURIComponent('cuidadores` WHERE 1=1 -- ')}`)).estado, 404);
    assert.equal((await llamar('GET', `/guardias?desde=${encodeURIComponent("' OR 1=1 --")}`)).estado, 400);
  });
});

describe('App de cuidadoras: cuentas, celulares y seguridad', () => {
  const persona = (nombre) => ({ id: id(), nombre_completo: nombre, actualizado_en: Date.now() });
  const cuidadora = persona('Cuidadora Conector');
  const otra = persona('Otra Cuidadora');
  const paciente = { id: id(), nombre_completo: 'Paciente Conector', direccion: 'Calle 123', condicion_tratamiento: 'Dato de salud', obra_social: 'OSDE', actualizado_en: Date.now() };
  const suya = { id: id(), id_cuidador: cuidadora.id, id_paciente: paciente.id, ingreso: '2027-01-10 08:00', salida: '2027-01-10 20:00', valor_hora: 3500, actualizado_en: Date.now() };
  const ajena = { ...suya, id: id(), id_cuidador: otra.id, actualizado_en: Date.now() };
  const celular = { id: `android-${id()}`, modelo: 'Samsung A14' };
  const PIN = '482913';
  let llave = '';
  const pedir = async (metodo, ruta, cuerpo, { conLlave = llave, dispositivo = celular.id, prefijo = '/cuidadora/v1' } = {}) => {
    const r = await fetch(`${base}/api${prefijo}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(conLlave ? { Authorization: `Bearer ${conLlave}`, 'X-Dispositivo': dispositivo } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    return { estado: r.status, datos: await r.json().catch(() => null) };
  };
  const sinLlave = { conLlave: '' };
  const codigoPara = async (quien) => {
    const r = await llamar('POST', '/conector/codigos', { id_cuidador: quien.id });
    assert.equal(r.estado, 201, JSON.stringify(r.datos));
    return r.datos.codigo;
  };
  const cuentaDe = async (quien) => (await llamar('GET', '/conector/cuentas')).datos.cuentas.find((x) => x.id_cuidador === quien.id);
  const alertas = async () => (await llamar('POST', '/sync', { desde: 0 })).datos.seguridad.alertas.filter((a) => a.id_cuidador === cuidadora.id);
  const reingresar = async () => {
    const r = await pedir('POST', '/reingresar', { pin: PIN, dispositivo: celular }, sinLlave);
    assert.equal(r.estado, 201, JSON.stringify(r.datos));
    llave = r.datos.llave;
  };
  // Cada ataque tiene que: responder 403, bloquear la cuenta, cortar la sesión y dejar UNA alerta. Después se desbloquea y vuelve a entrar.
  const compruebaBloqueo = async (tipo) => {
    const r = await pedir('GET', '/yo');
    assert.equal(r.estado, 403);
    assert.equal(r.datos.detalle.bloqueada, true);
    assert.equal((await cuentaDe(cuidadora)).estado, 'bloqueada');
    const lista = await alertas();
    assert.deepEqual(lista.map((a) => a.tipo), [tipo]);
    assert.equal(lista[0].cuidadora, 'Cuidadora Conector');
    assert.equal(lista[0].dispositivo, 'Samsung A14');
    assert.equal((await pedir('POST', '/reingresar', { pin: PIN, dispositivo: celular }, sinLlave)).estado, 403);
    assert.equal((await llamar('POST', '/conector/codigos', { id_cuidador: cuidadora.id })).estado, 409);
    assert.equal((await llamar('POST', `/conector/cuentas/${cuidadora.id}/desbloquear`)).estado, 200);
    assert.deepEqual(await alertas(), []);
    assert.equal((await pedir('GET', '/yo')).estado, 401); // la llave vieja no revive
    await reingresar();
    assert.equal((await pedir('GET', '/yo')).estado, 200);
  };

  before(async () => {
    await llamar('POST', '/sync', { desde: 0, cambios: { cuidadores: [cuidadora, otra], pacientes: [paciente], guardias: [suya, ajena] } });
  });
  after(() => { delete process.env.CONECTOR_CUIDADORAS; });

  it('viene apagado: las rutas no existen y la app de directoras lo sabe', async () => {
    delete process.env.CONECTOR_CUIDADORAS;
    assert.equal((await pedir('GET', '/aviso-privacidad')).estado, 404);
    assert.equal((await llamar('POST', '/conector/codigos', { id_cuidador: cuidadora.id })).estado, 404);
    assert.deepEqual((await llamar('POST', '/sync', { desde: 0 })).datos.seguridad, { activo: false, alertas: [] });
  });

  it('la directora crea la cuenta y la cuidadora entra UNA vez con el código y su PIN', async () => {
    process.env.CONECTOR_CUIDADORAS = 'activo';
    assert.equal((await llamar('POST', '/conector/codigos', { id_cuidador: cuidadora.id }, false)).estado, 401);
    const anulado = await codigoPara(cuidadora);
    const codigo = await codigoPara(cuidadora);
    assert.match(codigo, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal((await cuentaDe(cuidadora)).estado, 'codigo');
    const entrar = (c, pin = PIN) => pedir('POST', '/vincular', { codigo: c, pin, dispositivo: celular }, sinLlave);
    assert.equal((await entrar(anulado)).estado, 401);          // vale solo el último código
    assert.equal((await entrar(codigo, '123456')).estado, 400); // PIN fácil
    assert.equal((await entrar(codigo, '12')).estado, 400);
    const r = await entrar(codigo.toLowerCase());
    assert.equal(r.estado, 201, JSON.stringify(r.datos));
    llave = r.datos.llave;
    assert.equal((await entrar(codigo)).estado, 401);
    const cuenta = await cuentaDe(cuidadora);
    assert.equal(cuenta.estado, 'activa');
    assert.equal(cuenta.dispositivo, 'Samsung A14');
  });

  it('en la base no quedan ni la llave ni el PIN ni el identificador del celular', async () => {
    const [cuentas] = await pool.query('SELECT * FROM cuentas_cuidadoras');
    const [accesos] = await pool.query('SELECT * FROM accesos_cuidadoras');
    const todo = JSON.stringify([cuentas, accesos]);
    for (const secreto of [llave, `"${PIN}"`, celular.id]) assert.equal(todo.includes(secreto), false);
  });

  it('sin aceptar el aviso de privacidad no ve ningún dato', async () => {
    assert.equal((await pedir('GET', '/guardias?desde=2027-01-01&hasta=2027-01-31')).estado, 403);
    assert.equal((await pedir('GET', '/yo')).datos.consentimiento, null);
  });

  it('con el aviso aceptado ve SOLO sus guardias y sin datos de salud del paciente', async () => {
    const aviso = await pedir('GET', '/aviso-privacidad');
    assert.equal((await pedir('POST', '/consentimiento', { version: 'vieja' })).estado, 409);
    assert.equal((await pedir('POST', '/consentimiento', { version: aviso.datos.version })).estado, 201);
    const r = await pedir('GET', '/guardias?desde=2027-01-01&hasta=2027-01-31');
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.deepEqual(r.datos.guardias.map((g) => g.id), [suya.id]);
    const g = r.datos.guardias[0];
    assert.equal(g.paciente, 'Paciente Conector');
    assert.equal(g.direccion, 'Calle 123');
    for (const oculto of ['condicion_tratamiento', 'obra_social', 'valor_hora_familia']) assert.equal(g[oculto], undefined);
  });

  it('fichajes: recibe "Llegué" una sola vez, solo en guardias propias, y las directoras ven hora y lugar', async () => {
    assert.deepEqual((await pedir('GET', '/yo')).datos.funciones, ['fichajes']);
    const f = { id: id(), id_guardia: suya.id, tipo: 'entrada', momento: Date.now() - 60_000, ubicacion: 'ok', latitud: -34.508123, longitud: -58.492111, precision_m: 14.6, simulada: false };
    const mandar = (x) => pedir('POST', '/fichajes', { ...f, ...x });
    // El mismo fichaje dos veces a la vez, y después otra vez: queda uno.
    assert.deepEqual((await Promise.all([mandar(), mandar()])).map((r) => r.estado).sort(), [200, 201]);
    assert.equal((await mandar()).estado, 200);
    assert.equal((await mandar({ id: id() })).estado, 409);                          // ya había una llegada
    assert.equal((await mandar({ id: id(), id_guardia: ajena.id })).estado, 409);    // guardia de otra
    for (const malo of [{ tipo: 'otro' }, { momento: 'ayer' }, { momento: Date.now() - 90 * 86_400_000 }, { momento: Date.now() + 3 * 86_400_000 }, { ubicacion: 'casa' }, { latitud: 200 }, { latitud: null }, { id: 'x' }, { id_guardia: ['x'] }]) {
      assert.equal((await mandar({ id: id(), tipo: 'salida', ...malo })).estado, 400, JSON.stringify(malo));
    }
    assert.equal((await mandar({ id: id(), tipo: 'salida', ubicacion: 'sin-permiso' })).estado, 201); // sin permiso no se guarda el punto

    const r = await llamar('GET', '/conector/fichajes?desde=2027-01-10');
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.deepEqual(r.datos.con_app, [cuidadora.id]);
    const [entrada, salida] = ['entrada', 'salida'].map((t) => r.datos.fichajes.find((x) => x.id_guardia === suya.id && x.tipo === t));
    assert.equal(r.datos.fichajes.length, 2);
    assert.deepEqual([entrada.momento, entrada.latitud, entrada.longitud, entrada.precision_m, entrada.simulada], [f.momento, -34.50812, -58.49211, 15, false]);
    assert.ok(entrada.recibido >= f.momento);
    assert.deepEqual([salida.ubicacion, salida.latitud, salida.longitud], ['sin-permiso', null, null]);
    assert.equal((await llamar('GET', `/conector/fichajes?id_guardia=${suya.id}`)).datos.fichajes.length, 2);
    assert.equal((await llamar('GET', '/conector/fichajes?desde=2027-01-11')).datos.fichajes.length, 0);
    assert.equal((await llamar('GET', '/conector/fichajes?desde=2027-01-01&hasta=2027-12-31')).estado, 400);
    assert.equal((await llamar('GET', '/conector/fichajes?desde=2027-01-10', null, false)).estado, 401);
    const propias = (await pedir('GET', '/guardias?desde=2027-01-01&hasta=2027-01-31')).datos.guardias;
    assert.equal(propias[0].entrada_real, f.momento);

    // A los 90 días se borra el lugar y queda la hora.
    assert.equal(await borrarUbicacionesViejas(Date.now() + 80 * 86_400_000), 0);
    assert.equal(await borrarUbicacionesViejas(Date.now() + 91 * 86_400_000), 1);
    const viejo = (await llamar('GET', `/conector/fichajes?id_guardia=${suya.id}`)).datos.fichajes.find((x) => x.tipo === 'entrada');
    assert.deepEqual([viejo.ubicacion, viejo.latitud, viejo.longitud, viejo.momento], ['borrada', null, null, f.momento]);
  });

  it('pago y comprobante: la cuidadora ve día, medio y quién pagó; el comprobante es solo de las directoras y no se puede cambiar', async () => {
    const pagoEnApp = async () => (await pedir('GET', '/guardias?desde=2027-01-01&hasta=2027-01-31')).datos.guardias[0];
    assert.equal((await pagoEnApp()).pago, null);
    const pago = { id: id(), id_cuidador: cuidadora.id, titular_cuenta: 'Cuidadora Conector', fecha: '2027-01-12', monto: 42000, medio: 'Efectivo', pagado_por: 'Directora Uno', actualizado_en: Date.now() };
    const pdf = Buffer.from('%PDF-1.4 prueba');
    const c = { id: id(), id_pago: pago.id, nombre: 'recibo.pdf', tamanio: pdf.length, subido_en: Date.now(), a_quien: 'Cuidadora Conector', contenido: pdf.toString('base64'), actualizado_en: Date.now() };
    const subir = (cambios) => llamar('POST', '/sync', { desde: 0, cambios });
    const malo = await subir({ pagos: [pago], comprobantes: [{ ...c, contenido: Buffer.from('una foto').toString('base64') }] });
    assert.equal(malo.datos.rechazados.length, 1, JSON.stringify(malo.datos.rechazados)); // tiene que ser un PDF
    assert.equal((await subir({ comprobantes: [{ ...c, contenido: undefined }] })).datos.rechazados.length, 1);
    const r = await subir({ guardias: [{ ...suya, id_pago: pago.id, actualizado_en: Date.now() }], comprobantes: [c] });
    assert.deepEqual(r.datos.rechazados, []);
    assert.equal(r.datos.cambios.comprobantes.find((x) => x.id === c.id).contenido, undefined); // los bytes se piden aparte

    // Un celular con la app sin actualizar vuelve a mandar el pago sin "quién pagó": no se pierde.
    const { pagado_por: _, ...sinQuien } = pago;
    await subir({ pagos: [{ ...sinQuien, notas: 'x', actualizado_en: Date.now() + 1 }] });

    const g = await pagoEnApp();
    assert.deepEqual(g.pago, { fecha: '2027-01-12', medio: 'Efectivo', pagado_por: 'Directora Uno' });
    const pagos = (await pedir('GET', '/pagos')).datos.pagos;
    assert.equal(pagos.find((x) => x.id === pago.id).pagado_por, 'Directora Uno');
    assert.equal(/recibo\.pdf|comprobante/i.test(JSON.stringify([g, pagos])), false);
    assert.equal((await llamar('GET', `/comprobantes/${c.id}`, null, false)).estado, 401);

    // Ni cambiarlo ni borrarlo: solo anularlo, y una anulación no se deshace.
    const leer = async () => (await llamar('GET', '/datos/comprobantes')).datos.find?.((x) => x.id === c.id) ?? (await pool.query('SELECT * FROM comprobantes WHERE id = ?', [c.id]))[0][0];
    const otro = { ...c, nombre: 'otro.pdf', a_quien: 'Otra persona', subido_en: 5, contenido: Buffer.from('%PDF-1.4 cambiado').toString('base64') };
    await subir({ comprobantes: [{ ...otro, eliminado: 1, actualizado_en: Date.now() + 10 }] });
    let guardado = await leer();
    assert.deepEqual([guardado.nombre, guardado.a_quien, Number(guardado.subido_en), guardado.anulado_en], ['recibo.pdf', 'Cuidadora Conector', c.subido_en, null]);
    assert.equal((await pool.query('SELECT eliminado FROM comprobantes WHERE id = ?', [c.id]))[0][0].eliminado, 0);
    const anulado = Date.now();
    await subir({ comprobantes: [{ ...c, contenido: undefined, anulado_en: anulado, actualizado_en: Date.now() + 20 }] });
    await subir({ comprobantes: [{ ...c, contenido: undefined, anulado_en: null, actualizado_en: Date.now() + 30 }] });
    guardado = await leer();
    assert.equal(Number(guardado.anulado_en), anulado);
    assert.equal((await llamar('GET', `/comprobantes/${c.id}`)).datos.contenido, c.contenido);
  });

  it('al reinstalar reconoce el celular y vuelve a entrar con el PIN; la sesión anterior se cierra', async () => {
    assert.equal((await pedir('POST', '/dispositivo', { dispositivo: celular }, sinLlave)).datos.registrado, true);
    assert.equal((await pedir('POST', '/dispositivo', { dispositivo: { id: 'otro-celular' } }, sinLlave)).datos.registrado, false);
    const vieja = llave;
    await reingresar();
    assert.equal((await pedir('GET', '/yo', null, { conLlave: vieja })).estado, 401);
    assert.equal((await pedir('GET', '/yo')).estado, 200);
  });

  it('en ese celular no se puede entrar con la cuenta de otra cuidadora', async () => {
    const codigo = await codigoPara(otra);
    const r = await pedir('POST', '/vincular', { codigo, pin: PIN, dispositivo: celular }, sinLlave);
    assert.equal(r.estado, 409);
    assert.equal((await pedir('GET', '/yo')).estado, 200); // la dueña sigue como estaba
    const { historial } = (await llamar('GET', '/conector/cuentas')).datos;
    const aviso = historial.find((a) => a.tipo === 'otra-cuenta' && a.id_cuidador === cuidadora.id);
    assert.equal(aviso.gravedad, 'aviso');
    // El código no se gastó: sirve en el celular de la otra.
    const enElSuyo = await pedir('POST', '/vincular', { codigo, pin: PIN, dispositivo: { id: `android-${id()}`, modelo: 'Moto G' } }, sinLlave);
    assert.equal(enElSuyo.estado, 201);
  });

  it('bloquea si usan su llave desde otro celular', async () => {
    assert.equal((await pedir('GET', '/yo', null, { dispositivo: 'celular-del-atacante' })).estado, 403);
    await compruebaBloqueo('llave-copiada');
  });

  it('bloquea si con su llave quieren entrar a los datos de las directoras (aunque tengan la clave de la app)', async () => {
    assert.equal((await pedir('GET', '/datos/pacientes', null, { prefijo: '' })).estado, 403);
    await compruebaBloqueo('zona-prohibida');
    const r = await fetch(`${base}/api/datos/pagos`, { headers: { Authorization: `Bearer ${llave}`, 'X-Clave-App': clave } });
    assert.equal(r.status, 403);
    await compruebaBloqueo('zona-prohibida');
  });

  it('bloquea ante una inyección SQL en un pedido suyo', async () => {
    assert.equal((await pedir('GET', `/guardias?desde=${encodeURIComponent("2027-01-01' OR '1'='1")}`)).estado, 403);
    await compruebaBloqueo('inyeccion-sql');
    assert.equal((await pedir('POST', '/consentimiento', { version: { $x: '1 UNION/**/SELECT pin_hash' } })).estado, 403);
    await compruebaBloqueo('inyeccion-sql');
  });

  it('bloquea si prueba direcciones que no existen, pero no por una sola', async () => {
    for (let i = 0; i < 4; i++) assert.equal((await pedir('GET', `/admin${i}`)).estado, 404);
    assert.equal((await pedir('GET', '/yo')).estado, 200);
    assert.equal((await pedir('GET', '/admin5')).estado, 403);
    await compruebaBloqueo('rutas-inventadas');
  });

  it('la app puede avisar que fue modificada', async () => {
    assert.equal((await pedir('POST', '/alerta', { tipo: 'cualquiera' })).estado, 400);
    assert.equal((await pedir('POST', '/alerta', { tipo: 'app-modificada' })).estado, 201);
    await compruebaBloqueo('app-modificada');
  });

  it('una inyección sin llave se rechaza sin culpar ni bloquear a nadie', async () => {
    const r = await pedir('POST', '/reingresar', { pin: "' OR 1=1 --", dispositivo: celular }, sinLlave);
    assert.equal(r.estado, 400);
    assert.equal((await pedir('GET', '/yo')).estado, 200);
    assert.deepEqual(await alertas(), []);
  });

  it('el texto normal en castellano no dispara la alarma', async () => {
    const { pareceInyeccion } = await import('../services/seguridad.js');
    for (const t of ["Llegué a las 8 y ella dijo 'bien'; seguimos", 'Tomó 1 o 2 pastillas = ok', "D'Angelo - B° San José", 'Selección de unión vecinal', 'Update: todo tranquilo; insertar pañal']) {
      assert.equal(pareceInyeccion(t), false, t);
    }
  });

  it('manda un solo mail por bloqueo, con los datos escapados, y reintenta si falla', async () => {
    const seg = await import('../services/seguridad.js');
    await pool.query("UPDATE alertas_seguridad SET mail_enviado = NOW()");
    await pool.query("UPDATE cuentas_cuidadoras SET dispositivo = '<img src=x>' WHERE id_cuidador = ?", [cuidadora.id]);
    await pedir('GET', '/yo', null, { dispositivo: 'celular-del-atacante' });
    Object.assign(process.env, { RESEND_API_KEY: 'prueba', INFORME_PARA: 'informe@ejemplo.com', ALERTAS_PARA: 'alertas@ejemplo.com' });
    const mails = [];
    const conError = async () => new Response('caído', { status: 500 });
    const bien = async (_url, o) => { mails.push(JSON.parse(o.body)); return new Response('{}'); };
    try {
      assert.equal(await seg.enviarMailsPendientes({ fetch: conError }), 0);
      assert.equal(await seg.enviarMailsPendientes({ fetch: bien }), 1);
      assert.equal(await seg.enviarMailsPendientes({ fetch: bien }), 0);
    } finally {
      for (const v of ['RESEND_API_KEY', 'INFORME_PARA', 'ALERTAS_PARA']) delete process.env[v];
    }
    assert.deepEqual(mails[0].to, ['alertas@ejemplo.com']);
    assert.match(mails[0].subject, /Cuidadora Conector/);
    assert.match(mails[0].html, /&lt;img src=x&gt;/);
    assert.equal(mails[0].html.includes('<img'), false);
    await llamar('POST', `/conector/cuentas/${cuidadora.id}/desbloquear`);
    await reingresar();
  });

  it('la directora puede dejarla bloqueada: el aviso se cierra y la cuenta sigue cortada', async () => {
    await pedir('GET', '/yo', null, { dispositivo: 'celular-del-atacante' });
    const [a] = await alertas();
    assert.equal((await llamar('POST', `/conector/alertas/${a.id}/vista`)).estado, 200);
    assert.deepEqual(await alertas(), []);
    assert.equal((await cuentaDe(cuidadora)).estado, 'bloqueada');
    await llamar('POST', `/conector/cuentas/${cuidadora.id}/desbloquear`);
    await reingresar();
  });

  it('bloquear a mano corta el acceso sin generar alerta', async () => {
    assert.equal((await llamar('POST', `/conector/cuentas/${cuidadora.id}/bloquear`)).estado, 200);
    assert.equal((await pedir('GET', '/yo')).estado, 403);
    assert.deepEqual(await alertas(), []);
    await llamar('POST', `/conector/cuentas/${cuidadora.id}/desbloquear`);
    await reingresar();
  });

  it('con 5 PIN equivocados pide un código nuevo; con el código entra otra vez', async () => {
    const mal = () => pedir('POST', '/reingresar', { pin: '000001', dispositivo: celular }, sinLlave);
    for (let i = 0; i < 4; i++) assert.equal((await mal()).estado, 401);
    assert.equal((await mal()).estado, 403);
    assert.equal((await pedir('POST', '/reingresar', { pin: PIN, dispositivo: celular }, sinLlave)).estado, 403); // ni con el bueno
    const r = await pedir('POST', '/vincular', { codigo: await codigoPara(cuidadora), pin: PIN, dispositivo: celular }, sinLlave);
    assert.equal(r.estado, 201);
    llave = r.datos.llave;
  });

  it('dos pedidos a la vez con el mismo código: entra uno solo', async () => {
    const codigo = await codigoPara(cuidadora);
    const rs = await Promise.all([1, 2].map(() => pedir('POST', '/vincular', { codigo, pin: PIN, dispositivo: celular }, sinLlave)));
    assert.deepEqual(rs.map((r) => r.estado).sort(), [201, 401]);
    llave = rs.find((r) => r.estado === 201).datos.llave;
  });

  it('liberar el celular permite que lo use otra cuidadora', async () => {
    assert.equal((await llamar('POST', `/conector/cuentas/${cuidadora.id}/liberar`)).estado, 200);
    assert.equal((await pedir('GET', '/yo')).estado, 401);
    const r = await pedir('POST', '/vincular', { codigo: await codigoPara(otra), pin: PIN, dispositivo: celular }, sinLlave);
    assert.equal(r.estado, 201, JSON.stringify(r.datos));
  });
});
