// explicación del archivo: arranque del servidor Express (API de Badante Admin)
// El servidor es solo el "punto de encuentro" de los celulares: la app trabaja sin él y le manda los cambios
// cuando puede. Por eso no importa si Render lo tiene dormido unos segundos.
import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import pool from './config/conexion.js';
import { manejarErrores } from './config/utiles.js';
import { autenticar } from './middleware/autenticar.js';
import { limitar } from './middleware/limitar.js';
import syncRutas from './routes/sync.js';
import consultasRutas from './routes/consultas.js';
import movimientosRutas from './routes/movimientos.js';
import { prepararTablas } from './services/movimientos.js';
import { revisarInformeDiario } from './services/informeDiario.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Render usa un proxy: necesario para ver la IP real de quien se conecta.
app.set('trust proxy', 1);
app.disable('x-powered-by');
// La app nativa no manda "Origin"; se permite CORS para poder probar la versión web de Expo.
app.use(cors({ origin: process.env.CORS_ORIGEN || true }));
// Grande porque los CV suben dentro de la sincronización (en base64 ocupan un tercio más).
app.use(express.json({ limit: process.env.LIMITE_JSON || '30mb' }));
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', limitar({ ventanaMs: 60_000, maximo: Number(process.env.LIMITE_PEDIDOS) || 300 }));

// GET /api/salud -> la app la usa para "despertar" a Render y saber si hay conexión.
app.get('/api/salud', async (req, res) => {
  let base = 'ok';
  try { await pool.query('SELECT 1'); } catch { base = 'sin conexión'; }
  res.json({ servidor: 'ok', base, hora: Date.now() });
  // De paso revisa si falta mandar el informe diario (UptimeRobot visita esta ruta cada 5 minutos).
  if (base === 'ok' && !process.env.SIN_ESCUCHAR) revisarInformeDiario().catch((e) => console.error('Informe diario:', e.message));
});

app.use('/api/sync', autenticar, syncRutas);
app.use('/api/movimientos', autenticar, movimientosRutas);
app.use('/api', autenticar, consultasRutas);

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta inexistente' }));
app.get('/', (req, res) => res.type('text').send('Badante Admin API funcionando. La app usa /api/sync.'));
app.use(manejarErrores);

// Las pruebas importan "app" sin abrir el puerto.
if (process.env.NODE_ENV !== 'test' && !process.env.SIN_ESCUCHAR) {
  app.listen(PORT, () => console.log(`Servidor Badante Admin en http://localhost:${PORT}`));
  // Tablas del registro de movimientos (se crean solas) y revisión del informe diario cada 10 minutos.
  prepararTablas().catch((e) => console.error('No se pudieron preparar las tablas de movimientos:', e.message));
  setInterval(() => revisarInformeDiario().catch((e) => console.error('Informe diario:', e.message)), 10 * 60_000).unref();
}

export default app;
