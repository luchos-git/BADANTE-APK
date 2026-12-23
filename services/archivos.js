// explicación del archivo: elegir documentos desde el celular (CV, antecedentes, recomendaciones, fotos)
// y descargarlos o compartirlos después. Los archivos se guardan tal cual (sus bytes, en base64) dentro de la base
// del celular y de Clever Cloud: no hace falta Drive ni ningún servicio aparte, y al descargarlos son idénticos.
import { Platform } from 'react-native';
import { aBase64, deBase64, bytesDeBase64 } from './base64.js';
import { extraerFoto, tipoDeArchivo } from './fotoCv.js';

export const MAX_MB = 8;
const DOCUMENTOS = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text',
  'application/rtf'
];
const IMAGENES = ['image/jpeg', 'image/png'];
const COMPROBANTES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const TIPOS = { comprobante: COMPROBANTES, documento: DOCUMENTOS, imagen: IMAGENES, todo: [...DOCUMENTOS, ...IMAGENES] };

const leerComoBase64 = async (asset) => {
  if (Platform.OS === 'web') {
    if (asset.base64) return asset.base64.replace(/^data:[^,]*,/, '');
    const buffer = await (asset.file || (await fetch(asset.uri).then((r) => r.blob()))).arrayBuffer();
    return aBase64(new Uint8Array(buffer));
  }
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  try {
    return await FS.readAsStringAsync(asset.uri, { encoding: 'base64' });
  } catch (error) {
    // Plan B: la API nueva de archivos (lee la copia que hizo el selector).
    try {
      // eslint-disable-next-line global-require
      const { File } = require('expo-file-system');
      return await new File(asset.uri).base64();
    } catch {
      throw new Error(`No se pudo leer el archivo elegido (${error.message}). Probá elegirlo de nuevo.`);
    }
  }
};

// Abre el selector del celular. Devuelve { nombre, mime, contenido (base64), tamanio } o null si se canceló.
export async function elegirArchivo({ tipos = 'todo' } = {}) {
  // eslint-disable-next-line global-require
  const DocumentPicker = require('expo-document-picker');
  // En Android se lee directo del archivo original (content://): la copia en la caché del selector no siempre
  // se puede leer (pasa en Expo Go). En iPhone y en la web sí hace falta la copia.
  const r = await DocumentPicker.getDocumentAsync({ type: TIPOS[tipos] || TIPOS.todo, copyToCacheDirectory: Platform.OS !== 'android' });
  if (r.canceled || !r.assets?.length) return null;
  const asset = r.assets[0];
  if (asset.size && asset.size > MAX_MB * 1048576) throw new Error(`El archivo pesa más de ${MAX_MB} MB. Probá guardarlo como PDF más liviano.`);
  const contenido = await leerComoBase64(asset);
  const tamanio = bytesDeBase64(contenido);
  if (tamanio > MAX_MB * 1048576) throw new Error(`El archivo pesa más de ${MAX_MB} MB.`);
  const nombre = asset.name || (tipos === 'imagen' ? 'foto.jpg' : 'documento.pdf');
  const mime = tipoDeArchivo(nombre, asset.mimeType);
  if (tipos === 'imagen' && !IMAGENES.includes(mime)) throw new Error('La foto tiene que ser JPG o PNG.');
  if (tipos === 'comprobante' && !COMPROBANTES.includes(mime)) throw new Error('El comprobante tiene que ser una foto (JPG o PNG) o un PDF.');
  return { nombre, mime, contenido, tamanio };
}

// CV: además del archivo, busca la foto de la persona adentro. Devuelve { cv, foto } o null.
export async function elegirCv({ soloImagen = false } = {}) {
  const archivo = await elegirArchivo({ tipos: soloImagen ? 'imagen' : 'documento' });
  if (!archivo) return null;
  if (soloImagen) return { cv: null, foto: archivo };
  const encontrada = extraerFoto(deBase64(archivo.contenido));
  const foto = encontrada
    ? { nombre: `foto-${archivo.nombre.replace(/\.[^.]+$/, '')}.${encontrada.mime === 'image/png' ? 'png' : 'jpg'}`, mime: encontrada.mime, contenido: aBase64(encontrada.bytes), tamanio: encontrada.bytes.length }
    : null;
  return { cv: archivo, foto };
}

