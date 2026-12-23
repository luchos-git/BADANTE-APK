// explicación del archivo: rutas del CONECTOR para la app de cuidadoras (apagado si CONECTOR_CUIDADORAS no es "activo").
// Lado cuidadora, bajo /api/cuidadora/v1. "dispositivo" es { id, modelo }:
//   POST /dispositivo                { dispositivo }               -> { registrado } (al abrir la app sin sesión)
//   POST /vincular                   { codigo, pin, dispositivo }  -> { llave }   (primera vez o celular nuevo)
//   POST /reingresar                 { pin, dispositivo }          -> { llave }   (reinstaló la app en el mismo celular)
//   GET  /aviso-privacidad                                         -> { version, texto }
// Con sesión (cabeceras "Authorization: Bearer <llave>" y "X-Dispositivo: <id>"):
//   GET  /yo                                                       -> datos propios, si ya aceptó el aviso y qué funciones hay
//   POST /alerta                     { tipo }                      -> 'app-modificada' o 'celular-root'
//   POST /consentimiento             { version }                   -> acepta el aviso de privacidad
//   DELETE /consentimiento                                         -> lo retira (y corta la sesión de ese celular)
//   GET  /guardias?desde=AAAA-MM-DD&hasta=AAAA-MM-DD               -> sus guardias (requiere consentimiento)
//   POST /fichajes                   { id, id_guardia, tipo, momento, ubicacion, ... } -> "Llegué" / "Me voy" (ver services/fichajes.js)
//   GET  /pagos                                                    -> sus pagos (requiere consentimiento)
// Si la cuenta está bloqueada, todo responde 403 con detalle.bloqueada = true.
// Lado directoras (clave X-Clave-App, como el resto de la API), bajo /api/conector:
//   GET  /cuentas                    -> { cuentas, historial } (estado de cada cuenta y últimas alertas)
//   POST /codigos  { id_cuidador }   -> { codigo, horas }  crea la cuenta si no la tenía
//   POST /cuentas/:id/bloquear | /desbloquear | /liberar   (:id es el de la cuidadora)
//   GET  /fichajes?desde&hasta  o  ?id_guardia   -> { fichajes, con_app } quién llegó, a qué hora y dónde
//   POST /alertas/:id/vista          -> una directora ya leyó el aviso
import { Router } from 'express';
import { ErrorHttp, envolver, fecha, uuidValido } from '../config/utiles.js';
import { limitar } from '../middleware/limitar.js';
import * as c from '../services/conector.js';
import { listarFichajes, recibirFichaje } from '../services/fichajes.js';
import { historialAlertas, marcarVista } from '../services/seguridad.js';
import { conectorActivo, prepararConector } from '../services/tablasConector.js';

// Si el conector está apagado, estas rutas no existen (404).
const soloSiActivo = (req, res, next) => (conectorActivo() ? prepararConector().then(() => next(), next) : res.status(404).json({ error: 'Ruta inexistente' }));

// ---------- app de cuidadoras ----------
export const cuidadoraRutas = Router();
cuidadoraRutas.use(soloSiActivo);

// Pocos intentos por minuto: ni el código ni el PIN se pueden adivinar probando.
const pocosIntentos = limitar({ ventanaMs: 60_000, maximo: Number(process.env.LIMITE_INGRESOS) || 10, mensaje: 'Demasiados intentos. Esperá un minuto.' });

cuidadoraRutas.post('/dispositivo', pocosIntentos, c.vigilarSinLlave, envolver(async (req, res) => {
  res.json({ registrado: await c.celularRegistrado(req.body?.dispositivo) });
}));
cuidadoraRutas.post('/vincular', pocosIntentos, c.vigilarSinLlave, envolver(async (req, res) => {
  res.status(201).json({ version: c.VERSION_API, ...(await c.vincular(req.body)) });
}));
cuidadoraRutas.post('/reingresar', pocosIntentos, c.vigilarSinLlave, envolver(async (req, res) => {
  res.status(201).json({ version: c.VERSION_API, ...(await c.reingresar(req.body)) });
}));

cuidadoraRutas.get('/aviso-privacidad', (req, res) => res.json(c.AVISO_PRIVACIDAD));

// De acá para abajo hace falta la llave, y todo pedido se revisa.
cuidadoraRutas.use(c.autenticarCuidadora, c.vigilar);

