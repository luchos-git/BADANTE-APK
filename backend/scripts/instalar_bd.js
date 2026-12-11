// explicación del archivo: instala (o actualiza) la base leyendo los archivos de la carpeta BDD
// Sirve para XAMPP y también para Clever Cloud (la base ya existe y no se puede crear desde acá).
//   npm run db:instalar         -> tablas, vistas, procedimiento y triggers
//   npm run db:datos-prueba     -> lo mismo + datos de ejemplo (registros falsos)
// Es seguro repetirlo: no borra datos ni elimina la base.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { explicarErrorConexion } from '../config/errorConexion.js';

process.env.SIN_COMPROBAR_BD = '1';
const { configuracionBD, default: poolSinUsar } = await import('../config/conexion.js');
await poolSinUsar.end();   // este script abre su propia conexión
const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'BDD');

const esLocal = ['localhost', '127.0.0.1', '::1'].includes(String(configuracionBD.host).toLowerCase());
const conDatos = process.argv.includes('--con-datos-prueba');
if (conDatos && !esLocal && !process.argv.includes('--permitir-remota')) {
  console.error(`Por seguridad, los datos de prueba no se cargan en una base remota (${configuracionBD.host}).
Si es lo que querés, agregá --permitir-remota.`);
  process.exit(1);
}

const archivos = ['badante_admin.sql', 'vistas.sql', 'procedimientos.sql', 'triggers.sql'];
if (conDatos) archivos.push('datos_prueba.sql');

// Separa el archivo en sentencias respetando el cambio de DELIMITER de los procedimientos y triggers.
export const dividir = (sql) => {
  let delimitador = ';';
  let actual = '';
  const sentencias = [];
  for (const linea of sql.split(/\r?\n/)) {
    const t = linea.trim();
    const cambio = /^DELIMITER\s+(\S+)/i.exec(t);
    if (cambio) { delimitador = cambio[1]; continue; }
    if (t === '' || t.startsWith('--')) continue;
    actual += linea + '\n';
    if (t.endsWith(delimitador)) {
      sentencias.push(actual.trim().slice(0, -delimitador.length).trim());
      actual = '';
    }
  }
  if (actual.trim()) sentencias.push(actual.trim());
  return sentencias;
};

const { database, ...sinBase } = configuracionBD;
try {
  const c = await mysql.createConnection(sinBase);
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci`);
  await c.end();
} catch (error) {
  if (!['ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR'].includes(error.code)) {
    console.error('No se pudo conectar:', explicarErrorConexion(error, configuracionBD));
    process.exit(1);
  }
  console.log('(El usuario no puede crear bases: se usa la que ya existe, como en Clever Cloud)');
}

let conexion;
try {
  conexion = await mysql.createConnection({ ...configuracionBD, multipleStatements: false });
} catch (error) {
  console.error('No se pudo conectar:', explicarErrorConexion(error, configuracionBD));
  process.exit(1);
}

for (const archivo of archivos) {
  const sql = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
  let n = 0;
  for (const sentencia of dividir(sql)) {
    // En Clever Cloud no se puede crear ni cambiar de base: se saltean CREATE DATABASE y USE.
    if (/^(CREATE DATABASE|USE)\b/i.test(sentencia)) continue;
    await conexion.query(sentencia);
    n++;
  }
  console.log(`✔ ${archivo} (${n} sentencias)`);
}
await conexion.end();
console.log(`Base "${database}" lista en ${configuracionBD.host}.`);
