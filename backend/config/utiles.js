// explicación del archivo: validaciones y manejo de errores que usan todas las rutas
// Las validaciones se hacen SIEMPRE acá, en el servidor (las de la app son solo comodidad).

export class ErrorHttp extends Error {
  constructor(estado, mensaje, detalle) {
    super(mensaje);
    this.estado = estado;
    this.detalle = detalle;
  }
}

export const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const texto = (valor, nombre, { min = 1, max = 255, opcional = false } = {}) => {
  if (valor === undefined || valor === null || (typeof valor === 'string' && !valor.trim())) {
    if (opcional) return null;
    throw new ErrorHttp(400, `${nombre} es obligatorio`);
  }
  const limpio = String(valor).trim();
  if (limpio.length < min || limpio.length > max) {
    throw new ErrorHttp(400, `${nombre} tiene que tener entre ${min} y ${max} caracteres`);
  }
  return limpio;
};

export const numero = (valor, nombre, { min, max, entero = false, opcional = false } = {}) => {
  if (valor === undefined || valor === null || valor === '') {
    if (opcional) return null;
    throw new ErrorHttp(400, `${nombre} es obligatorio`);
  }
  const n = Number(String(valor).replace(',', '.'));
  if (!Number.isFinite(n) || (entero && !Number.isInteger(n))) {
    throw new ErrorHttp(400, `${nombre} tiene que ser un número${entero ? ' entero' : ''}`);
  }
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
    throw new ErrorHttp(400, `${nombre} tiene que estar entre ${min} y ${max}`);
  }
  return n;
};

// Acepta 'AAAA-MM-DD HH:MM', 'AAAA-MM-DDTHH:MM' o con segundos, y devuelve el formato de MySQL.
export const fechaHora = (valor, nombre, { opcional = false } = {}) => {
  if (valor === undefined || valor === null || valor === '') {
    if (opcional) return null;
    throw new ErrorHttp(400, `${nombre} es obligatoria`);
  }
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/.exec(String(valor).trim());
  const normal = m && `${m[1]} ${m[2]}:${m[3] || '00'}`;
  if (!normal || Number.isNaN(Date.parse(normal.replace(' ', 'T')))) {
    throw new ErrorHttp(400, `${nombre} no tiene una fecha válida`);
  }
  return normal;
};

export const fecha = (valor, nombre, { opcional = false } = {}) => {
  if (valor === undefined || valor === null || valor === '') {
    if (opcional) return null;
    throw new ErrorHttp(400, `${nombre} es obligatoria`);
  }
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(valor).trim());
  if (!m || Number.isNaN(Date.parse(m[1]))) throw new ErrorHttp(400, `${nombre} no tiene una fecha válida`);
  return m[1];
};

export const enlace = (valor, nombre) => {
  const limpio = texto(valor, nombre, { max: 500, opcional: true });
  if (limpio && !/^https?:\/\//i.test(limpio)) throw new ErrorHttp(400, `${nombre} tiene que empezar con http:// o https://`);
  return limpio;
};

export const contrasenia = (valor) => {
  if (typeof valor !== 'string' || valor.length < 8 || valor.length > 72 || !/[A-Za-z]/.test(valor) || !/\d/.test(valor)) {
    throw new ErrorHttp(400, 'La contraseña tiene que tener entre 8 y 72 caracteres, con al menos una letra y un número');
  }
  return valor;
};

// Manejo central de errores: devuelve siempre JSON con un mensaje entendible.
export const manejarErrores = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ErrorHttp) {
    return res.status(error.estado).json({ error: error.message, ...(error.detalle ? { detalle: error.detalle } : {}) });
  }
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'El JSON enviado no es válido' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Los datos enviados son demasiado grandes' });
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un registro con esos datos' });
  if (error.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'Se hizo referencia a un dato que no existe' });
  if (error.code === 'ER_CHECK_CONSTRAINT_VIOLATED') return res.status(400).json({ error: 'Algún dato está fuera del rango permitido' });
  if (error.sqlState === '45000') return res.status(409).json({ error: error.sqlMessage });
  if (['ECONNREFUSED', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR'].includes(error.code)) {
    return res.status(503).json({ error: 'La base de datos no responde. Los datos quedan guardados en el celular y se envían después.' });
  }
  console.error(error);
  res.status(500).json({ error: 'Error interno del servidor' });
};

// Permite usar funciones async en las rutas sin repetir try/catch (Express 5 ya lo hace, se deja por claridad).
export const envolver = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
