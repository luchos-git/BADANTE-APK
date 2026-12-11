// Adaptador para las pruebas: imita la API de expo-sqlite (execAsync, runAsync, getAllAsync...) usando node:sqlite.
import { DatabaseSync } from 'node:sqlite';

export function abrirSqliteNode(ruta = ':memory:') {
  const db = new DatabaseSync(ruta);
  const normal = (p) => (p || []).map((v) => (typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v));
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, p) => db.prepare(sql).run(...normal(p)),
    getAllAsync: async (sql, p) => db.prepare(sql).all(...normal(p)).map((f) => ({ ...f })),
    getFirstAsync: async (sql, p) => { const f = db.prepare(sql).get(...normal(p)); return f ? { ...f } : null; },
    withTransactionAsync: async (fn) => {
      db.exec('BEGIN');
      try { await fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}
