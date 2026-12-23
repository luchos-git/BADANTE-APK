// explicación del archivo: crea el pool de conexiones a MySQL (Clever Cloud en Render, XAMPP en la compu)
import mysql from 'mysql2/promise';

// En Render se usan las variables MYSQL_ADDON_* que da Clever Cloud.
// Si no existen, se usan las DB_* (o los valores de XAMPP) para trabajar en la computadora.
const zonaHoraria = process.env.ZONA_HORARIA || '-03:00';

export const configuracionBD = {
  host: process.env.MYSQL_ADDON_HOST || process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_ADDON_PORT || process.env.DB_PORT) || 3306,
  user: process.env.MYSQL_ADDON_USER || process.env.DB_USER || 'root',
  password: process.env.MYSQL_ADDON_PASSWORD ?? process.env.DB_PASSWORD ?? '',
  database: process.env.MYSQL_ADDON_DB || process.env.DB_NAME || 'badante_admin',
  charset: 'utf8mb4'
};

// Conexión cifrada (TLS) cuando la base no está en la compu, por ejemplo Clever Cloud con MySQL 8.
// Así la contraseña viaja protegida y MySQL 8 acepta el ingreso ("caching_sha2_password").
//   DB_SSL=auto (por defecto): TLS si la base es remota · DB_SSL=1: siempre · DB_SSL=0: nunca
//   DB_SSL_VERIFICAR=1: además exige que el certificado del servidor sea válido
// Último recurso si el servidor no acepta TLS: DB_PERMITIR_CLAVE_PUBLICA=1 (menos seguro).
const esLocal = ['localhost', '127.0.0.1', '::1'].includes(String(configuracionBD.host).toLowerCase());
const modoSsl = String(process.env.DB_SSL || 'auto').toLowerCase();
if (modoSsl === '1' || modoSsl === 'true' || (modoSsl === 'auto' && !esLocal)) {
  configuracionBD.ssl = { rejectUnauthorized: process.env.DB_SSL_VERIFICAR === '1' };
}
if (process.env.DB_PERMITIR_CLAVE_PUBLICA === '1') configuracionBD.allowPublicKeyRetrieval = true;

const pool = mysql.createPool({
  ...configuracionBD,
  // Las fechas llegan como texto 'AAAA-MM-DD HH:MM:SS' y los DECIMAL como números.
  dateStrings: true,
  decimalNumbers: true,
  supportBigNumbers: true,
  // Si por error llega un objeto como dato, se guarda como texto y nunca se convierte en parte de la consulta.
  stringifyObjects: true,
  // Clever Cloud gratis permite pocas conexiones a la vez.
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 3,
  maxIdle: 2,
  idleTimeout: 10000,
  queueLimit: 0,
  enableKeepAlive: true
});

// Todas las conexiones usan la hora de Argentina, así NOW() da lo mismo en Render y en XAMPP.
pool.pool.on('connection', (conexion) => {
  conexion.query(`SET time_zone = '${zonaHoraria}'`);
});

// Ejecuta varias consultas como una sola unidad: si algo falla se hace ROLLBACK.
export const transaccion = async (trabajo) => {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await trabajo(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

// Comprobamos la conexión al iniciar el servidor.
if (!process.env.SIN_COMPROBAR_BD) {
  pool.getConnection()
    .then((c) => { console.log('Conexión a la base de datos establecida'); c.release(); })
    .catch(async (error) => {
      const { explicarErrorConexion } = await import('./errorConexion.js');
      console.error('Error al conectar a la base de datos:', explicarErrorConexion(error, configuracionBD));
    });
}

export default pool;
