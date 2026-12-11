// explicación del archivo: busca la foto de la persona dentro del CV (PDF o Word) para usarla como foto de perfil.
// Todo se hace en el celular, sin internet ni servicios externos.
//   - Word (.docx) y LibreOffice (.odt): son un zip; las imágenes están en word/media/ o Pictures/.
//   - PDF: las fotos son objetos "/Subtype /Image". Las JPEG se copian tal cual; las comprimidas con Flate se pasan a PNG.
//   - Word viejo (.doc) u otros: se buscan imágenes JPEG o PNG metidas dentro del archivo.
// De todas las imágenes se elige la más grande que tenga forma de foto (no un logo finito ni una línea).
import { unzipSync, unzlibSync, zlibSync } from 'fflate';

const MINIMO = 80; // píxeles: más chico que esto es un ícono
const PROPORCION_MAXIMA = 2.2; // más alargado que esto es un banner o una línea

// ---------- utilidades de bytes ----------
const empiezaCon = (b, firma, desde = 0) => firma.every((x, i) => b[desde + i] === x);
const aTexto = (b, desde = 0, hasta = b.length) => {
  let s = '';
  for (let i = desde; i < hasta; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(i + 8192, hasta)));
  return s;
};

// Ancho y alto de una JPEG o PNG (sin decodificarla).
export function medidasImagen(b) {
  if (empiezaCon(b, [0x89, 0x50, 0x4e, 0x47])) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { mime: 'image/png', ancho: v.getUint32(16), alto: v.getUint32(20) };
  }
  if (empiezaCon(b, [0xff, 0xd8])) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marca = b[i + 1];
      if (marca === 0xd8 || marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7) || marca === 0xff) { i += marca === 0xff ? 1 : 2; continue; }
      const largo = (b[i + 2] << 8) | b[i + 3];
      // SOF0..SOF15 (menos DHT, JPG y DAC) tienen las medidas
      if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
        return { mime: 'image/jpeg', alto: (b[i + 5] << 8) | b[i + 6], ancho: (b[i + 7] << 8) | b[i + 8] };
      }
      i += 2 + largo;
    }
  }
  return null;
}

const pareceFoto = (m) => m && m.ancho >= MINIMO && m.alto >= MINIMO
  && Math.max(m.ancho, m.alto) / Math.min(m.ancho, m.alto) <= PROPORCION_MAXIMA;

const mejor = (candidatas) => {
  const buenas = candidatas.filter((c) => c && pareceFoto(c));
  buenas.sort((a, b) => b.ancho * b.alto - a.ancho * a.alto);
  return buenas[0] ? { mime: buenas[0].mime, bytes: buenas[0].bytes, ancho: buenas[0].ancho, alto: buenas[0].alto } : null;
};

// ---------- PNG ----------
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bloque = (tipo, datos) => {
  const salida = new Uint8Array(12 + datos.length);
  const v = new DataView(salida.buffer);
  v.setUint32(0, datos.length);
  for (let i = 0; i < 4; i++) salida[4 + i] = tipo.charCodeAt(i);
  salida.set(datos, 8);
  v.setUint32(8 + datos.length, crc32(salida.subarray(4, 8 + datos.length)));
  return salida;
};
// Arma un PNG con filas ya "filtradas" (cada fila empieza con su byte de filtro).
function armarPng(ancho, alto, colores, filasFiltradas) {
  const cabecera = new Uint8Array(13);
  const v = new DataView(cabecera.buffer);
  v.setUint32(0, ancho);
  v.setUint32(4, alto);
  cabecera[8] = 8; // bits por canal
  cabecera[9] = colores === 3 ? 2 : 0; // 2 = RGB, 0 = gris
  const partes = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloque('IHDR', cabecera),
    bloque('IDAT', zlibSync(filasFiltradas)), bloque('IEND', new Uint8Array(0))];
  const total = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) { total.set(p, o); o += p.length; }
  return total;
}

// ---------- PDF ----------
function deAscii85(b) {
  const salida = [];
  let grupo = [];
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (c === 0x7e) break; // "~>" fin
    if (c === 0x7a && grupo.length === 0) { salida.push(0, 0, 0, 0); continue; } // "z"
    if (c < 0x21 || c > 0x75) continue;
    grupo.push(c - 33);
    if (grupo.length === 5) {
      let v = 0;
      for (const d of grupo) v = v * 85 + d;
      salida.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
      grupo = [];
    }
  }
  if (grupo.length) {
    const n = grupo.length;
    while (grupo.length < 5) grupo.push(84);
    let v = 0;
    for (const d of grupo) v = v * 85 + d;
    salida.push(...[(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].slice(0, n - 1));
  }
  return new Uint8Array(salida);
}
function deHex(b) {
  const t = aTexto(b).replace(/>.*$/s, '').replace(/[^0-9a-fA-F]/g, '');
  const salida = new Uint8Array(Math.ceil(t.length / 2));
  for (let i = 0; i < salida.length; i++) salida[i] = parseInt((t.substr(i * 2, 2) + '0').slice(0, 2), 16);
  return salida;
}

