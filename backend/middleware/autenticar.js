// explicación del archivo: protege la API con una CLAVE INTERNA de la app.
// La app es compartida (dos personas con el mismo nivel de control), así que no hay cuentas ni pantalla de ingreso:
// cada celular manda la clave en la cabecera "X-Clave-App" y el servidor la compara con CLAVE_APP del .env.
// Sin la clave, nadie que encuentre la dirección del servidor puede leer ni cambiar los datos.
import crypto from 'node:crypto';
import { ErrorHttp } from '../config/utiles.js';
import { revisarPuertaDirectoras } from '../services/seguridad.js';

export const claveServidor = () => {
  const c = process.env.CLAVE_APP;
  if (!c || c.length < 16) throw new ErrorHttp(500, 'Falta configurar CLAVE_APP (16 caracteres o más) en el servidor');
  return c;
};

// Comparación en tiempo constante (no da pistas sobre cuántos caracteres coinciden).
const iguales = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

export const autenticar = async (req, res, next) => {
  try {
    // La llave de una cuidadora acá es una intrusión, aunque también traiga la clave de la app (ver services/seguridad.js).
    if (await revisarPuertaDirectoras(req)) throw new ErrorHttp(403, 'No tenés permiso para entrar acá');
    const clave = String(req.get('x-clave-app') || '').trim();
    if (!clave || !iguales(clave, claveServidor())) throw new ErrorHttp(401, 'La clave de la app no coincide con la del servidor');
    next();
  } catch (error) {
    next(error);
  }
};
