// explicación del archivo: ingreso de las directoras (devuelve el token que la app guarda en el celular)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/conexion.js';
import { ErrorHttp, emailValido, texto } from '../config/utiles.js';
import { autenticar, firmarToken } from '../middleware/autenticar.js';
import { limitar } from '../middleware/limitar.js';

const router = Router();
export const limitarIngreso = limitar({ ventanaMs: 5 * 60_000, maximo: 10, mensaje: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.' });

// POST /api/auth/login  { email, password }  ->  { token, directora }
router.post('/login', limitarIngreso, async (req, res) => {
  const email = texto(req.body?.email, 'El correo', { max: 150 }).toLowerCase();
  const password = texto(req.body?.password, 'La contraseña', { max: 72 });
  if (!emailValido.test(email)) throw new ErrorHttp(400, 'El correo no es válido');
  const [[directora]] = await pool.query('SELECT * FROM directoras WHERE email = ?', [email]);
  // Mismo mensaje si no existe el correo o si la contraseña está mal: no damos pistas.
  if (!directora || !(await bcrypt.compare(password, directora.password_hash))) {
    throw new ErrorHttp(401, 'El correo o la contraseña no son correctos');
  }
  if (!directora.activo) throw new ErrorHttp(403, 'Tu cuenta está desactivada');
  res.json({ token: firmarToken(directora), directora: { id: directora.id_directora, nombre: directora.nombre, email: directora.email } });
});

// GET /api/auth/yo -> datos de la directora del token (la app lo usa para saber si el token sigue sirviendo)
router.get('/yo', autenticar, (req, res) => {
  res.json({ id: req.directora.id_directora, nombre: req.directora.nombre, email: req.directora.email });
});

export default router;
