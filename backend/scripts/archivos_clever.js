// explicación del archivo: genera en BDD/clever copias de los .sql sin CREATE DATABASE ni USE,
// para importarlas a mano desde el phpMyAdmin de Clever Cloud (que no deja crear ni cambiar de base).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const bdd = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'BDD');
const salida = path.join(bdd, 'clever');
fs.mkdirSync(salida, { recursive: true });
const pares = [
  ['badante_admin.sql', '1_tablas.sql'],
  ['vistas.sql', '2_vistas.sql'],
  ['procedimientos.sql', '3_procedimiento.sql'],
  ['triggers.sql', '4_triggers.sql'],
  ['datos_prueba.sql', '5_datos_prueba_opcional.sql']
];
for (const [origen, destino] of pares) {
  const sql = fs.readFileSync(path.join(bdd, origen), 'utf8');
  const limpio = sql
    .replace(/^CREATE DATABASE[\s\S]*?;\s*$/m, '')
    .replace(/^USE\s+`?\w+`?;\s*$/gm, '');
  fs.writeFileSync(path.join(salida, destino), `-- Copia para Clever Cloud (generada con npm run db:archivos-clever). Importar en orden numérico.\n${limpio}`);
  console.log(`✔ BDD/clever/${destino}`);
}
