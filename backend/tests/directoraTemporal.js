// explicación del archivo: crea una cuenta de directora solo para las pruebas, con correo y contraseña al azar,
// y la borra al terminar. Así el repositorio no tiene ninguna cuenta ni contraseña escrita.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export async function crearDirectoraTemporal(pool) {
  const email = `prueba-${crypto.randomUUID().slice(0, 8)}@ejemplo.invalid`;
  const password = `P${crypto.randomBytes(12).toString('hex')}`;
  await pool.query('INSERT INTO directoras (nombre, email, password_hash) VALUES (?, ?, ?)', ['Directora de prueba', email, await bcrypt.hash(password, 4)]);
  return { email, password, borrar: () => pool.query('DELETE FROM directoras WHERE email = ?', [email]) };
}