cuidadoraRutas.post('/alerta', envolver(async (req, res) => {
  await c.alertaDesdeLaApp(req.cuidadora, String(req.body?.tipo || ''));
  res.status(201).json({ ok: true });
}));

cuidadoraRutas.get('/yo', envolver(async (req, res) => {
  const [datos, consentimiento] = await Promise.all([c.datosPropios(req.cuidadora.id_cuidador), c.consentimientoVigente(req.cuidadora.id_cuidador)]);
  res.json({ version: c.VERSION_API, cuidadora: datos, consentimiento: consentimiento || null, aviso_version: c.AVISO_PRIVACIDAD.version, funciones: ['fichajes'] });
}));

cuidadoraRutas.post('/consentimiento', envolver(async (req, res) => {
  await c.aceptarConsentimiento(req.cuidadora.id_cuidador, req.body?.version);
  res.status(201).json({ ok: true });
}));

cuidadoraRutas.delete('/consentimiento', envolver(async (req, res) => {
  await c.retirarConsentimiento(req.cuidadora.id_cuidador, req.cuidadora.id_acceso);
  res.json({ ok: true });
}));

cuidadoraRutas.get('/guardias', c.exigirConsentimiento, envolver(async (req, res) => {
  const hoy = new Date().toISOString().slice(0, 10);
  const desde = fecha(req.query.desde, 'Desde', { opcional: true }) || hoy;
  const hasta = fecha(req.query.hasta, 'Hasta', { opcional: true }) || desde;
  if (hasta < desde) throw new ErrorHttp(400, '"Hasta" no puede ser antes que "desde"');
  res.json({ version: c.VERSION_API, guardias: await c.guardiasPropias(req.cuidadora.id_cuidador, desde, hasta) });
}));

// 201 = nuevo · 200 = ya lo tenía (el celular lo mandó dos veces).
cuidadoraRutas.post('/fichajes', c.exigirConsentimiento, envolver(async (req, res) => {
  res.status(await recibirFichaje(req.cuidadora.id_cuidador, req.body) ? 201 : 200).json({ ok: true });
}));

cuidadoraRutas.get('/pagos', c.exigirConsentimiento, envolver(async (req, res) => {
  res.json({ version: c.VERSION_API, pagos: await c.pagosPropios(req.cuidadora.id_cuidador) });
}));

cuidadoraRutas.use(c.rutaInexistente);

// ---------- app de directoras ----------
export const conectorRutas = Router();
conectorRutas.use(soloSiActivo);

const idCuidador = (v) => {
  const id = String(v || '');
  if (!uuidValido.test(id)) throw new ErrorHttp(400, 'Falta elegir la cuidadora');
  return id.toLowerCase();
};

conectorRutas.get('/cuentas', envolver(async (req, res) => {
  const [cuentas, historial] = await Promise.all([c.listarCuentas(), historialAlertas()]);
  res.json({ cuentas, historial });
}));
conectorRutas.post('/codigos', envolver(async (req, res) => {
  res.status(201).json(await c.crearCodigo(idCuidador(req.body?.id_cuidador)));
}));

conectorRutas.get('/fichajes', envolver(async (req, res) => {
  if (req.query.id_guardia) {
    const idGuardia = String(req.query.id_guardia);
    if (!uuidValido.test(idGuardia)) throw new ErrorHttp(400, 'Guardia inválida');
    return res.json(await listarFichajes({ idGuardia }));
  }
  const desde = fecha(req.query.desde, 'Desde');
  const hasta = fecha(req.query.hasta, 'Hasta', { opcional: true }) || desde;
  if (hasta < desde || (Date.parse(hasta) - Date.parse(desde)) / 86_400_000 > 62) throw new ErrorHttp(400, 'Elegí hasta dos meses');
  return res.json(await listarFichajes({ desde, hasta }));
}));

const accion = (ruta, hacer) => conectorRutas.post(`/cuentas/:id/${ruta}`, envolver(async (req, res) => {
  await hacer(idCuidador(req.params.id));
  res.json({ ok: true });
}));
accion('bloquear', c.bloquearAMano);
accion('desbloquear', c.desbloquear);
accion('liberar', c.liberarCelular);

conectorRutas.post('/alertas/:id/vista', envolver(async (req, res) => {
  if (!/^\d{1,15}$/.test(req.params.id)) throw new ErrorHttp(400, 'Alerta inválida');
  await marcarVista(req.params.id);
  res.json({ ok: true });
}));
