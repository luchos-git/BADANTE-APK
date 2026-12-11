// explicación del archivo: crea (o cambia la contraseña de) una cuenta de directora.
//   npm run crear-directora
// Pregunta nombre, correo y contraseña en la terminal (la contraseña no se ve al escribirla),
// así no queda escrita en el historial de comandos ni en ningún archivo del proyecto.
// Para automatizar (por ejemplo en un servidor) se pueden usar las variables
// DIRECTORA_NOMBRE, DIRECTORA_EMAIL y DIRECTORA_CLAVE en lugar de las preguntas.
// Funciona contra XAMPP o contra Clever Cloud, según las variables del .env.
import 'dotenv/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';

process.env.SIN_COMPROBAR_BD = '1';
const { default: pool } = await import('../config/conexion.js');
const { contrasenia, emailValido } = await import('../config/utiles.js');

// Pregunta algo en la terminal. Con "oculto" no se muestra lo que se escribe.
let rl = null;
let ocultar = false;
// Sin terminal (datos que llegan por una "tubería") se leen todas las líneas de una vez.
let lineas = null;
const leerTodo = async () => {
  let texto = '';
  for await (const parte of process.stdin) texto += parte;
  return texto.split(/\r?\n/);
};
const preguntar = async (texto, opciones) => {
  if (!process.stdin.isTTY) {
    lineas = lineas || await leerTodo();
    return (lineas.shift() || '').trim();
  }
  return preguntarEnTerminal(texto, opciones);
};
const preguntarEnTerminal = (texto, { oculto = false } = {}) => new Promise((resolve) => {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    const escribir = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (s) => { if (!ocultar || s.includes('Contraseña') || s.includes('Repetí')) escribir(s); };
  }
  ocultar = oculto;
  rl.question(texto, (respuesta) => {
    if (oculto && process.stdin.isTTY) process.stdout.write('\n');
    ocultar = false;
    resolve(respuesta.trim());
  });
});

try {
  const nombre = process.env.DIRECTORA_NOMBRE || await preguntar('Nombre de la directora: ');
  const email = (process.env.DIRECTORA_EMAIL || await preguntar('Correo: ')).toLowerCase();
  const password = process.env.DIRECTORA_CLAVE || await preguntar('Contraseña (no se ve al escribir): ', { oculto: true });
  if (!process.env.DIRECTORA_CLAVE) {
    const repetida = await preguntar('Repetí la contraseña: ', { oculto: true });
    if (repetida !== password) throw new Error('Las contraseñas no coinciden');
  }
  if (!nombre) throw new Error('Falta el nombre');
  if (!emailValido.test(email)) throw new Error('El correo no es válido');
  contrasenia(password);
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO directoras (nombre, email, password_hash) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), password_hash = VALUES(password_hash), activo = 1`,
    [nombre, email, hash]
  );
  console.log(`✔ Directora lista: ${nombre}`);
} catch (error) {
  console.error('No se pudo crear la cuenta:', error.message);
  process.exitCode = 1;
} finally {
  rl?.close();
  await pool.end();
}
