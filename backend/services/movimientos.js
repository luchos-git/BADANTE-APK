// explicación del archivo: registro de movimientos (qué se cargó, cambió o borró y cuándo).
// Cada fila que llega de un celular por la sincronización deja un movimiento con los datos de antes y de después.
// Sirve de respaldo: si alguien borra algo por error, en el registro quedan todos los datos que tenía.
// Con estos movimientos se arma el PDF diario (ver informeDiario.js).
import pool from '../config/conexion.js';
import { TABLAS } from './esquema.js';

// Las tablas se crean solas al arrancar el servidor: no hace falta correr ningún SQL a mano en Clever.
export const SQL_TABLAS = [
  `CREATE TABLE IF NOT EXISTS \`movimientos\` (
    \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`fecha\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    \`tabla\` VARCHAR(30) NOT NULL,
    \`id_registro\` VARCHAR(40) NOT NULL,
    \`accion\` VARCHAR(12) NOT NULL,
    \`antes\` MEDIUMTEXT NULL,
    \`despues\` MEDIUMTEXT NULL,
    PRIMARY KEY (\`id\`),
    KEY \`idx_movimientos_fecha\` (\`fecha\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS \`informes_diarios\` (
    \`dia\` DATE NOT NULL,
    \`estado\` VARCHAR(16) NOT NULL,
    \`cantidad\` INT NOT NULL DEFAULT 0,
    \`intentos\` INT NOT NULL DEFAULT 0,
    \`error\` VARCHAR(255) NULL,
    \`actualizado\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (\`dia\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

let preparadas = null;
export const prepararTablas = () => {
  preparadas ??= (async () => {
    for (const sql of SQL_TABLAS) await pool.query(sql);
  })().catch((error) => { preparadas = null; throw error; });
  return preparadas;
};

// Columnas que se guardan en el registro (los bytes de los CV no: solo nombre, tipo y tamaño).
export const columnasRegistro = (tabla) => ['id', ...Object.keys(TABLAS[tabla].columnas), ...(TABLAS[tabla].soloLectura || []), 'eliminado'];

export const leerFila = async (conexion, tabla, id, { bloquear = false } = {}) => {
  const columnas = columnasRegistro(tabla).map((c) => `\`${c}\``).join(', ');
  const [[fila]] = await conexion.query(`SELECT ${columnas} FROM \`${tabla}\` WHERE id = ?${bloquear ? ' FOR UPDATE' : ''}`, [id]);
  return fila || null;
};

const igual = (a, b) => String(a ?? '') === String(b ?? '');

// Qué pasó con la fila: alta, cambio, baja o restaurado. null si no cambió nada (un reenvío, por ejemplo).
export const tipoDeMovimiento = (antes, despues) => {
  if (!antes) return despues.eliminado ? null : 'alta';
  if (despues.eliminado && !antes.eliminado) return 'baja';
  if (!despues.eliminado && antes.eliminado) return 'restaurado';
  if (despues.eliminado) return null;
  const cambio = Object.keys(despues).some((c) => c !== 'eliminado' && !igual(antes[c], despues[c]));
  return cambio ? 'cambio' : null;
};

// Se llama dentro de la misma transacción de la sincronización, después de guardar la fila.
// Si el registro fallara, la sincronización sigue igual (el dato de la directora es más importante).
export const registrar = async (conexion, tabla, antes, despues) => {
  const accion = despues ? tipoDeMovimiento(antes, despues) : null;
  if (!accion) return null;
  try {
    await conexion.query(
      'INSERT INTO `movimientos` (`fecha`, `tabla`, `id_registro`, `accion`, `antes`, `despues`) VALUES (NOW(), ?, ?, ?, ?, ?)',
      [tabla, String(despues.id), accion, antes ? JSON.stringify(antes) : null, JSON.stringify(despues)]
    );
  } catch (error) {
    console.error('No se pudo anotar el movimiento:', error.message);
  }
  return accion;
};

// Movimientos de un día (AAAA-MM-DD, hora de Argentina), del más viejo al más nuevo.
export const movimientosDelDia = async (dia) => {
  await prepararTablas();
  const [filas] = await pool.query(
    "SELECT id, DATE_FORMAT(fecha, '%Y-%m-%d %H:%i:%s') AS fecha, tabla, id_registro, accion, antes, despues FROM movimientos WHERE fecha >= ? AND fecha < ? + INTERVAL 1 DAY ORDER BY fecha, id",
    [dia, dia]
  );
  return filas.map((f) => ({ ...f, antes: f.antes ? JSON.parse(f.antes) : null, despues: f.despues ? JSON.parse(f.despues) : null }));
};

// Nombres para mostrar en el informe (incluye los dados de baja: un movimiento viejo puede nombrarlos).
export const nombresParaInforme = async () => {
  const [cuidadores] = await pool.query('SELECT id, nombre_completo FROM cuidadores');
  const [pacientes] = await pool.query('SELECT id, nombre_completo FROM pacientes');
  return {
    cuidadores: new Map(cuidadores.map((c) => [c.id, c.nombre_completo])),
    pacientes: new Map(pacientes.map((p) => [p.id, p.nombre_completo]))
  };
};

// Borra los movimientos viejos para no llenar la base gratis de Clever (ya fueron por mail).
export const borrarViejos = async (dias = Number(process.env.MOVIMIENTOS_DIAS_GUARDAR) || 120) => {
  await pool.query('DELETE FROM movimientos WHERE fecha < NOW() - INTERVAL ? DAY', [dias]);
};
