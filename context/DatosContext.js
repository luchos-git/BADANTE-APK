// explicación del archivo: conecta las pantallas con la base del celular, la sesión, la sincronización y los avisos
// Las pantallas nunca esperan al servidor: leen y guardan acá, y la sincronización trabaja por detrás.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Network from 'expo-network';
import * as baseLocal from '../services/baseLocal.js';
import * as api from '../services/api.js';
import { crearSincronizador } from '../services/sincronizacion.js';
import { buscarActualizacion } from '../services/actualizaciones.js';
import { avisarPendientesAhora, pedirPermiso, programarAvisosDePago } from '../services/avisos.js';
import { DIA_CORTE_INICIAL, VALOR_HORA_INICIAL, horasDeGuardia, hoy, leerNumero, pagosPendientes } from '../services/calculos.js';

const DatosContext = createContext(null);
const CINCO_MINUTOS = 5 * 60_000;

export function DatosProvider({ children }) {
  const [listo, setListo] = useState(false);
  const [errorInicio, setErrorInicio] = useState('');
  const [todo, setTodo] = useState({ configuracion: [], cuidadores: [], pacientes: [], familiares: [], pagos: [], guardias: [], notas_informe: [], archivos: [] });
  const [fotos, setFotos] = useState({}); // id del cuidador -> foto lista para mostrar (data:image/...)
  const [config, setConfig] = useState({});
  const [sync, setSync] = useState({ fase: 'inactivo', pendientes: 0 });
  const [ahora, setAhora] = useState(new Date());
  const motor = useRef(null);

  const recargar = useCallback(async () => {
    const [datos, conf] = await Promise.all([baseLocal.leerTodo({ conEliminados: true }), baseLocal.leerConfiguracion()]);
    // Fotos de perfil: se leen acá una sola vez (son livianas) para que las listas no esperen.
    const mapa = {};
    for (const a of datos.archivos.filter((x) => x.tipo === 'foto' && !x.eliminado)) {
      const contenido = await baseLocal.leerContenido(a.id);
      if (contenido) mapa[a.id_cuidador] = `data:${a.mime};base64,${contenido}`;
    }
    setFotos(mapa);
    setTodo(datos);
    setConfig(conf);
    setAhora(new Date());
  }, []);

  // ---------- arranque ----------
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        await baseLocal.abrirBase();
        motor.current = crearSincronizador({ alCambiarEstado: setSync, alRecibirDatos: () => recargar() });
        await motor.current.iniciar();
        await recargar();
        if (cancelado) return;
        setListo(true);
        motor.current.sincronizar('inicio');
        buscarActualizacion();
      } catch (error) {
        setErrorInicio(error.message);
      }
    })();
    return () => { cancelado = true; motor.current?.detener(); };
  }, [recargar]);

  // ---------- disparadores de la sincronización ----------
  useEffect(() => {
    if (!listo) return undefined;
    const intervalo = setInterval(() => { motor.current?.sincronizar('periodica'); setAhora(new Date()); }, CINCO_MINUTOS);
    const app = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') { setAhora(new Date()); motor.current?.sincronizar('volver'); buscarActualizacion(); }
    });
    let red = null;
    try {
      red = Network.addNetworkStateListener((e) => { if (e.isConnected && e.isInternetReachable !== false) motor.current?.sincronizar('red'); });
    } catch { /* en algunos navegadores no hay aviso de red */ }
    return () => { clearInterval(intervalo); app.remove(); red?.remove?.(); };
  }, [listo]);

  // ---------- datos visibles (sin las bajas) ----------
  const datos = useMemo(() => {
    const activos = (lista) => lista.filter((f) => !f.eliminado);
    return {
      cuidadores: activos(todo.cuidadores).filter((c) => c.activo !== 0).sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo)),
      pacientes: activos(todo.pacientes).sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo)),
      familiares: activos(todo.familiares),
      pagos: activos(todo.pagos).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)),
      guardias: activos(todo.guardias).sort((a, b) => (a.ingreso < b.ingreso ? 1 : -1)),
      notas_informe: activos(todo.notas_informe),
      archivos: activos(todo.archivos || []),
      // Incluye las bajas: sirve para mostrar nombres en guardias y pagos viejos.
      todosCuidadores: todo.cuidadores,
      todosPacientes: todo.pacientes
    };
  }, [todo]);

  const valorHora = leerNumero(config.valor_hora) || VALOR_HORA_INICIAL;
  const diaCorte = Math.min(Math.max(Number(config.dia_corte) || DIA_CORTE_INICIAL, 1), 27);
  const pendientes = useMemo(() => pagosPendientes({ guardias: datos.guardias, cuidadores: datos.todosCuidadores.filter((c) => !c.eliminado) }, ahora), [datos, ahora]);

  // ---------- avisos de pago ----------
  useEffect(() => {
    if (!listo) return undefined;
    const t = setTimeout(async () => {
      if (!(await pedirPermiso())) return;
      await programarAvisosDePago(pendientes, { diaCorte });
      const ultimo = await baseLocal.leerMeta('aviso_pendientes_dia', '');
      if (pendientes.cantidad && ultimo !== hoy()) {
        if (await avisarPendientesAhora(pendientes)) await baseLocal.escribirMeta('aviso_pendientes_dia', hoy());
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [listo, pendientes.total, pendientes.cantidad, diaCorte]);

  // ---------- escritura ----------
  const despuesDeGuardar = useCallback(async () => {
    await recargar();
    motor.current?.programar();
  }, [recargar]);

  const prepararFila = (tabla, fila) => (tabla === 'guardias' ? { ...fila, horas: horasDeGuardia(fila) } : fila);

  const guardar = useCallback(async (tabla, fila) => {
    const r = await baseLocal.guardar(tabla, prepararFila(tabla, fila));
    await despuesDeGuardar();
    return r;
  }, [despuesDeGuardar]);

  const guardarVarios = useCallback(async (lista) => {
    const r = await baseLocal.guardarVarios(lista.map(({ tabla, datos: d }) => ({ tabla, datos: prepararFila(tabla, d) })));
    await despuesDeGuardar();
    return r;
  }, [despuesDeGuardar]);

  const eliminar = useCallback(async (tabla, id) => {
    const lista = [{ tabla, datos: { id, eliminado: 1 } }];
    // Al borrar un paciente se borran también sus familiares.
    if (tabla === 'pacientes') {
      for (const f of todo.familiares.filter((x) => x.id_paciente === id && !x.eliminado)) lista.push({ tabla: 'familiares', datos: { id: f.id, eliminado: 1 } });
    }
    // Al borrar un pago, sus guardias vuelven a quedar "para pagar".
    if (tabla === 'pagos') {
      for (const g of todo.guardias.filter((x) => x.id_pago === id && !x.eliminado)) lista.push({ tabla: 'guardias', datos: { id: g.id, id_pago: null } });
    }
    // Un cuidador con guardias no se borra: se da de baja y se conserva su historial (y sus pagos).
    if (tabla === 'cuidadores' && todo.guardias.some((g) => g.id_cuidador === id && !g.eliminado)) {
      lista[0] = { tabla, datos: { id, activo: 0 } };
    }
    await baseLocal.guardarVarios(lista);
    await despuesDeGuardar();
  }, [todo, despuesDeGuardar]);

  const guardarConfig = useCallback(async (valores) => {
    await baseLocal.guardarVarios(Object.entries(valores).map(([id, valor]) => ({ tabla: 'configuracion', datos: { id, valor: String(valor ?? '') } })));
    await despuesDeGuardar();
  }, [despuesDeGuardar]);

  // ---------- CV y foto ----------
  // "elegido" es lo que devuelve elegirCv(): { cv, foto }. La foto sale del CV; si no trae, queda la que había.
  const guardarCv = useCallback(async (idCuidador, elegido) => {
    if (elegido?.cv) await baseLocal.guardarArchivo({ id_cuidador: idCuidador, tipo: 'cv', ...elegido.cv });
    if (elegido?.foto) await baseLocal.guardarArchivo({ id_cuidador: idCuidador, tipo: 'foto', ...elegido.foto });
    await despuesDeGuardar();
  }, [despuesDeGuardar]);

  // Antecedentes penales o recomendación. "archivo" puede ser null (recomendación solo escrita).
  const guardarDocumento = useCallback(async (idCuidador, tipo, archivo, { descripcion = null, fecha = null } = {}) => {
    const base = archivo || { nombre: tipo === 'recomendacion' ? 'Recomendación' : 'Documento', mime: 'text/plain', contenido: null, tamanio: 0 };
    await baseLocal.guardarArchivo({ id_cuidador: idCuidador, tipo, ...base, descripcion: descripcion || null, fecha: fecha || null });
    await despuesDeGuardar();
  }, [despuesDeGuardar]);

  // Guarda una copia en el celular (Android: en la carpeta elegida, que se recuerda).
  const descargarDocumento = useCallback(async (archivo, contenido) => {
    // eslint-disable-next-line global-require
    const { descargarArchivo } = require('../services/archivos.js');
    const carpetaGuardada = await baseLocal.leerMeta('carpeta_descargas', null);
    return descargarArchivo(archivo, contenido, { carpetaGuardada, recordarCarpeta: (c) => baseLocal.escribirMeta('carpeta_descargas', c) });
  }, []);

  const quitarArchivo = useCallback(async (id) => {
    await baseLocal.quitarArchivo(id);
    await despuesDeGuardar();
  }, [despuesDeGuardar]);

  // Bytes del archivo: del celular si ya están; si no (se subió desde el otro celular hace un rato), se bajan ahora.
  const contenidoDe = useCallback(async (archivo) => {
    const local = await baseLocal.leerContenido(archivo.id);
    if (local) return local;
    if (!api.hayClave()) throw new Error('Este archivo todavía no está en el celular y la app no tiene servidor configurado.');
    try {
      const r = await api.api(`/archivos/${archivo.id}`);
      await baseLocal.guardarContenido(archivo.id, r.contenido);
      return r.contenido;
    } catch (error) {
      throw new Error(error.sinConexion ? 'Este CV todavía no se bajó al celular. Conectate a internet y probá de nuevo.' : error.message);
    }
  }, []);

  const vaciarCelular = useCallback(async () => {
    await baseLocal.vaciarBase();
    await recargar();
    motor.current?.sincronizar('inicio');
  }, [recargar]);

  // ---------- ayudas para las pantallas ----------
  const ayudas = useMemo(() => {
    const nombreDe = (lista) => {
      const mapa = new Map(lista.map((x) => [x.id, x.nombre_completo]));
      return (id) => (id ? mapa.get(id) || '(sin nombre)' : '');
    };
    const localidades = [...new Set([...datos.cuidadores, ...datos.pacientes, ...datos.familiares].map((x) => x.localidad).filter(Boolean))].sort();
    return {
      nombreCuidador: nombreDe(datos.todosCuidadores),
      nombrePaciente: nombreDe(datos.todosPacientes),
      guardiasDeCuidador: (id) => datos.guardias.filter((g) => g.id_cuidador === id),
      guardiasDePaciente: (id) => datos.guardias.filter((g) => g.id_paciente === id),
      familiaresDe: (id) => datos.familiares.filter((f) => f.id_paciente === id).sort((a, b) => (b.principal || 0) - (a.principal || 0)),
      localidades,
      notasInforme: (id) => datos.notas_informe.find((n) => n.id === id)?.notas || '',
      cvDe: (id) => datos.archivos.find((a) => a.id_cuidador === id && a.tipo === 'cv') || null,
      antecedentesDe: (id) => datos.archivos.find((a) => a.id_cuidador === id && a.tipo === 'antecedentes') || null,
      recomendacionesDe: (id) => datos.archivos.filter((a) => a.id_cuidador === id && a.tipo === 'recomendacion').sort((a, b) => b.actualizado_en - a.actualizado_en),
      archivoPorId: (id) => datos.archivos.find((a) => a.id === id) || null,
      fotoDe: (id) => fotos[id] || null
    };
  }, [datos, fotos]);

  const valor = {
    listo, errorInicio, datos, config, valorHora, diaCorte, pendientes, ahora, sync, ...ayudas,
    servidor: api.servidorActual(), conServidor: api.hayClave(),
    guardar, guardarVarios, eliminar, guardarConfig, recargar, guardarCv, guardarDocumento, descargarDocumento, quitarArchivo, contenidoDe,
    sincronizar: (motivo) => motor.current?.sincronizar(motivo),
    vaciarCelular,
    plataforma: Platform.OS
  };
  return <DatosContext.Provider value={valor}>{children}</DatosContext.Provider>;
}

export const useDatos = () => {
  const contexto = useContext(DatosContext);
  if (!contexto) throw new Error('useDatos se usa dentro de DatosProvider');
  return contexto;
};
