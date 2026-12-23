// explicación del archivo: FICHAJES de la app de cuidadoras: "Llegué" y "Me voy", con la hora y el lugar de ese momento.
// La app los guarda en el celular y los manda de a uno cuando hay internet: pueden llegar tarde o repetidos.
//   - "momento" es la hora del celular (milisegundos) y "recibido" la del servidor: si no coinciden, la app de directoras lo muestra.
//   - Se guarda un solo punto por fichaje, nunca un recorrido. El punto se borra solo a los 90 días (la hora queda).
import pool from '../config/conexion.js';
import { ErrorHttp, numero, uuidValido } from '../config/utiles.js';

export const DIAS_UBICACION = 90;
const DIA = 86_400_000;
const LUGARES = ['ok', 'sin-permiso', 'apagada', 'sin-senial'];
const COLUMNAS = 'id, id_cuidador, id_guardia, tipo, momento, recibido, ubicacion, latitud, longitud, precision_m, simulada';

const uuid = (v, mensaje) => {
  if (typeof v !== 'string' || !uuidValido.test(v)) throw new ErrorHttp(400, mensaje);
  return v.toLowerCase();
};
const numeroONada = (v) => (v === null || v === undefined ? null : Number(v));

// 400 y 409 quieren decir "no lo acepto": la app lo muestra como rechazado y no lo vuelve a mandar.
function validar(f, ahora) {
  const id = uuid(f?.id, 'Fichaje inválido');
  const idGuardia = uuid(f.id_guardia, 'Falta la guardia');
  if (!['entrada', 'salida'].includes(f.tipo)) throw new ErrorHttp(400, 'Tipo de fichaje inválido');
  if (!Number.isInteger(f.momento) || f.momento > ahora + DIA || f.momento < ahora - 60 * DIA) {
    throw new ErrorHttp(400, 'La hora del celular no es correcta. Revisala en los ajustes.');
  }
  if (!LUGARES.includes(f.ubicacion)) throw new ErrorHttp(400, 'Ubicación inválida');
  const conLugar = f.ubicacion === 'ok';
  return {
    id, idGuardia, tipo: f.tipo, momento: f.momento, ubicacion: f.ubicacion,
    latitud: conLugar ? numero(f.latitud, 'Latitud', { min: -90, max: 90 }) : null,
    longitud: conLugar ? numero(f.longitud, 'Longitud', { min: -180, max: 180 }) : null,
    precision: conLugar ? Math.round(numero(f.precision_m, 'Precisión', { min: 0, max: 1_000_000, opcional: true }) ?? 0) || null : null,
    simulada: conLugar && f.simulada === true ? 1 : 0
  };
}

// Devuelve true si es nuevo y false si ya lo tenía (el celular no recibió la respuesta y lo mandó otra vez).
export async function recibirFichaje(idCuidador, cuerpo, ahora = Date.now()) {
  const f = validar(cuerpo, ahora);
  const yaEsta = async () => {
    const [[previo]] = await pool.query('SELECT id FROM fichajes WHERE id = ? AND id_cuidador = ?', [f.id, idCuidador]);
    return Boolean(previo);
  };
  if (await yaEsta()) return false;
  const [[guardia]] = await pool.query('SELECT id FROM guardias WHERE id = ? AND id_cuidador = ? AND eliminado = 0', [f.idGuardia, idCuidador]);
  if (!guardia) throw new ErrorHttp(409, 'Esa guardia ya no está a tu nombre.');
  try {
    await pool.query(
      `INSERT INTO fichajes (${COLUMNAS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [f.id, idCuidador, f.idGuardia, f.tipo, f.momento, ahora, f.ubicacion, f.latitud, f.longitud, f.precision, f.simulada]
    );
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    if (await yaEsta()) return false; // llegó dos veces en el mismo instante
    throw new ErrorHttp(409, `Ya había una ${f.tipo === 'entrada' ? 'llegada' : 'salida'} anotada en esta guardia.`);
  }
  return true;
}

// Para las directoras: fichajes de las guardias que tocan esos días (o de una sola guardia) y quiénes usan la app.
export async function listarFichajes({ desde, hasta, idGuardia }) {
  const [filtro, valores] = idGuardia
    ? ['g.id = ?', [idGuardia]]
    : ['g.eliminado = 0 AND g.ingreso < DATE_ADD(?, INTERVAL 1 DAY) AND COALESCE(g.salida, g.ingreso) >= ?', [hasta, desde]];
  const [[filas], [cuentas]] = await Promise.all([
    pool.query(`SELECT ${COLUMNAS.split(', ').map((c) => `f.${c}`).join(', ')} FROM fichajes f JOIN guardias g ON g.id = f.id_guardia WHERE ${filtro} ORDER BY f.momento`, valores),
    pool.query('SELECT id_cuidador FROM cuentas_cuidadoras WHERE registrado IS NOT NULL')
  ]);
  return {
    fichajes: filas.map((f) => ({
      ...f, momento: Number(f.momento), recibido: Number(f.recibido), simulada: Boolean(f.simulada),
      latitud: numeroONada(f.latitud), longitud: numeroONada(f.longitud), precision_m: numeroONada(f.precision_m)
    })),
    con_app: cuentas.map((c) => c.id_cuidador)
  };
}

// Es lo que promete el aviso de privacidad: el punto se borra a los 90 días. Queda solo la hora.
export async function borrarUbicacionesViejas(ahora = Date.now()) {
  const [r] = await pool.query(
    "UPDATE fichajes SET latitud = NULL, longitud = NULL, precision_m = NULL, ubicacion = 'borrada' WHERE recibido < ? AND ubicacion = 'ok'",
    [ahora - DIAS_UBICACION * DIA]
  );
  return r.affectedRows;
}
