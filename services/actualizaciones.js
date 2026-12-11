// explicación del archivo: actualizaciones "por internet" (EAS Update).
// Cuando se arregla algo en el código de la app y se publica con `eas update`, las APK ya instaladas
// lo bajan solas: no hace falta mandar una APK nueva. Al abrir la app se busca la actualización;
// si hay, se baja por detrás y aparece un aviso para aplicarla (o se aplica sola la próxima vez que se abra).
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

let estado = { fase: 'sin-revisar', mensaje: '' }; // sin-revisar | buscando | al-dia | lista | error | no-disponible
const oyentes = new Set();
const publicar = (cambios) => {
  estado = { ...estado, ...cambios };
  oyentes.forEach((f) => f(estado));
};

const modulo = () => {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line global-require
    const Updates = require('expo-updates');
    return Updates.isEnabled ? Updates : null; // en Expo Go y en desarrollo no hay actualizaciones
  } catch {
    return null;
  }
};

// Datos para mostrar en Configuración.
export function infoVersion() {
  const Updates = modulo();
  if (!Updates) return { activa: false, texto: 'Actualizaciones por internet: no disponibles en esta versión (Expo Go o web).' };
  const fecha = Updates.createdAt ? new Date(Updates.createdAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  return {
    activa: true,
    texto: Updates.isEmbeddedLaunch
      ? `Versión ${Updates.runtimeVersion} (la que vino con la APK) · canal ${Updates.channel || '-'}`
      : `Versión ${Updates.runtimeVersion} · actualización del ${fecha} · canal ${Updates.channel || '-'}`
  };
}

export async function buscarActualizacion() {
  const Updates = modulo();
  if (!Updates) { publicar({ fase: 'no-disponible', mensaje: '' }); return estado; }
  if (estado.fase === 'buscando' || estado.fase === 'lista') return estado;
  publicar({ fase: 'buscando', mensaje: 'Buscando actualizaciones…' });
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) { publicar({ fase: 'al-dia', mensaje: 'La app está actualizada.' }); return estado; }
    await Updates.fetchUpdateAsync();
    publicar({ fase: 'lista', mensaje: 'Hay una versión nueva de la app. Tocá para aplicarla.' });
  } catch {
    // Sin internet o servidor de actualizaciones caído: la app sigue igual.
    publicar({ fase: 'error', mensaje: 'No se pudo buscar actualizaciones (sin conexión). Se reintenta al abrir la app.' });
  }
  return estado;
}

export async function aplicarActualizacion() {
  const Updates = modulo();
  if (Updates && estado.fase === 'lista') await Updates.reloadAsync();
}

export function useActualizacion() {
  const [actual, setActual] = useState(estado);
  useEffect(() => {
    oyentes.add(setActual);
    return () => oyentes.delete(setActual);
  }, []);
  return actual;
}
