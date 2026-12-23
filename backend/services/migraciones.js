// explicación del archivo: pone al día la base de Clever Cloud cuando la app suma datos nuevos (tablas y columnas).
// Corre sola al arrancar el servidor en Render: así un deploy alcanza y no hay que importar SQL a mano.
// Solo AGREGA (CREATE TABLE IF NOT EXISTS / ADD COLUMN): nunca borra ni cambia lo que ya está cargado.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../config/conexion.js';

const carpetaBDD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'BDD');

// Separa un .sql en sentencias respetando DELIMITER (igual que scripts/instalar_bd.js).
const dividir = (sql) => {
  let delimitador = ';';
  let actual = '';
  const sentencias = [];
  for (const linea of sql.split(/\r?\n/)) {
    const t = linea.trim();
    const cambio = /^DELIMITER\s+(\S+)/i.exec(t);
    if (cambio) { delimitador = cambio[1]; continue; }
    if (t === '' || t.startsWith('--')) continue;
    actual += `${linea}\n`;
    if (t.endsWith(delimitador)) { sentencias.push(actual.trim().slice(0, -delimitador.length).trim()); actual = ''; }
  }
  if (actual.trim()) sentencias.push(actual.trim());
  return sentencias;
};

// Tablas nuevas de la fase 1 (las mismas que están en BDD/badante_admin.sql para una instalación desde cero).
export const TABLAS_NUEVAS = {
  tarifas: `CREATE TABLE IF NOT EXISTS \`tarifas\` (
  \`id\`                   CHAR(36)      NOT NULL,
  \`id_paciente\`          CHAR(36)      NOT NULL,
  \`id_cuidador\`          CHAR(36)      NULL,                 -- NULL = vale para cualquier cuidador/a de ese paciente
  \`tipo_guardia\`         VARCHAR(30)   NULL,                 -- NULL = vale para cualquier tipo de guardia
  \`valor_hora_familia\`   DECIMAL(14,6) NOT NULL,             -- lo que paga la familia por cada hora
  \`porcentaje_cuidadora\` DECIMAL(5,2)  NOT NULL,             -- qué parte de eso cobra la cuidadora (el resto es de la agencia)
  \`vigente_desde\`        DATE          NOT NULL,             -- desde qué día vale (un aumento es una tarifa nueva)
  \`notas\`                VARCHAR(500)  NULL,
  \`actualizado_en\`       BIGINT UNSIGNED NOT NULL,
  \`version\`              BIGINT UNSIGNED NOT NULL DEFAULT 0,
  \`eliminado\`            TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (\`id\`),
  KEY \`ix_tarifas_version\` (\`version\`),
  KEY \`ix_tarifas_paciente\` (\`id_paciente\`, \`vigente_desde\`),
  CONSTRAINT \`fk_tarifa_paciente\` FOREIGN KEY (\`id_paciente\`) REFERENCES \`pacientes\` (\`id\`),
  CONSTRAINT \`fk_tarifa_cuidador\` FOREIGN KEY (\`id_cuidador\`) REFERENCES \`cuidadores\` (\`id\`),
  CONSTRAINT \`ck_tarifa_valor\` CHECK (\`valor_hora_familia\` >= 0),
  CONSTRAINT \`ck_tarifa_porcentaje\` CHECK (\`porcentaje_cuidadora\` BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`,
  feriados: `CREATE TABLE IF NOT EXISTS \`feriados\` (
  \`id\`             CHAR(36)     NOT NULL,
  \`fecha\`          DATE         NOT NULL,
  \`nombre\`         VARCHAR(120) NOT NULL,
  \`alcance\`        ENUM('nacional','CABA','Provincia') NOT NULL DEFAULT 'nacional',
  \`tipo\`           ENUM('feriado','puente') NOT NULL DEFAULT 'feriado',   -- los dos se pagan x2
  \`actualizado_en\` BIGINT UNSIGNED NOT NULL,
  \`version\`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  \`eliminado\`      TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (\`id\`),
  KEY \`ix_feriados_version\` (\`version\`),
  KEY \`ix_feriados_fecha\` (\`fecha\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`,
  // Comprobantes de pago (opcionales, siempre en PDF). Solo los ven las directoras.
  comprobantes: `CREATE TABLE IF NOT EXISTS \`comprobantes\` (
  \`id\`             CHAR(36)      NOT NULL,
  \`id_pago\`        CHAR(36)      NOT NULL,
  \`nombre\`         VARCHAR(160)  NOT NULL,
  \`tamanio\`        INT UNSIGNED  NOT NULL,             -- en bytes
  \`subido_en\`      BIGINT UNSIGNED NOT NULL,           -- cuándo se subió (milisegundos)
  \`a_quien\`        VARCHAR(120)  NOT NULL,             -- a quién se le pagó, como figuraba al subirlo
  \`anulado_en\`     BIGINT UNSIGNED NULL,               -- si se subió por error se anula: nunca se cambia ni se borra
  \`contenido\`      MEDIUMBLOB    NOT NULL,             -- siempre PDF
  \`actualizado_en\` BIGINT UNSIGNED NOT NULL,
  \`version\`        BIGINT UNSIGNED NOT NULL DEFAULT 0,
  \`eliminado\`      TINYINT(1)    NOT NULL DEFAULT 0,
  PRIMARY KEY (\`id\`),
  KEY \`ix_comprobantes_version\` (\`version\`),
  KEY \`ix_comprobantes_pago\` (\`id_pago\`),
  CONSTRAINT \`fk_comprobante_pago\` FOREIGN KEY (\`id_pago\`) REFERENCES \`pagos\` (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci`
};

