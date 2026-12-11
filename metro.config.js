// explicación del archivo: configuración de Metro (el empaquetador de Expo).
// Se agrega "wasm" para que expo-sqlite funcione también en la versión web (npx expo start --web).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
// SQLite en el navegador necesita estas cabeceras (SharedArrayBuffer).
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};
module.exports = config;
