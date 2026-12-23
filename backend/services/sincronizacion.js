// explicación del archivo: corazón de la sincronización entre los celulares y la base de Clever Cloud
//
// La app manda en un solo pedido:
//   - desde:   la última `version` que ya tiene guardada
//   - cambios: las filas que la directora creó o modificó sin conexión  { cuidadores: [...], guardias: [...] }
// y recibe:
//   - version: la versión más alta del servidor (la guarda para la próxima vez)
//   - cambios: todo lo que cambió en el servidor desde `desde` (incluye lo que cargaron otras directoras)
//   - aplicados / rechazados: qué pasó con cada fila que mandó
//
// Conflictos: si la misma fila cambió en dos celulares, gana la de `actualizado_en` más nuevo.
import { ORDEN_TABLAS, TABLAS, normalizarFila } from './esquema.js';
import { leerFila, registrar } from './movimientos.js';

const ERRORES_DE_DATOS = new Set([
  'ER_NO_REFERENCED_ROW_2', 'ER_NET_PACKET_TOO_LARGE', 'ER_CHECK_CONSTRAINT_VIOLATED', 'ER_DATA_TOO_LONG', 'ER_TRUNCATED_WRONG_VALUE',
  'ER_WARN_DATA_OUT_OF_RANGE', 'ER_SIGNAL_EXCEPTION', 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD', 'ER_BAD_NULL_ERROR'
]);

// Pide el siguiente número de versión. La fila del contador queda bloqueada hasta el COMMIT:
// así dos sincronizaciones a la vez no se pisan y nadie se saltea un cambio.
const siguienteVersion = async (conexion) => {
  const [r] = await conexion.query('UPDATE contador_sync SET valor = LAST_INSERT_ID(valor + 1) WHERE id = 1');
  return Number(r.insertId);
};

// Un comprobante ya guardado no se cambia ni se borra. Lo único que se acepta es anularlo, una sola vez.
const soloAnular = async (conexion, fila) => {
  const guardada = await leerFila(conexion, 'comprobantes', fila.id);
  const anular = !guardada.anulado_en && fila.anulado_en;
  return {
    ...guardada, eliminado: 0, actualizado_en: fila.actualizado_en,
    ...(anular ? { anulado_en: fila.anulado_en } : {})
  };
};