// Columnas nuevas en tablas que ya existían: [tabla, columna, definición]
export const COLUMNAS_NUEVAS = [
  ['cuidadores', 'forma_pago', "ENUM('semanal','al_terminar') NOT NULL DEFAULT 'semanal'"],
  ['pacientes', 'obra_social', 'VARCHAR(120) NULL'],
  ['pacientes', 'nro_afiliado', 'VARCHAR(60) NULL'],
  ['pacientes', 'emergencia_servicio', 'VARCHAR(120) NULL'],
  ['pacientes', 'emergencia_telefono', 'VARCHAR(30) NULL'],
  ['pacientes', 'jurisdiccion', "ENUM('CABA','Provincia') NULL"],
  ['pagos', 'pagado_por', 'VARCHAR(80) NULL'],
  ['guardias', 'valor_hora_familia', 'DECIMAL(14,6) NULL'],
  ['guardias', 'porcentaje_cuidadora', 'DECIMAL(5,2) NULL'],
  ['guardias', 'horas_dobles', 'DECIMAL(6,2) NOT NULL DEFAULT 0'],
  ['guardias', 'pago_al_terminar', 'TINYINT(1) NOT NULL DEFAULT 0']
];

// Tablas de Finanzas (categorías con tope, gastos, gastos fijos, cuotas y otros ingresos): están en BDD/finanzas.sql.
export const sentenciasFinanzas = () => dividir(fs.readFileSync(path.join(carpetaBDD, 'finanzas.sql'), 'utf8'));

export async function actualizarEsquema(conexion = pool) {
  for (const sql of Object.values(TABLAS_NUEVAS)) await conexion.query(sql);
  for (const sql of sentenciasFinanzas()) await conexion.query(sql);
  const [filas] = await conexion.query(
    'SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()'
  );
  const existentes = new Set(filas.map((f) => `${f.tabla}.${f.columna}`));
  const agregadas = [];
  for (const [tabla, columna, definicion] of COLUMNAS_NUEVAS) {
    if (existentes.has(`${tabla}.${columna}`)) continue;
    await conexion.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`);
    agregadas.push(`${tabla}.${columna}`);
  }
  if (agregadas.length) {
    console.log('Base actualizada, columnas nuevas:', agregadas.join(', '));
    // Las vistas y el procedimiento de informes ahora suman las horas de feriado (x2): se vuelven a crear.
    for (const archivo of ['vistas.sql', 'procedimientos.sql']) {
      for (const sentencia of dividir(fs.readFileSync(path.join(carpetaBDD, archivo), 'utf8'))) {
        // La base ya es la de la conexión (en Clever no se puede cambiar): se saltean CREATE DATABASE y USE.
        if (/^(CREATE DATABASE|USE)\b/i.test(sentencia)) continue;
        await conexion.query(sentencia);
      }
    }
  }
  const feriados = await cargarFeriadosIniciales(conexion);
  if (feriados) console.log(`Se cargaron ${feriados} feriados iniciales`);
  return agregadas;
}

// Feriados que se cargan solos la primera vez (tabla vacía). Fuente: calendario oficial (inamovibles 2027).
// Los trasladables y los puentes de 2027 todavía no están decretados: los agregan las directoras desde la app.
export const FERIADOS_INICIALES = [
  ['2026-12-25', 'Navidad'],
  ['2027-01-01', 'Año Nuevo'],
  ['2027-02-08', 'Carnaval'],
  ['2027-02-09', 'Carnaval'],
  ['2027-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia'],
  ['2027-03-26', 'Viernes Santo'],
  ['2027-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'],
  ['2027-05-01', 'Día del Trabajador'],
  ['2027-05-25', 'Día de la Revolución de Mayo'],
  ['2027-06-20', 'Paso a la Inmortalidad del Gral. Manuel Belgrano'],
  ['2027-07-09', 'Día de la Independencia'],
  ['2027-12-08', 'Inmaculada Concepción de María'],
  ['2027-12-25', 'Navidad']
];
// Identificador fijo por fecha: si se corre dos veces no se duplica.
export const idFeriadoInicial = (fecha) => `fe12ad00-0000-4000-8000-${fecha.replace(/-/g, '')}0000`;

export async function cargarFeriadosIniciales(origen = pool) {
  // Una sola conexión: LAST_INSERT_ID() vale solo dentro de la misma conexión.
  const conexion = origen.getConnection ? await origen.getConnection() : origen;
  try {
    return await cargarCon(conexion);
  } finally {
    if (conexion !== origen) conexion.release();
  }
}

async function cargarCon(conexion) {
  const [[{ cantidad }]] = await conexion.query('SELECT COUNT(*) AS cantidad FROM feriados');
  if (Number(cantidad) > 0) return 0;
  for (const [fecha, nombre] of FERIADOS_INICIALES) {
    // Cada fila lleva su número de versión, igual que cualquier cambio: así los celulares la bajan en la próxima sincronización.
    await conexion.query('UPDATE contador_sync SET valor = LAST_INSERT_ID(valor + 1) WHERE id = 1');
    await conexion.query(
      `INSERT IGNORE INTO feriados (id, fecha, nombre, alcance, tipo, actualizado_en, version, eliminado)
       VALUES (?, ?, ?, 'nacional', 'feriado', 1, LAST_INSERT_ID(), 0)`,
      [idFeriadoInicial(fecha), fecha, nombre]
    );
  }
  return FERIADOS_INICIALES.length;
}
