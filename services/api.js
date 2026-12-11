// explicación del archivo: llamadas de la app al servidor (Render). Siempre con tiempo límite:
// si Render está "dormido" la app sigue funcionando y reintenta más tarde.
// No hay cuentas (la app es compartida): cada pedido lleva la clave interna de la app, que tiene que ser igual a
// CLAVE_APP del servidor. Se carga desde el .env (o desde las variables de EAS), nunca escrita en el código.
const URL_INICIAL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const CLAVE_INICIAL = String(process.env.EXPO_PUBLIC_CLAVE_APP || '').trim();

let base = URL_INICIAL;
let clave = CLAVE_INICIAL;

export const urlInicial = () => URL_INICIAL;
export const configurarServidor = (url) => { base = String(url || URL_INICIAL).trim().replace(/\/$/, ''); };
export const servidorActual = () => base;
export const configurarClave = (c) => { clave = String(c || '').trim(); };
export const hayClave = () => Boolean(clave);

export class ErrorApi extends Error {
  constructor(mensaje, { estado = 0, sinConexion = false } = {}) {
    super(mensaje);
    this.estado = estado;
    this.sinConexion = sinConexion;
  }
}

// Render gratis tarda hasta ~1 minuto en despertar: por eso el tiempo límite por defecto es largo.
export async function api(ruta, { metodo = 'GET', cuerpo, tiempoLimite = 75_000, conClave = true } = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), tiempoLimite);
  let respuesta;
  try {
    respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(conClave && clave ? { 'X-Clave-App': clave } : {})
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: control.signal
    });
  } catch (error) {
    const porTiempo = error?.name === 'AbortError';
    throw new ErrorApi(
      porTiempo ? 'El servidor tardó demasiado en responder (puede estar despertando). Se vuelve a intentar solo.' : 'Sin conexión con el servidor. Los datos quedan guardados en el celular.',
      { sinConexion: true }
    );
  } finally {
    clearTimeout(reloj);
  }
  const texto = await respuesta.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = { error: texto.slice(0, 200) }; }
  if (!respuesta.ok) {
    // 502/503/504: Render todavía está arrancando o la base no responde.
    const sinConexion = [502, 503, 504].includes(respuesta.status);
    throw new ErrorApi(datos?.error || `El servidor respondió con el código ${respuesta.status}`, { estado: respuesta.status, sinConexion });
  }
  return datos;
}

export const despertar = () => api('/salud', { conClave: false, tiempoLimite: 75_000 });
