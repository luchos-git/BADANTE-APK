// explicación del archivo: pasa bytes a texto base64 y al revés, sin depender de atob/btoa
// (el archivo se guarda en el celular y viaja al servidor como texto, y vuelve exactamente igual).
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALOR = new Uint8Array(128).fill(255);
for (let i = 0; i < LETRAS.length; i++) VALOR[LETRAS.charCodeAt(i)] = i;
VALOR['-'.charCodeAt(0)] = 62; // por si viene en formato "url"
VALOR['_'.charCodeAt(0)] = 63;

export function aBase64(bytes) {
  const partes = [];
  let trozo = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    trozo += LETRAS[a >> 2] + LETRAS[((a & 3) << 4) | (b >> 4)]
      + (i + 1 < bytes.length ? LETRAS[((b & 15) << 2) | (c >> 6)] : '=')
      + (i + 2 < bytes.length ? LETRAS[c & 63] : '=');
    if (trozo.length > 16384) { partes.push(trozo); trozo = ''; }
  }
  partes.push(trozo);
  return partes.join('');
}

export function deBase64(texto) {
  const limpio = String(texto || '').replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/\-_]/g, '');
  const largo = Math.floor((limpio.length * 3) / 4);
  const bytes = new Uint8Array(largo);
  let j = 0;
  for (let i = 0; i < limpio.length; i += 4) {
    const a = VALOR[limpio.charCodeAt(i)];
    const b = VALOR[limpio.charCodeAt(i + 1)];
    const c = i + 2 < limpio.length ? VALOR[limpio.charCodeAt(i + 2)] : 255;
    const d = i + 3 < limpio.length ? VALOR[limpio.charCodeAt(i + 3)] : 255;
    bytes[j++] = (a << 2) | (b >> 4);
    if (c !== 255 && j < largo) bytes[j++] = ((b & 15) << 4) | (c >> 2);
    if (d !== 255 && j < largo) bytes[j++] = ((c & 3) << 6) | d;
  }
  return bytes.subarray(0, j);
}

// Tamaño real (en bytes) de un texto base64, sin decodificarlo.
export const bytesDeBase64 = (texto) => {
  const limpio = String(texto || '').replace(/\s/g, '');
  const relleno = limpio.endsWith('==') ? 2 : limpio.endsWith('=') ? 1 : 0;
  return Math.floor((limpio.length * 3) / 4) - relleno;
};
