// explicación del archivo: el "protocolo del hombre muerto" de la app de cuidadoras.
// Si con la cuenta de una cuidadora se intenta algo que su app nunca hace, el servidor:
//   1) bloquea la cuenta y corta su sesión en el acto,
//   2) le manda un mail a Luciano (ALERTAS_PARA; si no está, INFORME_PARA),
//   3) deja la alerta para que la app de las directoras la muestre a pantalla completa.
// Una directora puede desbloquearla: pudo ser un error o un celular robado, por eso se habla de "actividad sospechosa".
//
// Se bloquea SOLO con la llave de esa cuidadora de por medio. Lo que llega sin llave (robots de internet, alguien que
// inventa datos) queda anotado como "aviso": así nadie puede hacer bloquear a otra persona haciéndose pasar por ella.
import crypto from 'node:crypto';
import pool, { transaccion } from '../config/conexion.js';
import { correoConfigurado, enviarCorreo } from './correo.js';
import { conectorActivo, prepararConector } from './tablasConector.js';

export const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

// Qué pasó, en palabras simples (lo leen las directoras y sale en el mail).
export const TIPOS = {
  'llave-copiada': 'Usaron su sesión desde otro celular (pueden haber copiado los datos de la app).',
  'zona-prohibida': 'Con su cuenta intentaron entrar a los datos de la agencia, que solo ven las directoras.',
  'inyeccion-sql': 'Mandaron órdenes para la base de datos escondidas en un pedido (inyección SQL).',
  'rutas-inventadas': 'Probaron varias direcciones del servidor que la app no usa.',
  'app-modificada': 'La app de su celular avisó que fue modificada.',
  'otra-cuenta': 'Intentaron usar la cuenta de otra cuidadora en un celular que ya está registrado.',
  'pin-equivocado': 'Escribieron mal el PIN 5 veces. Para volver a entrar necesita un código nuevo.',
  'celular-root': 'El celular tiene quitadas las protecciones de Android (root).'
};
export const textoAlerta = (tipo) => TIPOS[tipo] || 'Actividad sospechosa.';