const descargarEnNavegador = ({ nombre, mime }, contenido) => {
  const url = URL.createObjectURL(new Blob([deBase64(contenido)], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

// Nombre de archivo sin caracteres que Android o los programas de destino no aceptan bien (espacios y comas incluidos).
export const nombreArchivo = (nombre) => {
  const limpio = String(nombre || 'documento').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^_|_(?=\.)/g, '');
  return limpio || 'documento';
};

// Escribe un archivo temporal (base64 o texto) en la caché propia de la app y devuelve su dirección.
// Crea la carpeta si no existe (en Expo Go a veces no existe todavía y daba "ENOENT").
export async function archivoTemporal(nombre, contenido, { base64 = true } = {}) {
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  const carpeta = `${FS.cacheDirectory}badante/`;
  const ruta = `${carpeta}${nombreArchivo(nombre)}`;
  try {
    await FS.makeDirectoryAsync(carpeta, { intermediates: true }).catch(() => {});
    await FS.writeAsStringAsync(ruta, contenido, { encoding: base64 ? 'base64' : 'utf8' });
    return ruta;
  } catch (error) {
    // Plan B: la API nueva de archivos.
    try {
      // eslint-disable-next-line global-require
      const { Directory, File, Paths } = require('expo-file-system');
      const dir = new Directory(Paths.cache, 'badante');
      dir.create({ intermediates: true, idempotent: true });
      const archivo = new File(dir, nombreArchivo(nombre));
      archivo.create({ overwrite: true });
      await archivo.write(contenido, { encoding: base64 ? 'base64' : 'utf8' });
      return archivo.uri;
    } catch {
      throw new Error(`No se pudo preparar el archivo (${error.message}).`);
    }
  }
}

// Guarda una copia del archivo en la memoria del celular. Devuelve un texto para mostrar.
// Android: la primera vez pide elegir una carpeta y la recuerda. Android no deja usar "Download" directo
// ("No se puede usar esta carpeta"): se abre en Documentos y conviene crear una carpeta "Badante".
// Si no se elige carpeta, se abre el menú para compartir/guardar, así nunca queda sin poder bajarlo.
export async function descargarArchivo({ nombre, mime }, contenido, { carpetaGuardada = null, recordarCarpeta = async () => {} } = {}) {
  if (Platform.OS === 'web') { descargarEnNavegador({ nombre, mime }, contenido); return 'Descargado.'; }
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  if (Platform.OS === 'android') {
    const SAF = FS.StorageAccessFramework;
    const escribir = async (carpeta) => {
      const uri = await SAF.createFileAsync(carpeta, nombreArchivo(nombre).replace(/\.[^.]+$/, ''), mime);
      await FS.writeAsStringAsync(uri, contenido, { encoding: 'base64' });
    };
    if (carpetaGuardada) {
      try { await escribir(carpetaGuardada); return `Guardado en tu carpeta: ${nombre}`; } catch { /* la carpeta ya no está permitida: se pide de nuevo */ }
    }
    let permiso = { granted: false };
    try { permiso = await SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot('Documents')); } catch { /* se usa el menú de compartir */ }
    if (permiso.granted) {
      try {
        await escribir(permiso.directoryUri);
        await recordarCarpeta(permiso.directoryUri);
        return `Guardado: ${nombre}. Las próximas descargas van a la misma carpeta.`;
      } catch { /* esa carpeta no deja escribir: se usa el menú de compartir */ }
    }
    await compartirArchivo({ nombre, mime }, contenido);
    return 'Elegí en el menú dónde guardarlo (por ejemplo Drive o "Guardar en el dispositivo").';
  }
  // iPhone: no hay carpeta de descargas; se abre el menú para "Guardar en Archivos".
  await compartirArchivo({ nombre, mime }, contenido);
  return '';
}

// Abre el menú del celular para mandar el archivo (WhatsApp, correo) o abrirlo con otra app.
export async function compartirArchivo({ nombre, mime }, contenido) {
  if (Platform.OS === 'web') { descargarEnNavegador({ nombre, mime }, contenido); return; }
  // eslint-disable-next-line global-require
  const Sharing = require('expo-sharing');
  const ruta = await archivoTemporal(nombre, contenido);
  await Sharing.shareAsync(ruta, { mimeType: mime, dialogTitle: nombre, UTI: mime === 'application/pdf' ? 'com.adobe.pdf' : undefined });
}

// Compatibilidad con la versión anterior: "abrir" = compartir.
export const abrirArchivo = compartirArchivo;

export const tamanioLegible = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
