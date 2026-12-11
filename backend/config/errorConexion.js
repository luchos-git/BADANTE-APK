// explicación del archivo: traduce a castellano los errores más comunes al conectar con MySQL
export const explicarErrorConexion = (error, config) => {
  const donde = `${config.host}:${config.port} (base "${config.database}", usuario "${config.user}")`;
  switch (error.code) {
    case 'ECONNREFUSED':
      return `No hay un MySQL escuchando en ${donde}. ¿Está encendido XAMPP o son correctas las variables MYSQL_ADDON_*?`;
    case 'ENOTFOUND':
      return `No se encontró el servidor ${config.host}. Revisá MYSQL_ADDON_HOST (lo da Clever Cloud).`;
    case 'ER_ACCESS_DENIED_ERROR':
      return `Usuario o contraseña incorrectos para ${donde}.`;
    case 'ER_BAD_DB_ERROR':
      return `La base "${config.database}" no existe. Ejecutá "npm run db:instalar".`;
    case 'ER_CON_COUNT_ERROR':
    case 'ER_USER_LIMIT_REACHED':
      return 'Se superó el máximo de conexiones de Clever Cloud. Bajá DB_CONNECTION_LIMIT o esperá un minuto.';
    default:
      return `${error.code || ''} ${error.message}`.trim();
  }
};
