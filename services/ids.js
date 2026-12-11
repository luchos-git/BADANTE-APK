// explicación del archivo: genera los identificadores (UUID) de cada registro en el propio celular
// Así se puede crear un cuidador sin conexión y no choca con los que crean otras directoras.
let generador = null;

export function nuevoId() {
  if (!generador) {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      generador = () => globalThis.crypto.randomUUID();
    } else {
      // expo-crypto en el celular
      // eslint-disable-next-line global-require
      const Crypto = require('expo-crypto');
      generador = () => Crypto.randomUUID();
    }
  }
  return generador().toLowerCase();
}
