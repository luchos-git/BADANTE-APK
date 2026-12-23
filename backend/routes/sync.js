// explicación del archivo: ruta única de sincronización que usa la app (subir y bajar cambios en un solo viaje)
import { Router } from 'express';
import { transaccion } from '../config/conexion.js';
import { ErrorHttp, numero } from '../config/utiles.js';
import { sincronizar } from '../services/sincronizacion.js';
import { prepararTablas } from '../services/movimientos.js';
import { estadoParaDirectoras } from '../services/seguridad.js';

const router = Router();
const MAX_FILAS = 2000;

// POST /api/sync  { desde, cambios: { cuidadores: [...], guardias: [...] } }
router.post('/', async (req, res) => {
  const desde = numero(req.body?.desde ?? 0, 'desde', { min: 0, entero: true });
  const cambios = req.body?.cambios && typeof req.body.cambios === 'object' ? req.body.cambios : {};
  const total = Object.values(cambios).reduce((n, filas) => n + (Array.isArray(filas) ? filas.length : 0), 0);
  if (total > MAX_FILAS) throw new ErrorHttp(413, `Se pueden mandar hasta ${MAX_FILAS} cambios por vez`);
  await prepararTablas().catch(() => {}); // el registro de movimientos necesita su tabla
  const resultado = await transaccion((conexion) => sincronizar(conexion, { desde, cambios }));
  // Alertas de la app de cuidadoras. Si esto fallara, la sincronización sigue igual y la app se queda con lo último que sabía.
  const seguridad = await estadoParaDirectoras().catch((e) => { console.error('Alertas de seguridad:', e.message); return undefined; });
  res.json({ ...resultado, seguridad, servidor_hora: Date.now() });
});

export default router;
