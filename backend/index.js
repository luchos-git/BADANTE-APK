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
import { conectorRutas, cuidadoraRutas } from './routes/cuidadora.js';
import { prepararTablas } from './services/movimientos.js';
import { actualizarEsquema } from './services/migraciones.js';
import { revisarInformeDiario } from './services/informeDiario.js';
import { borrarUbicacionesViejas } from './services/fichajes.js';
import { conectorActivo, prepararConector } from './services/tablasConector.js';
import { enviarMailsPendientes } from './services/seguridad.js';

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
  if (base === 'ok' && !process.env.SIN_ESCUCHAR) {
    revisarInformeDiario().catch((e) => console.error('Informe diario:', e.message));
    enviarMailsPendientes().catch((e) => console.error('Mail de seguridad:', e.message));
  }
});

// Antes de la primera sincronización, la base tiene que tener las tablas y columnas nuevas (se agregan solas al arrancar).
let esquemaListo = Promise.resolve();
const esperarEsquema = (req, res, next) => { esquemaListo.then(() => next(), () => next()); };

app.use('/api/sync', autenticar, esperarEsquema, syncRutas);
app.use('/api/movimientos', autenticar, movimientosRutas);
// Conector para la app de cuidadoras: apagado salvo CONECTOR_CUIDADORAS=activo (ver texto/LEEME-CONECTOR-CUIDADORAS.md).
// /api/cuidadora usa la llave de cada cuidadora (no la clave de la app); /api/conector es para las directoras.
app.use('/api/cuidadora/v1', cuidadoraRutas);
app.use('/api/conector', autenticar, conectorRutas);
app.use('/api', autenticar, consultasRutas);

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta inexistente' }));
app.get('/', (req, res) => res.type('text').send('Badante Admin API funcionando. La app usa /api/sync.'));
app.use(manejarErrores);

// Las pruebas importan "app" sin abrir el puerto.
if (process.env.NODE_ENV !== 'test' && !process.env.SIN_ESCUCHAR) {
  app.listen(PORT, () => console.log(`Servidor Badante Admin en http://localhost:${PORT}`));
  // Tablas del registro de movimientos (se crean solas) y revisión del informe diario cada 10 minutos.
  esquemaListo = actualizarEsquema().catch((e) => console.error('No se pudo actualizar la base (tablas y columnas nuevas):', e.message));
  prepararTablas().catch((e) => console.error('No se pudieron preparar las tablas de movimientos:', e.message));
  setInterval(() => enviarMailsPendientes().catch((e) => console.error('Mail de seguridad:', e.message)), 10 * 60_000).unref();
  // Ubicaciones de más de 90 días: se borran solas (lo promete el aviso de privacidad de las cuidadoras).
  const limpiarUbicaciones = () => conectorActivo() && prepararConector().then(() => borrarUbicacionesViejas()).catch((e) => console.error('Ubicaciones viejas:', e.message));
  esquemaListo.then(limpiarUbicaciones);
  setInterval(limpiarUbicaciones, 60 * 60_000).unref();
  setInterval(() => revisarInformeDiario().catch((e) => console.error('Informe diario:', e.message)), 10 * 60_000).unref();
}

export default app;
