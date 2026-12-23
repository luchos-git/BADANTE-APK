// explicación del archivo: el "clever" de la app. Mantiene los datos del celular al día con la base de Clever Cloud
// sin que nadie tenga que esperar ni tocar nada.
//
// Cuándo sincroniza:
//   - al abrir la app y al volver a ella
//   - cuando el celular recupera internet
//   - unos segundos después de cada cambio (agrupa varios cambios en un solo viaje)
//   - cada 5 minutos mientras la app está abierta
//   - cuando se toca "Sincronizar ahora"
// Qué hace en cada viaje: manda lo pendiente y baja lo nuevo en el mismo pedido (POST /api/sync).
import * as baseLocalReal from './baseLocal.js';
import * as apiReal from './api.js';

const LOTE = 300;
const AUTOMATICOS = new Set(['red', 'volver', 'periodica']);
const RECIENTE_MS = 30_000; // 30 segundos

// "modulos" permite que las pruebas usen dos celulares simulados; en la app se usan los reales.
export function crearSincronizador({ alCambiarEstado = () => {}, alRecibirDatos = () => {}, alRecibirSeguridad = () => {}, modulos = {} } = {}) {
  const baseLocal = modulos.baseLocal || baseLocalReal;
  const { api, hayClave, ErrorApi } = modulos.api || apiReal;
  let enCurso = null;
  let repetir = false;
  let estado = { fase: 'inactivo', mensaje: '', ultimaSync: null, pendientes: 0, conError: 0, sinConexion: false };

  const publicar = async (cambios) => {
    const cuenta = await baseLocal.contarPendientes();
    estado = { ...estado, ...cambios, pendientes: cuenta.cantidad, conError: cuenta.conError };
    alCambiarEstado(estado);
  };

  async function unViaje() {
    const desde = Number(await baseLocal.leerMeta('version', '0')) || 0;
    const { pendientes, cambios, hayMas } = await baseLocal.lotePendiente(LOTE);
    const respuesta = await api('/sync', { metodo: 'POST', cuerpo: { desde, cambios } });
    await baseLocal.confirmarEnvio(pendientes, respuesta);
    const recibidos = await baseLocal.aplicarCambiosRemotos(respuesta.cambios);
    await baseLocal.escribirMeta('version', respuesta.version);
    // Alertas de la app de cuidadoras: vienen en la misma respuesta. Si no vienen, se deja lo último que se sabía.
    if (respuesta.seguridad) alRecibirSeguridad(respuesta.seguridad);
    // Si había más pendientes que el lote (o archivos esperando su turno), hace falta otro viaje.
    const quedan = Boolean(hayMas);
    return { recibidos, enviados: (respuesta.aplicados || []).length, rechazados: respuesta.rechazados || [], quedan };
  }

  // Baja los CV y fotos que se subieron desde el otro celular, para tenerlos en el celular aunque después no haya internet.
  // Si uno falla (todavía se está subiendo, por ejemplo) se reintenta en la próxima sincronización.
  async function bajarArchivos() {
    let bajados = 0;
    const lista = await baseLocal.archivosSinContenido(20);
    for (const archivo of lista) {
      try {
        const r = await api(`/archivos/${archivo.id}`);
        if (r?.contenido) { await baseLocal.guardarContenido(archivo.id, r.contenido); bajados += 1; }
      } catch (error) {
        if (error instanceof ErrorApi && error.sinConexion) break;
      }
    }
    return bajados;
  }

  async function ejecutar(motivo) {
    if (!hayClave()) {
      await publicar({ fase: 'sin-servidor', mensaje: 'Trabajando solo en este celular: falta configurar el servidor (EXPO_PUBLIC_API_URL y EXPO_PUBLIC_CLAVE_APP).', sinConexion: false });
      return estado;
    }
    await publicar({ fase: 'sincronizando', mensaje: motivo === 'inicio' ? 'Conectando con el servidor…' : 'Sincronizando…' });
    let recibidos = 0;
    let enviados = 0;
    let rechazados = [];
    try {
      for (let vuelta = 0; vuelta < 20; vuelta++) {
        const r = await unViaje();
        recibidos += r.recibidos;
        enviados += r.enviados;
        rechazados = rechazados.concat(r.rechazados.filter((x) => !/más nuevo/i.test(x.motivo || '')));
        if (!r.quedan) break;
      }
      const bajados = await bajarArchivos();
      const ahora = Date.now();
      await baseLocal.escribirMeta('ultima_sync', ahora);
      await publicar({
        fase: rechazados.length ? 'con-errores' : 'al-dia',
        mensaje: rechazados.length ? `${rechazados.length} cambio(s) no se pudieron guardar en el servidor` : 'Todo sincronizado',
        ultimaSync: ahora,
        sinConexion: false
      });
      if (recibidos || bajados) alRecibirDatos({ recibidos, enviados, bajados });
    } catch (error) {
      const sinConexion = error instanceof ErrorApi ? error.sinConexion : true;
      const claveMal = error instanceof ErrorApi && error.estado === 401;
      await publicar({
        fase: claveMal ? 'clave-incorrecta' : sinConexion ? 'sin-conexion' : 'error',
        mensaje: claveMal ? 'El servidor no acepta la clave de la app (CLAVE_APP y EXPO_PUBLIC_CLAVE_APP tienen que ser iguales). Mientras tanto todo queda guardado en el celular.' : error.message,
        sinConexion
      });
    }
    return estado;
  }

  // Avisos automáticos (volvió internet, se volvió a la app, pasaron 5 minutos). Al abrir la app suelen llegar
  // varios juntos; si ya hay una sincronización en curso o recién terminó bien, no hace falta otra.
  let ultimoFin = 0;
  function sincronizar(motivo = 'manual') {
    const automatico = AUTOMATICOS.has(motivo);
    // Con una sincronización en curso no se arranca otra. Si el pedido trae algo nuevo (un cambio o el botón
    // "Sincronizar ahora"), se repite al terminar; si es un aviso automático, alcanza con la que está en curso.
    if (enCurso) { if (!automatico) repetir = true; return enCurso; }
    if (automatico && estado.fase === 'al-dia' && !estado.pendientes && Date.now() - ultimoFin < RECIENTE_MS) return Promise.resolve(estado);
    enCurso = (async () => {
      let resultado;
      try {
        do {
          repetir = false;
          resultado = await ejecutar(motivo);
        } while (repetir && resultado.fase === 'al-dia');
      } finally {
        ultimoFin = Date.now();
        enCurso = null;
      }
      return resultado;
    })();
    return enCurso;
  }

  // Espera unos segundos después de un cambio para juntar varios en un solo viaje.
  let temporizador = null;
  function programar(ms = 3000) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => sincronizar('cambio'), ms);
  }

  async function iniciar() {
    const ultima = Number(await baseLocal.leerMeta('ultima_sync', '0')) || null;
    await publicar({ ultimaSync: ultima });
  }

  return { sincronizar, programar, iniciar, estado: () => estado, detener: () => clearTimeout(temporizador) };
}
