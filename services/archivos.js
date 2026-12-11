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
const TIPOS = { documento: DOCUMENTOS, imagen: IMAGENES, todo: [...DOCUMENTOS, ...IMAGENES] };

const leerComoBase64 = async (asset) => {
  if (Platform.OS === 'web') {
    if (asset.base64) return asset.base64.replace(/^data:[^,]*,/, '');
    const buffer = await (asset.file || (await fetch(asset.uri).then((r) => r.blob()))).arrayBuffer();
    return aBase64(new Uint8Array(buffer));
  }
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  return FS.readAsStringAsync(asset.uri, { encoding: 'base64' });
};

// Abre el selector del celular. Devuelve { nombre, mime, contenido (base64), tamanio } o null si se canceló.
export async function elegirArchivo({ tipos = 'todo' } = {}) {
  // eslint-disable-next-line global-require
  const DocumentPicker = require('expo-document-picker');
  const r = await DocumentPicker.getDocumentAsync({ type: TIPOS[tipos] || TIPOS.todo, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const asset = r.assets[0];
  if (asset.size && asset.size > MAX_MB * 1048576) throw new Error(`El archivo pesa más de ${MAX_MB} MB. Probá guardarlo como PDF más liviano.`);
  const contenido = await leerComoBase64(asset);
  const tamanio = bytesDeBase64(contenido);
  if (tamanio > MAX_MB * 1048576) throw new Error(`El archivo pesa más de ${MAX_MB} MB.`);
  const nombre = asset.name || (tipos === 'imagen' ? 'foto.jpg' : 'documento.pdf');
  const mime = tipoDeArchivo(nombre, asset.mimeType);
  if (tipos === 'imagen' && !IMAGENES.includes(mime)) throw new Error('La foto tiene que ser JPG o PNG.');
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

const nombreSeguro = (nombre) => String(nombre || 'documento').replace(/[\\/:*?"<>|]/g, '_');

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

// Guarda una copia del archivo en la memoria del celular. En Android pide elegir la carpeta (por ejemplo Descargas)
// la primera vez y la recuerda. Devuelve un texto para mostrar. "recordar" guarda/lee la carpeta elegida.
export async function descargarArchivo({ nombre, mime }, contenido, { carpetaGuardada = null, recordarCarpeta = async () => {} } = {}) {
  if (Platform.OS === 'web') { descargarEnNavegador({ nombre, mime }, contenido); return 'Descargado.'; }
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  if (Platform.OS === 'android') {
    const SAF = FS.StorageAccessFramework;
    const escribir = async (carpeta) => {
      const uri = await SAF.createFileAsync(carpeta, nombreSeguro(nombre).replace(/\.[^.]+$/, ''), mime);
      await FS.writeAsStringAsync(uri, contenido, { encoding: 'base64' });
    };
    if (carpetaGuardada) {
      try { await escribir(carpetaGuardada); return `Guardado: ${nombre}`; } catch { /* la carpeta ya no está permitida: se pide de nuevo */ }
    }
    const permiso = await SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot('Download'));
    if (!permiso.granted) return 'No se eligió carpeta: no se guardó.';
    await escribir(permiso.directoryUri);
    await recordarCarpeta(permiso.directoryUri);
    return `Guardado: ${nombre}`;
  }
  // iPhone: no hay carpeta de descargas; se abre el menú para "Guardar en Archivos".
  await compartirArchivo({ nombre, mime }, contenido);
  return '';
}

// Abre el menú del celular para mandar el archivo (WhatsApp, correo) o abrirlo con otra app.
export async function compartirArchivo({ nombre, mime }, contenido) {
  if (Platform.OS === 'web') { descargarEnNavegador({ nombre, mime }, contenido); return; }
  // eslint-disable-next-line global-require
  const FS = require('expo-file-system/legacy');
  // eslint-disable-next-line global-require
  const Sharing = require('expo-sharing');
  const ruta = `${FS.cacheDirectory}${nombreSeguro(nombre)}`;
  await FS.writeAsStringAsync(ruta, contenido, { encoding: 'base64' });
  await Sharing.shareAsync(ruta, { mimeType: mime, dialogTitle: nombre, UTI: mime === 'application/pdf' ? 'com.adobe.pdf' : undefined });
}

// Compatibilidad con la versión anterior: "abrir" = compartir.
export const abrirArchivo = compartirArchivo;

export const tamanioLegible = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
