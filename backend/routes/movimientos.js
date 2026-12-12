// explicación del archivo: registro de movimientos (para revisar, bajar el PDF o mandarlo por mail a mano)
//   GET  /api/movimientos?dia=AAAA-MM-DD         -> lista del día (por defecto, hoy)
//   GET  /api/movimientos/pdf?dia=AAAA-MM-DD     -> el PDF de ese día
//   POST /api/movimientos/enviar { dia }         -> manda ya el mail de ese día (sirve para probar Resend)
import { Router } from 'express';
import pool from '../config/conexion.js';
import { ErrorHttp, fecha } from '../config/utiles.js';
import { movimientosDelDia, nombresParaInforme } from '../services/movimientos.js';
import { armarPdf, enviarInformeDe } from '../services/informeDiario.js';
import { correoConfigurado } from '../services/correo.js';

const router = Router();

const elDia = async (valor) => {
  const dia = fecha(valor, 'El día', { opcional: true });
  if (dia) return dia;
  const [[{ hoy }]] = await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hoy");
  return hoy;
};

router.get('/', async (req, res) => {
  const dia = await elDia(req.query.dia);
  res.json({ dia, movimientos: await movimientosDelDia(dia) });
});

router.get('/pdf', async (req, res) => {
  const dia = await elDia(req.query.dia);
  const pdf = await armarPdf(dia, await movimientosDelDia(dia), await nombresParaInforme());
  res.set('Content-Disposition', `attachment; filename="movimientos-${dia}.pdf"`).type('application/pdf').send(pdf);
});

router.post('/enviar', async (req, res) => {
  if (!correoConfigurado()) throw new ErrorHttp(503, 'Falta configurar RESEND_API_KEY e INFORME_PARA en el servidor');
  const dia = await elDia(req.body?.dia);
  try {
    res.json({ dia, ...(await enviarInformeDe(dia, { mandarVacio: true })) });
  } catch (error) {
    throw new ErrorHttp(502, `No se pudo mandar el mail: ${error.message}`);
  }
});

export default router;
