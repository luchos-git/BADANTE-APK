// explicación del archivo: limitador de pedidos en memoria (frena a quien prueba muchas contraseñas)
export const limitar = ({ ventanaMs = 60_000, maximo = 60, mensaje = 'Demasiados pedidos. Esperá un minuto.' } = {}) => {
  const visitas = new Map();
  const limitador = (req, res, next) => {
    const ahora = Date.now();
    const clave = req.ip;
    const registro = visitas.get(clave);
    if (!registro || ahora - registro.inicio > ventanaMs) {
      visitas.set(clave, { inicio: ahora, cuenta: 1 });
      return next();
    }
    registro.cuenta += 1;
    if (registro.cuenta > maximo) return res.status(429).json({ error: mensaje });
    next();
  };
  limitador.reiniciar = () => visitas.clear();
  return limitador;
};