// ---------- detección ----------
// Las consultas ya separan los datos del SQL (con "?"), así que esto no es la defensa: es la alarma.
const PATRONES = [
  /\bunion\b.{0,40}\bselect\b/,
  /['"]\s*(or|and)\b.{0,40}(=|\blike\b|\bis\b)/,
  /\b(or|and)\s+(\d+)\s*=\s*\2\b/,
  /;\s*(drop|delete|insert|update|alter|truncate|create|select|grant)\b/,
  /\b(sleep|benchmark|load_file|extractvalue|updatexml)\s*\(/,
  /\binformation_schema\b/,
  /['"]\s*(--|#)/
];
export const pareceInyeccion = (valor) => {
  const t = String(valor).slice(0, 5000).toLowerCase().replace(/\/\*.*?\*\//gs, ' ').replace(/\s+/g, ' ');
  return PATRONES.some((p) => p.test(t));
};
// Junta los textos (y los nombres de los campos) de un pedido, sin meterse más de 4 niveles.
const textosDe = (v, nivel = 0) => {
  if (typeof v === 'string') return [v];
  if (!v || typeof v !== 'object' || nivel > 4) return [];
  return Object.entries(v).flatMap(([k, x]) => [k, ...textosDe(x, nivel + 1)]);
};
export const pedidoConInyeccion = (req) => {
  let ruta = req.path;
  try { ruta = decodeURIComponent(req.path); } catch { /* ruta mal escrita: se revisa como vino */ }
  return [ruta, ...textosDe(req.query), ...textosDe(req.body)].some(pareceInyeccion);
};

// ---------- alertas ----------
const recorte = (t, max) => (t ? String(t).slice(0, max) : null);

const anotar = (conexion, { gravedad, tipo, id_cuidador = null, dispositivo = null, detalle = null }) =>
  conexion.query(
    'INSERT INTO alertas_seguridad (gravedad, tipo, id_cuidador, dispositivo, detalle) VALUES (?, ?, ?, ?, ?)',
    [gravedad, tipo, id_cuidador, recorte(dispositivo, 80), recorte(detalle, 300)]
  );

// Aviso leve: queda en la lista, no bloquea ni manda mail. El mismo aviso se anota una vez cada 10 minutos (para no llenar la base).
const recientes = new Map();
export async function avisar(datos) {
  const clave = `${datos.tipo}:${datos.id_cuidador || ''}`;
  const ahora = Date.now();
  if (ahora - (recientes.get(clave) || 0) < 10 * 60_000) return;
  recientes.set(clave, ahora);
  await anotar(pool, { ...datos, gravedad: 'aviso' }).catch((e) => console.error('No se pudo anotar el aviso de seguridad:', e.message));
}

// Bloquea la cuenta, corta sus sesiones y códigos, y deja la alerta. Si ya estaba bloqueada no hace nada (una sola alerta y un solo mail).
export async function bloquear(idCuidador, { tipo, dispositivo = null, detalle = null, manual = false }) {
  const bloqueada = await transaccion(async (c) => {
    const [r] = await c.query('UPDATE cuentas_cuidadoras SET bloqueada = NOW(), motivo_bloqueo = ? WHERE id_cuidador = ? AND bloqueada IS NULL', [manual ? 'manual' : tipo, idCuidador]);
    if (!r.affectedRows) return false;
    await c.query('UPDATE accesos_cuidadoras SET revocado = NOW(), codigo_hash = NULL WHERE id_cuidador = ? AND revocado IS NULL', [idCuidador]);
    if (!manual) await anotar(c, { gravedad: 'bloqueo', tipo, id_cuidador: idCuidador, dispositivo, detalle });
    return true;
  });
  // El mail sale por detrás: si falla, se reintenta solo.
  if (bloqueada && !manual) enviarMailsPendientes().catch((e) => console.error('Mail de seguridad:', e.message));
  return bloqueada;
}

const COLUMNAS_ALERTA = `a.id, DATE_FORMAT(a.fecha, '%Y-%m-%d %H:%i') AS fecha, a.gravedad, a.tipo, a.id_cuidador,
  c.nombre_completo AS cuidadora, a.dispositivo, a.detalle, (a.vista IS NOT NULL) AS vista`;
const paraApp = (f) => ({ ...f, id: Number(f.id), vista: Boolean(f.vista), texto: textoAlerta(f.tipo) });

// Las que hay que mostrar a pantalla completa: bloqueos que ninguna directora atendió todavía.
export async function alertasSinVer() {
  const [filas] = await pool.query(
    `SELECT ${COLUMNAS_ALERTA} FROM alertas_seguridad a LEFT JOIN cuidadores c ON c.id = a.id_cuidador
      WHERE a.gravedad = 'bloqueo' AND a.vista IS NULL ORDER BY a.id LIMIT 20`
  );
  return filas.map(paraApp);
}
export async function historialAlertas() {
  const [filas] = await pool.query(
    `SELECT ${COLUMNAS_ALERTA} FROM alertas_seguridad a LEFT JOIN cuidadores c ON c.id = a.id_cuidador ORDER BY a.id DESC LIMIT 50`
  );
  return filas.map(paraApp);
}
export const marcarVista = (id) => pool.query('UPDATE alertas_seguridad SET vista = NOW() WHERE id = ? AND vista IS NULL', [id]);

// Lo que viaja en cada sincronización a la app de las directoras (así no hace falta otro pedido).
export async function estadoParaDirectoras() {
  if (!conectorActivo()) return { activo: false, alertas: [] };
  await prepararConector();
  return { activo: true, alertas: await alertasSinVer() };
}

// ---------- mail ----------
// Lo que viene del celular (por ejemplo el modelo) puede traer cualquier cosa: siempre se escapa antes de ponerlo en el mail.
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));

export const mailDeAlerta = (a) => ({
  asunto: `Alerta de seguridad: cuenta de ${String(a.cuidadora || 'una cuidadora').replace(/[\r\n]+/g, ' ')} bloqueada`,
  html: `<h2>Actividad sospechosa en la app de cuidadoras</h2>
<p><b>Cuidadora:</b> ${escapar(a.cuidadora || '-')}<br>
<b>Celular:</b> ${escapar(a.dispositivo || 'sin datos')}<br>
<b>Cuándo:</b> ${escapar(a.fecha)} (hora de Argentina)<br>
<b>Qué pasó:</b> ${escapar(textoAlerta(a.tipo))}<br>
<b>Detalle técnico:</b> ${escapar(a.detalle || '-')}</p>
<p>El servidor ya bloqueó la cuenta y cortó su sesión. Las directoras ven el aviso en su app.</p>
<p>Puede ser un error o un celular robado: conviene hablar con ella antes de sacar conclusiones. Se desbloquea desde la app de las directoras.</p>`
});

let enviando = false;
export async function enviarMailsPendientes(opciones) {
  if (enviando || !conectorActivo() || !correoConfigurado()) return 0;
  enviando = true;
  let enviados = 0;
  try {
    await prepararConector();
    const [filas] = await pool.query(
      `SELECT ${COLUMNAS_ALERTA} FROM alertas_seguridad a LEFT JOIN cuidadores c ON c.id = a.id_cuidador
        WHERE a.gravedad = 'bloqueo' AND a.mail_enviado IS NULL AND a.mail_intentos < 20 ORDER BY a.id LIMIT 10`
    );
    for (const a of filas) {
      await pool.query('UPDATE alertas_seguridad SET mail_intentos = mail_intentos + 1 WHERE id = ?', [a.id]);
      try {
        await enviarCorreo({ ...mailDeAlerta(a), para: process.env.ALERTAS_PARA }, opciones);
        await pool.query('UPDATE alertas_seguridad SET mail_enviado = NOW() WHERE id = ?', [a.id]);
        enviados += 1;
      } catch (error) {
        console.error('No se pudo mandar el mail de seguridad (se reintenta):', error.message);
      }
    }
  } finally {
    enviando = false;
  }
  return enviados;
}

// ---------- vigilancia de la API de las directoras ----------
// La app de cuidadoras nunca llama a estas rutas. Si llega un pedido con la llave de una cuidadora, alguien la sacó de la app.
export async function revisarPuertaDirectoras(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  if (!m || !conectorActivo()) return false;
  await prepararConector();
  const [[acceso]] = await pool.query(
    'SELECT id_cuidador, dispositivo FROM accesos_cuidadoras WHERE llave_hash = ? AND revocado IS NULL', [hash(m[1])]
  );
  if (!acceso) return false;
  await bloquear(acceso.id_cuidador, { tipo: 'zona-prohibida', dispositivo: acceso.dispositivo, detalle: `${req.method} ${req.originalUrl.split('?')[0]}` });
  return true;
}