function imagenesDePdf(b) {
  const texto = aTexto(b);
  const encontradas = [];
  const patron = /\/Subtype\s*\/Image/g;
  let m;
  while ((m = patron.exec(texto)) && encontradas.length < 60) {
    try {
      const inicioObj = texto.lastIndexOf(' obj', m.index);
      const posStream = texto.indexOf('stream', m.index);
      if (inicioObj < 0 || posStream < 0) continue;
      const dic = texto.slice(inicioObj, posStream);
      if (/\/ImageMask\s*true/.test(dic) || /\/Indexed/.test(dic)) continue;
      const num = (nombre) => { const r = new RegExp(`/${nombre}\\s+(\\d+)(?!\\s+\\d+\\s+R)`).exec(dic); return r ? Number(r[1]) : null; };
      const ancho = num('Width');
      const alto = num('Height');
      if (!pareceFoto({ ancho, alto })) continue;
      let inicio = posStream + 6;
      if (texto[inicio] === '\r') inicio++;
      if (texto[inicio] === '\n') inicio++;
      const largo = num('Length');
      const fin = largo && texto.slice(inicio + largo, inicio + largo + 12).includes('endstream') ? inicio + largo : texto.indexOf('endstream', inicio);
      let datos = b.subarray(inicio, fin);
      const filtros = ((/\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dic) || [])[1] || '').match(/\/\w+/g) || [];
      // Se deshacen las codificaciones "de texto" y la compresión Flate, en el orden en que están.
      let i = 0;
      for (; i < filtros.length; i++) {
        if (filtros[i] === '/ASCII85Decode' || filtros[i] === '/A85') datos = deAscii85(datos);
        else if (filtros[i] === '/ASCIIHexDecode' || filtros[i] === '/AHx') datos = deHex(datos);
        else if (filtros[i] === '/FlateDecode' || filtros[i] === '/Fl') datos = unzlibSync(datos);
        else break;
      }
      const resto = filtros.slice(i);
      if (resto.length === 1 && resto[0] === '/DCTDecode') {
        const medidas = medidasImagen(datos);
        if (medidas) encontradas.push({ ...medidas, bytes: datos.slice() });
      } else if (resto.length === 0 && filtros.length && (num('BitsPerComponent') || 8) === 8) {
        const crudo = datos;
        const predictor = filtros.includes('/FlateDecode') && (num('Predictor') || 1) >= 10;
        const porFila = crudo.length / alto - (predictor ? 1 : 0);
        const colores = porFila / ancho;
        if (colores !== 1 && colores !== 3) continue;
        let filas = crudo;
        if (!predictor) {
          filas = new Uint8Array(alto * (porFila + 1));
          for (let y = 0; y < alto; y++) filas.set(crudo.subarray(y * porFila, (y + 1) * porFila), y * (porFila + 1) + 1);
        }
        encontradas.push({ mime: 'image/png', ancho, alto, bytes: armarPng(ancho, alto, colores, filas) });
      }
    } catch {
      // una imagen rara no frena la búsqueda de las demás
    }
  }
  return encontradas;
}

// ---------- Word / LibreOffice (zip) ----------
function imagenesDeZip(b) {
  const archivos = unzipSync(b, { filter: (f) => /^(word\/media|Pictures|ppt\/media)\/.+\.(jpe?g|png)$/i.test(f.name) });
  return Object.values(archivos).map((bytes) => {
    const medidas = medidasImagen(bytes);
    return medidas ? { ...medidas, bytes } : null;
  });
}

// ---------- cualquier otro archivo: busca JPEG y PNG metidas adentro ----------
function imagenesSueltas(b) {
  const encontradas = [];
  for (let i = 0; i < b.length - 8 && encontradas.length < 30; i++) {
    if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) {
      const medidas = medidasImagen(b.subarray(i, Math.min(b.length, i + 65536)));
      if (!pareceFoto(medidas)) continue;
      let fin = i + 2;
      while (fin < b.length - 1 && !(b[fin] === 0xff && b[fin + 1] === 0xd9)) fin++;
      encontradas.push({ ...medidas, bytes: b.slice(i, fin + 2) });
      i = fin;
    } else if (empiezaCon(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], i)) {
      let j = i + 8;
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
      while (j + 12 <= b.length) {
        const largo = v.getUint32(j);
        const tipo = aTexto(b, j + 4, j + 8);
        j += 12 + largo;
        if (tipo === 'IEND') break;
      }
      const bytes = b.slice(i, Math.min(j, b.length));
      const medidas = medidasImagen(bytes);
      if (pareceFoto(medidas)) encontradas.push({ ...medidas, bytes });
      i = j - 1;
    }
  }
  return encontradas;
}

// Devuelve { mime, bytes, ancho, alto } con la foto, o null si el CV no tiene una.
export function extraerFoto(bytes) {
  try {
    if (empiezaCon(bytes, [0x25, 0x50, 0x44, 0x46])) return mejor(imagenesDePdf(bytes)) || mejor(imagenesSueltas(bytes));
    if (empiezaCon(bytes, [0x50, 0x4b, 0x03, 0x04])) return mejor(imagenesDeZip(bytes));
    return mejor(imagenesSueltas(bytes));
  } catch {
    return null;
  }
}

// Tipo de archivo según el nombre (el selector del celular no siempre lo dice).
export function tipoDeArchivo(nombre = '', mime = '') {
  const ext = String(nombre).toLowerCase().split('.').pop();
  const porExt = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    odt: 'application/vnd.oasis.opendocument.text',
    rtf: 'application/rtf',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png'
  }[ext];
  return porExt || mime || 'application/octet-stream';
}
