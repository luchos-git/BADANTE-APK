// explicación del archivo: tablas que la app guarda en el celular (SQLite). Son las mismas columnas que en MySQL,
// así la sincronización manda y recibe filas sin traducir nada.
export const TABLAS = {
  configuracion: ['valor'],
  cuidadores: ['nombre_completo', 'edad', 'altura', 'telefono', 'alias_pago', 'titular_cuenta', 'cuenta_banco', 'experiencia', 'localidad', 'genero', 'cv_url', 'descripcion', 'valor_hora', 'activo'],
  pacientes: ['nombre_completo', 'edad', 'altura', 'localidad', 'direccion', 'genero', 'condicion_tratamiento', 'descripcion', 'id_cuidador'],
  familiares: ['id_paciente', 'nombre_completo', 'rol_familiar', 'localidad', 'telefono', 'telefono_alt', 'principal'],
  pagos: ['id_cuidador', 'titular_cuenta', 'cuenta_banco', 'fecha', 'monto', 'horas', 'medio', 'concepto', 'cuenta', 'notas', 'periodo_desde', 'periodo_hasta'],
  guardias: ['id_cuidador', 'id_paciente', 'ingreso', 'salida', 'tipo_guardia', 'estado', 'localidad', 'valor_hora', 'horas', 'notas', 'id_pago'],
  notas_informe: ['anio', 'mes', 'quincena', 'notas'],
  // CV, foto, antecedentes penales y recomendaciones de cada cuidador/a (solo los datos; los bytes van en archivos_contenido)
  archivos: ['id_cuidador', 'tipo', 'nombre', 'mime', 'tamanio', 'descripcion', 'fecha']
};

// Columnas que calcula el servidor: se reciben pero no se mandan.
export const SOLO_SERVIDOR = { guardias: ['horas'] };

// Mismo orden que en el servidor: primero los "padres".
export const ORDEN_TABLAS = Object.keys(TABLAS);

// Tipos de documento de un cuidador. Los "únicos" reemplazan al anterior al subir uno nuevo.
export const TIPOS_UNICOS = ['cv', 'foto', 'antecedentes'];

export const CONFIG_INICIAL = {
  valor_hora: String(100000 / 24),
  dia_corte: '16',
  medio_pago: 'Transf bancaria',
  concepto_pago: 'Honorarios',
  cuenta_agencia: ''
};

export const sqlCrearTablas = () => {
  const sentencias = ORDEN_TABLAS.map((tabla) => `CREATE TABLE IF NOT EXISTS ${tabla} (
    id TEXT PRIMARY KEY NOT NULL,
    ${TABLAS[tabla].map((c) => `${c}`).join(',\n    ')},
    actualizado_en INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 0,
    eliminado INTEGER NOT NULL DEFAULT 0
  )`);
  // Cola de cambios hechos en el celular que todavía no llegaron al servidor.
  sentencias.push(`CREATE TABLE IF NOT EXISTS pendientes (
    tabla TEXT NOT NULL,
    id TEXT NOT NULL,
    marca INTEGER NOT NULL,
    intentos INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    PRIMARY KEY (tabla, id)
  )`);
  // Datos propios de este celular: versión sincronizada, sesión, servidor...
  // Bytes de cada archivo (en base64), aparte para no cargarlos en memoria con el resto de los datos.
  // Un archivo nunca cambia: si está acá, está completo.
  sentencias.push('CREATE TABLE IF NOT EXISTS archivos_contenido (id TEXT PRIMARY KEY NOT NULL, contenido TEXT NOT NULL)');
  sentencias.push('CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY NOT NULL, valor TEXT)');
  sentencias.push('CREATE INDEX IF NOT EXISTS ix_guardias_ingreso ON guardias (ingreso)');
  return sentencias;
};
