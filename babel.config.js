// explicación del archivo: configuración de Babel que usa Expo para traducir el JavaScript de la app
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
