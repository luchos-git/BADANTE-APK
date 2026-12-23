// explicación del archivo: base de datos del celular (SQLite). TODA la app lee y escribe acá, nunca espera al servidor.
// Cada cambio queda anotado en la tabla "pendientes" y la sincronización lo manda cuando hay conexión.
import { TABLAS, ORDEN_TABLAS, CONFIG_INICIAL, TIPOS_UNICOS, sqlCrearTablas } from './esquema.js';
import { nuevoId } from './ids.js';

let base = null;

// "conexion" permite usar otra base en las pruebas (la de Node). En el celular se abre expo-sqlite.
export async function abrirBase(conexion) {
  if (base) return base;
  if (conexion) {
    base = conexion;
  } else {
    // eslint-disable-next-line global-require
    const SQLite = require('expo-sqlite');
    base = await SQLite.openDatabaseAsync('badante.db');
    await base.execAsync('PRAGMA journal_mode = WAL;');
  }
  const antes = new Set((await base.getAllAsync("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => t.name));
  let hayNuevo = antes.has('meta') && ORDEN_TABLAS.some((t) => !antes.has(t));
  for (const sentencia of sqlCrearTablas()) await base.execAsync(sentencia);
  // Columnas nuevas: si una actualización de la app (eas update) agrega columnas, se suman a la base del celular
  // sin borrar nada. Así no hace falta reinstalar la APK ni perder lo cargado.
  for (const tabla of ORDEN_TABLAS) {
    const existentes = new Set((await base.getAllAsync(`PRAGMA table_info(${tabla})`)).map((c) => c.name));
    for (const c of TABLAS[tabla]) {
      if (existentes.has(c)) continue;
      await base.execAsync(`ALTER TABLE ${tabla} ADD COLUMN ${c}`);
      hayNuevo = true;
    }
  }
  // Si la app sumó tablas o columnas, la próxima sincronización baja todo de nuevo: otro celular ya pudo haber cargado esos datos
  // cuando este todavía no los conocía. Lo que está sin enviar no se toca.
  if (hayNuevo) await escribirMeta('version', 0);
  // Valores iniciales de configuración (con actualizado_en = 0: cualquier valor del servidor les gana).
  for (const [id, valor] of Object.entries(CONFIG_INICIAL)) {
    await base.runAsync('INSERT OR IGNORE INTO configuracion (id, valor, actualizado_en) VALUES (?, ?, 0)', [id, valor]);
  }
  return base;
}

export const cerrarBase = () => { base = null; };
const db = () => {
  if (!base) throw new Error('La base del celular todavía no está abierta');
  return base;
};

// ---------- lectura ----------
// conEliminados: también trae las bajas (sirve para mostrar el nombre de un cuidador dado de baja en una guardia vieja).
export async function leerTodo({ conEliminados = false } = {}) {
  const datos = {};
  for (const tabla of ORDEN_TABLAS) {
    datos[tabla] = await db().getAllAsync(`SELECT * FROM ${tabla}${conEliminados ? '' : ' WHERE eliminado = 0'}`);
  }
  return datos;
}

export async function leerConfiguracion() {
  const filas = await db().getAllAsync('SELECT id, valor FROM configuracion WHERE eliminado = 0');
  return { ...CONFIG_INICIAL, ...Object.fromEntries(filas.map((f) => [f.id, f.valor])) };
}

// ---------- escritura ----------
const limpiar = (tabla, datos) => {
  const fila = {};
  for (const c of TABLAS[tabla]) {
    const v = datos[c];
    fila[c] = v === undefined || v === '' ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v;
  }
  return fila;
};

// Crea o modifica una fila. Devuelve la fila guardada (con su id).
export async function guardar(tabla, datos) {
  if (!TABLAS[tabla]) throw new Error(`Tabla desconocida: ${tabla}`);
  const id = datos.id || nuevoId();
  const anterior = datos.id ? await db().getFirstAsync(`SELECT * FROM ${tabla} WHERE id = ?`, [id]) : null;
  // Si el reloj del celular quedó atrás de la última versión, igual avanzamos 1 ms para que "gane" este cambio.
  const marca = Math.max(Date.now(), (anterior?.actualizado_en || 0) + 1);
  const fila = { ...limpiar(tabla, { ...(anterior || {}), ...datos }), id, actualizado_en: marca, eliminado: datos.eliminado ? 1 : 0 };
  const columnas = Object.keys(fila);
  await db().withTransactionAsync(async () => {
    await db().runAsync(
      `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})
       ON CONFLICT(id) DO UPDATE SET ${columnas.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`,
      columnas.map((c) => fila[c])
    );
    await anotarPendiente(tabla, id, marca);
  });
  return fila;
}

// Guarda varias filas de distintas tablas en una sola transacción (por ejemplo: un pago y las guardias que salda).
export async function guardarVarios(lista) {
  const guardadas = [];
  await db().withTransactionAsync(async () => {
    for (const { tabla, datos } of lista) {
      const id = datos.id || nuevoId();
      const anterior = datos.id ? await db().getFirstAsync(`SELECT * FROM ${tabla} WHERE id = ?`, [id]) : null;
      const marca = Math.max(Date.now(), (anterior?.actualizado_en || 0) + 1);
      const fila = { ...limpiar(tabla, { ...(anterior || {}), ...datos }), id, actualizado_en: marca, eliminado: datos.eliminado ? 1 : 0 };
      const columnas = Object.keys(fila);
      await db().runAsync(
        `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})
         ON CONFLICT(id) DO UPDATE SET ${columnas.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`,
        columnas.map((c) => fila[c])
      );
      await anotarPendiente(tabla, id, marca);
      guardadas.push(fila);
    }
  });
  return guardadas;
}

// Baja lógica: la fila queda marcada como eliminada para que la baja viaje a los otros celulares.
export const eliminar = (tabla, id) => guardar(tabla, { id, eliminado: 1 });

export const guardarConfiguracion = (clave, valor) => guardar('configuracion', { id: clave, valor: String(valor ?? '') });

const anotarPendiente = (tabla, id, marca) =>
  db().runAsync(
    `INSERT INTO pendientes (tabla, id, marca, intentos, error) VALUES (?, ?, ?, 0, NULL)
     ON CONFLICT(tabla, id) DO UPDATE SET marca = excluded.marca, intentos = 0, error = NULL`,
    [tabla, id, marca]
  );

// ---------- archivos (CV y foto) ----------
// Guarda un documento nuevo de un cuidador. CV, foto y antecedentes reemplazan al anterior del mismo tipo;
// las recomendaciones se suman. Una recomendación puede ser solo escrita (sin archivo: contenido vacío, tamaño 0).
export async function guardarArchivo({ id_cuidador, tipo, nombre, mime, contenido, tamanio, descripcion = null, fecha = null }) {
  const id = nuevoId();
  if (contenido) await db().runAsync('INSERT OR REPLACE INTO archivos_contenido (id, contenido) VALUES (?, ?)', [id, contenido]);
  const anteriores = TIPOS_UNICOS.includes(tipo)
    ? await db().getAllAsync('SELECT id FROM archivos WHERE id_cuidador = ? AND tipo = ? AND eliminado = 0', [id_cuidador, tipo])
    : [];
  const lista = [{ tabla: 'archivos', datos: { id, id_cuidador, tipo, nombre, mime, tamanio: contenido ? tamanio : 0, descripcion, fecha } }]
    .concat(anteriores.map((a) => ({ tabla: 'archivos', datos: { id: a.id, eliminado: 1 } })));
  await guardarVarios(lista);
  for (const a of anteriores) await borrarContenido(a.id);
  return id;
}

// Comprobante de un pago: se guarda una sola vez. No hay función para cambiarlo ni borrarlo; si estaba mal, se anula y se sube otro.
export async function guardarComprobante({ id_pago, nombre, a_quien, contenido, tamanio }) {
  const id = nuevoId();
  await guardarContenido(id, contenido);
  await guardar('comprobantes', { id, id_pago, nombre, a_quien, tamanio, subido_en: Date.now() });
  return id;
}
export const anularComprobante = (id) => guardar('comprobantes', { id, anulado_en: Date.now() });

export async function quitarArchivo(id) {
  await eliminar('archivos', id);
  await borrarContenido(id);
}

export async function leerContenido(id) {
  const fila = await db().getFirstAsync('SELECT contenido FROM archivos_contenido WHERE id = ?', [id]);
  return fila ? fila.contenido : null;
}

export const guardarContenido = (id, contenido) =>
  db().runAsync('INSERT OR REPLACE INTO archivos_contenido (id, contenido) VALUES (?, ?)', [id, contenido]);

const borrarContenido = (id) => db().runAsync('DELETE FROM archivos_contenido WHERE id = ?', [id]);

// Archivos que otra directora subió y este celular todavía no bajó (primero las fotos, que se ven en las listas).
export const archivosSinContenido = (maximo = 10) =>
  db().getAllAsync(
    `SELECT a.id, a.tipo, a.tamanio FROM archivos a LEFT JOIN archivos_contenido c ON c.id = a.id
     WHERE a.eliminado = 0 AND a.tamanio > 0 AND c.id IS NULL ORDER BY CASE a.tipo WHEN 'foto' THEN 0 ELSE 1 END, a.version LIMIT ?`,
    [maximo]
  );

// ---------- meta (datos propios del celular) ----------
export async function leerMeta(clave, porDefecto = null) {
  const fila = await db().getFirstAsync('SELECT valor FROM meta WHERE clave = ?', [clave]);
  return fila ? fila.valor : porDefecto;
}
export const escribirMeta = (clave, valor) =>
  db().runAsync('INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor', [clave, valor === null || valor === undefined ? null : String(valor)]);

// ---------- usadas por la sincronización ----------
// Los archivos viajan con sus bytes: para no armar un pedido gigante se mandan pocos por viaje
// (los demás quedan para el viaje siguiente y "hayMas" avisa que hay que seguir).
const ARCHIVOS_POR_VIAJE = 2;
export async function lotePendiente(maximo = 300) {
  const todos = await db().getAllAsync('SELECT * FROM pendientes ORDER BY marca LIMIT ?', [maximo]);
  const cambios = {};
  const pendientes = [];
  let conBytes = 0;
  let hayMas = false;
  for (const p of todos) {
    const fila = await db().getFirstAsync(`SELECT * FROM ${p.tabla} WHERE id = ?`, [p.id]);
    if (!fila) continue;
    const { version, ...sinVersion } = fila;
    if (['archivos', 'comprobantes'].includes(p.tabla) && !fila.eliminado) {
      const contenido = await leerContenido(p.id);
      if (contenido) {
        if (conBytes >= ARCHIVOS_POR_VIAJE) { hayMas = true; continue; }
        // Si ya se subió una vez (version > 0) el servidor tiene los bytes: no hace falta mandarlos de nuevo.
        if (!version) { sinVersion.contenido = contenido; conBytes += 1; }
      }
    }
    pendientes.push(p);
    (cambios[p.tabla] = cambios[p.tabla] || []).push(sinVersion);
  }
  return { pendientes, cambios, hayMas: hayMas || todos.length === maximo };
}

export async function contarPendientes() {
  const fila = await db().getFirstAsync('SELECT COUNT(*) AS n, SUM(CASE WHEN error IS NOT NULL THEN 1 ELSE 0 END) AS conError FROM pendientes');
  return { cantidad: Number(fila?.n || 0), conError: Number(fila?.conError || 0) };
}

export async function erroresPendientes() {
  return db().getAllAsync('SELECT tabla, id, error, intentos FROM pendientes WHERE error IS NOT NULL ORDER BY marca');
}

// Lo que respondió el servidor sobre lo que mandamos.
export async function confirmarEnvio(pendientesEnviados, { aplicados = [], rechazados = [] }) {
  const marcas = new Map(pendientesEnviados.map((p) => [`${p.tabla}:${p.id}`, p.marca]));
  await db().withTransactionAsync(async () => {
    for (const a of aplicados) {
      // Solo se borra de la cola si no se volvió a modificar mientras viajaba.
      await db().runAsync('DELETE FROM pendientes WHERE tabla = ? AND id = ? AND marca = ?', [a.tabla, a.id, marcas.get(`${a.tabla}:${a.id}`) ?? -1]);
    }
    for (const r of rechazados) {
      if (r.reintentar) {
        await db().runAsync('UPDATE pendientes SET intentos = intentos + 1, error = ? WHERE tabla = ? AND id = ?', [r.motivo, r.tabla, r.id]);
      } else if (/más nuevo/i.test(r.motivo || '')) {
        // Otro celular lo cambió después: vale lo del servidor, que llega en la misma respuesta.
        await db().runAsync('DELETE FROM pendientes WHERE tabla = ? AND id = ?', [r.tabla, r.id]);
      } else {
        await db().runAsync('UPDATE pendientes SET intentos = intentos + 1, error = ? WHERE tabla = ? AND id = ?', [r.motivo, r.tabla, r.id]);
      }
    }
  });
}

// Guarda en el celular lo que bajó del servidor. Si hay un cambio local sin enviar que es más nuevo, se respeta el local.
export async function aplicarCambiosRemotos(cambios = {}) {
  let cantidad = 0;
  await db().withTransactionAsync(async () => {
    for (const tabla of ORDEN_TABLAS) {
      for (const remota of cambios[tabla] || []) {
        const pendiente = await db().getFirstAsync('SELECT marca FROM pendientes WHERE tabla = ? AND id = ?', [tabla, remota.id]);
        if (pendiente && pendiente.marca > Number(remota.actualizado_en)) continue;
        const columnas = ['id', ...TABLAS[tabla], 'actualizado_en', 'version', 'eliminado'];
        await db().runAsync(
          `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})
           ON CONFLICT(id) DO UPDATE SET ${columnas.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`,
          columnas.map((c) => (remota[c] === undefined ? null : remota[c]))
        );
        if (pendiente) await db().runAsync('DELETE FROM pendientes WHERE tabla = ? AND id = ?', [tabla, remota.id]);
        if (tabla === 'archivos' && Number(remota.eliminado)) await borrarContenido(remota.id);
        cantidad += 1;
      }
    }
  });
  return cantidad;
}

// Borra todo lo del celular (al cambiar de cuenta o de servidor). Lo que no se sincronizó se pierde.
export async function vaciarBase() {
  await db().withTransactionAsync(async () => {
    for (const tabla of ORDEN_TABLAS) await db().runAsync(`DELETE FROM ${tabla}`);
    await db().runAsync('DELETE FROM pendientes');
    await db().runAsync('DELETE FROM archivos_contenido');
    await db().runAsync("DELETE FROM meta WHERE clave IN ('version', 'ultima_sync')");
  });
  for (const [id, valor] of Object.entries(CONFIG_INICIAL)) {
    await db().runAsync('INSERT OR IGNORE INTO configuracion (id, valor, actualizado_en) VALUES (?, ?, 0)', [id, valor]);
  }
}
