// explicación del archivo: consultas de solo lectura (sirven para Thunder Client, para revisar la base y para futuros paneles web)
// La app trabaja con su propia copia de los datos en el celular; de acá solo usa /archivos/:id para bajar los CV y las fotos.
import { Router } from 'express';
import pool from '../config/conexion.js';
import { ErrorHttp, fecha, texto, uuidValido } from '../config/utiles.js';
import { TABLAS } from '../services/esquema.js';

const router = Router();

// GET /api/datos/:tabla?buscar=texto  -> filas activas de cuidadores, pacientes, familiares, pagos, guardias...
router.get('/datos/:tabla', async (req, res) => {
  const tabla = req.params.tabla;
  if (!Object.hasOwn(TABLAS, tabla)) throw new ErrorHttp(404, 'No existe esa tabla');
  const buscar = texto(req.query.buscar, 'buscar', { max: 80, opcional: true });
  const tieneNombre = 'nombre_completo' in TABLAS[tabla].columnas;
  const [filas] = await pool.query(
    `SELECT ${TABLAS[tabla].soloSubida ? ['id', ...Object.keys(TABLAS[tabla].columnas), 'actualizado_en', 'version'].map((c) => `\`${c}\``).join(', ') : '*'} FROM \`${tabla}\` WHERE eliminado = 0 ${buscar && tieneNombre ? 'AND nombre_completo LIKE ?' : ''} ORDER BY ${tieneNombre ? 'nombre_completo' : 'version DESC'} LIMIT 500`,
    buscar && tieneNombre ? [`%${buscar}%`] : []
  );
  res.json(filas);
});

// GET /api/guardias?desde=AAAA-MM-DD&hasta=AAAA-MM-DD  -> guardias con nombres, estado e importe (vista_guardias_detalle)
router.get('/guardias', async (req, res) => {
  const desde = fecha(req.query.desde, 'desde', { opcional: true }) || '2000-01-01';
  const hasta = fecha(req.query.hasta, 'hasta', { opcional: true }) || '2100-12-31';
  const [filas] = await pool.query(
    'SELECT * FROM vista_guardias_detalle WHERE ingreso >= ? AND ingreso < DATE_ADD(?, INTERVAL 1 DAY) ORDER BY ingreso',
    [desde, hasta]
  );
  res.json(filas);
});

// GET /api/pagos/pendientes -> cuánto se le debe a cada cuidador/a (vista_pagos_pendientes)
router.get('/pagos/pendientes', async (req, res) => {
  const [filas] = await pool.query('SELECT * FROM vista_pagos_pendientes ORDER BY cuidador');
  res.json(filas);
});

// GET /api/informes?desde=AAAA-MM-DD&hasta=AAAA-MM-DD -> resumen por cuidador/a (procedimiento informe_periodo) y pagos del período
router.get('/informes', async (req, res) => {
  const desde = fecha(req.query.desde, 'desde');
  const hasta = fecha(req.query.hasta, 'hasta');
  const [[resumen]] = await pool.query('CALL informe_periodo(?, ?)', [desde, hasta]);
  const [pagos] = await pool.query(
    'SELECT titular_cuenta, cuenta_banco, fecha, monto, horas, medio, concepto, cuenta FROM pagos WHERE eliminado = 0 AND fecha BETWEEN ? AND ? ORDER BY fecha',
    [desde, hasta]
  );
  res.json({ desde, hasta, resumen, pagos });
});

// Busca un archivo (CV o foto) con sus bytes. 404 si no existe o si todavía no terminó de subir.
const buscarArchivo = async (id) => {
  if (!uuidValido.test(String(id))) throw new ErrorHttp(400, 'Identificador inválido');
  const [[archivo]] = await pool.query(
    'SELECT id, id_cuidador, tipo, nombre, mime, tamanio, contenido FROM archivos WHERE id = ? AND eliminado = 0', [id]
  );
  if (!archivo || !archivo.contenido) throw new ErrorHttp(404, 'El archivo no está en el servidor (puede estar subiendo todavía)');
  return archivo;
};

// GET /api/archivos/:id  -> { id, nombre, mime, tamanio, contenido (base64) }: lo usa la app para guardarlo en el celular
router.get('/archivos/:id', async (req, res) => {
  const { contenido, ...datos } = await buscarArchivo(req.params.id);
  res.json({ ...datos, contenido: contenido.toString('base64') });
});

// GET /api/archivos/:id/descargar  -> el archivo tal cual (para abrirlo desde el navegador o Thunder Client)
router.get('/archivos/:id/descargar', async (req, res) => {
  const archivo = await buscarArchivo(req.params.id);
  res.set('Content-Type', archivo.mime);
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(archivo.nombre)}`);
  res.send(archivo.contenido);
});

// GET /api/comprobantes/:id  -> { id, nombre, contenido (base64) }: el PDF de un comprobante de pago (solo directoras)
router.get('/comprobantes/:id', async (req, res) => {
  if (!uuidValido.test(req.params.id)) throw new ErrorHttp(400, 'Identificador inválido');
  const [[c]] = await pool.query('SELECT id, nombre, contenido FROM comprobantes WHERE id = ?', [req.params.id]);
  if (!c) throw new ErrorHttp(404, 'El comprobante no está en el servidor (puede estar subiendo todavía)');
  res.json({ ...c, contenido: c.contenido.toString('base64') });
});

export default router;
