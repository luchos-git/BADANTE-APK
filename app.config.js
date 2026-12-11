// explicación del archivo: configuración de Expo que se arma con las variables de entorno.
// Así el repositorio no tiene ninguna dirección ni identificador propio escrito a mano:
//   - EAS_PROJECT_ID:      id del proyecto en expo.dev (lo da `eas init`). Activa las actualizaciones por internet.
//   - APP_PACKAGE:         nombre del paquete Android (por defecto com.badante.admin).
//   - EXPO_PUBLIC_API_URL: dirección del backend (se lee en services/api.js).
// La base es app.json; acá solo se agrega lo que depende del entorno.
// Carga el .env de esta carpeta también cuando la configuración la lee EAS CLI (eas build / eas update).
// Las variables que ya existen (por ejemplo las de EAS en la nube) no se pisan.
try {
  // eslint-disable-next-line global-require
  require('@expo/env').loadProjectEnv(__dirname, { silent: true });
} catch {
  // sin @expo/env se usan solo las variables del sistema
}

module.exports = ({ config }) => {
  const proyecto = process.env.EAS_PROJECT_ID || '';
  const paquete = process.env.APP_PACKAGE || config.android?.package || 'com.badante.admin';
  return {
    ...config,
    // Las actualizaciones por internet solo llegan a las APK con la misma "versión de runtime".
    // Con "appVersion" es la versión de app.json: mientras no la cambies, cada `eas update` llega a las APK ya instaladas.
    runtimeVersion: { policy: 'appVersion' },
    updates: proyecto
      ? { url: `https://u.expo.dev/${proyecto}`, enabled: true, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 }
      : { enabled: false },
    android: { ...config.android, package: paquete },
    ios: { ...config.ios, bundleIdentifier: paquete },
    extra: { ...(config.extra || {}), ...(proyecto ? { eas: { projectId: proyecto } } : {}) },
    ...(process.env.EXPO_OWNER ? { owner: process.env.EXPO_OWNER } : {})
  };
};