const guardarFila = async (conexion, tabla, recibida) => {
  let fila = recibida;
  const [[actual]] = await conexion.query(`SELECT actualizado_en FROM \`${tabla}\` WHERE id = ? FOR UPDATE`, [fila.id]);
  if (actual && Number(actual.actualizado_en) > fila.actualizado_en) {
    return { estado: 'rechazado', motivo: 'En el servidor hay un cambio más nuevo de este registro' };
  }
  if (tabla === 'comprobantes') {
    if (actual) fila = await soloAnular(conexion, fila);
    else if (!fila.contenido) return { estado: 'rechazado', motivo: 'El comprobante llegó sin el archivo' };
  }
  // Cómo estaba antes, para el registro de movimientos (si se borra algo, ahí quedan todos sus datos).
  const antes = actual ? await leerFila(conexion, tabla, fila.id) : null;
  const version = await siguienteVersion(conexion);
  if (tabla === 'comprobantes' && actual) {
    await conexion.query('UPDATE comprobantes SET anulado_en = ?, actualizado_en = ?, eliminado = 0, version = ? WHERE id = ?',
      [fila.anulado_en, fila.actualizado_en, version, fila.id]);
    await registrar(conexion, tabla, antes, await leerFila(conexion, tabla, fila.id));
    return { estado: 'aplicado', version };
  }
  const columnas = ['id', ...Object.keys(TABLAS[tabla].columnas), ...(fila.contenido ? ['contenido'] : []), 'actualizado_en', 'eliminado', 'version'];
  const valores = columnas.map((c) => (c === 'version' ? version : fila[c]));
  // El contenido de un archivo no cambia nunca: si ya está guardado, se deja el que hay.
  const actualizar = columnas.filter((c) => c !== 'id')
    .map((c) => {
      if (c === 'contenido') return '`contenido` = COALESCE(`contenido`, VALUES(`contenido`))';
      // Un celular con la app sin actualizar no manda este dato: no se pisa.
      if (c === 'pagado_por') return '`pagado_por` = COALESCE(VALUES(`pagado_por`), `pagado_por`)';
      // el tamaño tiene que seguir coincidiendo con los bytes guardados
      if (tabla === 'archivos' && c === 'tamanio') return '`tamanio` = IF(`contenido` IS NULL, VALUES(`tamanio`), `tamanio`)';
      return `\`${c}\` = VALUES(\`${c}\`)`;
    }).join(', ');
  // SAVEPOINT: si esta fila falla (por ejemplo, nombra a un paciente que no existe) se deshace solo ella.
  await conexion.query('SAVEPOINT fila');
  try {
    await conexion.query(
      `INSERT INTO \`${tabla}\` (${columnas.map((c) => `\`${c}\``).join(', ')}) VALUES (?) ON DUPLICATE KEY UPDATE ${actualizar}`,
      [valores]
    );
  } catch (error) {
    await conexion.query('ROLLBACK TO SAVEPOINT fila');
    if (ERRORES_DE_DATOS.has(error.code) || error.sqlState === '45000') {
      return { estado: 'rechazado', motivo: error.sqlState === '45000' ? error.sqlMessage : `Dato inválido (${error.code})`, reintentar: error.code === 'ER_NO_REFERENCED_ROW_2' };
    }
    throw error;
  }
  // Se vuelve a leer porque algunos datos los calcula la base (por ejemplo, las horas de la guardia).
  await registrar(conexion, tabla, antes, await leerFila(conexion, tabla, fila.id));
  return { estado: 'aplicado', version };
};

// Recibe los cambios del celular, los guarda y devuelve lo nuevo del servidor.
export const sincronizar = async (conexion, { desde = 0, cambios = {} } = {}) => {
  const aplicados = [];
  const rechazados = [];

  for (const tabla of ORDEN_TABLAS) {
    const filas = Array.isArray(cambios[tabla]) ? cambios[tabla] : [];
    // Dentro de cada tabla, las filas "padre" primero no hacen falta: cada tabla nombra solo a tablas anteriores,
    // salvo guardias -> pagos, que ya está resuelto porque pagos va antes en ORDEN_TABLAS.
    for (const original of filas) {
      let fila;
      try {
        fila = normalizarFila(tabla, original);
      } catch (error) {
        rechazados.push({ tabla, id: original?.id ?? null, motivo: error.message });
        continue;
      }
      const r = await guardarFila(conexion, tabla, fila);
      if (r.estado === 'aplicado') aplicados.push({ tabla, id: fila.id, version: r.version });
      else rechazados.push({ tabla, id: fila.id, motivo: r.motivo, reintentar: Boolean(r.reintentar) });
    }
  }

  // Lo que hay que mandarle al celular. Se lee dentro de la misma transacción, con la versión tope ya fijada.
  const [[{ valor }]] = await conexion.query('SELECT valor FROM contador_sync WHERE id = 1');
  const tope = Number(valor);
  const nuevos = {};
  for (const tabla of ORDEN_TABLAS) {
    const columnas = ['id', ...Object.keys(TABLAS[tabla].columnas), ...(TABLAS[tabla].soloLectura || []), 'actualizado_en', 'eliminado', 'version'];
    const [filas] = await conexion.query(
      `SELECT ${columnas.map((c) => `\`${c}\``).join(', ')} FROM \`${tabla}\` WHERE version > ? AND version <= ? ORDER BY version`,
      [Number(desde) || 0, tope]
    );
    if (filas.length) nuevos[tabla] = filas.map(aFormatoApp);
  }
  return { version: tope, cambios: nuevos, aplicados, rechazados };
};

// MySQL devuelve 'AAAA-MM-DD HH:MM:SS'; la app usa 'AAAA-MM-DD HH:MM'.
const aFormatoApp = (fila) => {
  const salida = { ...fila };
  for (const c of ['ingreso', 'salida']) {
    if (typeof salida[c] === 'string') salida[c] = salida[c].slice(0, 16);
  }
  salida.actualizado_en = Number(salida.actualizado_en);
  salida.version = Number(salida.version);
  return salida;
};
