// explicación del archivo: conecta las pantallas con la base del celular, la sesión, la sincronización y los avisos
// Las pantallas nunca esperan al servidor: leen y guardan acá, y la sincronización trabaja por detrás.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Network from 'expo-network';
import * as baseLocal from '../services/baseLocal.js';
import * as api from '../services/api.js';
import { crearSincronizador } from '../services/sincronizacion.js';
import { buscarActualizacion } from '../services/actualizaciones.js';
import { avisarPendientesAhora, avisarSeguridad, pedirPermiso, programarAvisosDePago } from '../services/avisos.js';
import { DIA_CORTE_INICIAL, VALOR_HORA_INICIAL, horasDeGuardia, horasEnFeriado, hoy, leerNumero, pagosPendientes } from '../services/calculos.js';

const DatosContext = createContext(null);
const CINCO_MINUTOS = 5 * 60_000;

export function DatosProvider({ children }) {
  const [listo, setListo] = useState(false);
  const [errorInicio, setErrorInicio] = useState('');
  const [todo, setTodo] = useState({ configuracion: [], cuidadores: [], pacientes: [], familiares: [], tarifas: [], feriados: [], pagos: [], guardias: [], notas_informe: [], archivos: [], comprobantes: [], categorias_gasto: [], gastos: [], gastos_fijos: [], cuotas: [], ingresos: [] });
  const [fotos, setFotos] = useState({}); // id del cuidador -> foto lista para mostrar (data:image/...)
  const [config, setConfig] = useState({});
  const [sync, setSync] = useState({ fase: 'inactivo', pendientes: 0 });
  const [ahora, setAhora] = useState(new Date());
  const [seguridad, setSeguridad] = useState({ activo: false, alertas: [] }); // app de cuidadoras: si está prendida y sus alertas
  const [alertasOcultas, setAlertasOcultas] = useState([]);                  // "Ver después": hasta que se vuelva a abrir la app
  const motor = useRef(null);

  // Llega con cada sincronización. Se guarda en el celular para que la advertencia aparezca aunque después no haya internet.
  const recibirSeguridad = useCallback(async (nueva) => {
    setSeguridad(nueva);
    await baseLocal.escribirMeta('seguridad', JSON.stringify(nueva));
    const ultimo = Number(await baseLocal.leerMeta('seguridad_ultimo_aviso', '0')) || 0;
    const sinAvisar = nueva.alertas.filter((a) => a.id > ultimo);
    if (!sinAvisar.length) return;
    await baseLocal.escribirMeta('seguridad_ultimo_aviso', Math.max(...sinAvisar.map((a) => a.id)));
    for (const a of sinAvisar) await avisarSeguridad(a);
  }, []);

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
        motor.current = crearSincronizador({ alCambiarEstado: setSync, alRecibirDatos: () => recargar(), alRecibirSeguridad: (s) => recibirSeguridad(s).catch(() => {}) });
        await motor.current.iniciar();
        await recargar();
        try {
          const guardada = JSON.parse(await baseLocal.leerMeta('seguridad', 'null'));
          if (guardada) setSeguridad(guardada);
        } catch { /* se vuelve a leer en la próxima sincronización */ }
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
      comprobantes: activos(todo.comprobantes || []).sort((a, b) => a.subido_en - b.subido_en),
      tarifas: activos(todo.tarifas || []).sort((a, b) => (a.vigente_desde < b.vigente_desde ? 1 : -1)),
      feriados: activos(todo.feriados || []).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)),
      // Finanzas de la agencia
      categorias_gasto: activos(todo.categorias_gasto || []).sort((a, b) => (Number(a.orden || 0) - Number(b.orden || 0)) || a.nombre.localeCompare(b.nombre)),
      gastos: activos(todo.gastos || []).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)),
      gastos_fijos: activos(todo.gastos_fijos || []),
      cuotas: activos(todo.cuotas || []),
      ingresos: activos(todo.ingresos || []).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)),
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
      const vivos = { guardias: datos.guardias, cuidadores: datos.todosCuidadores.filter((c) => !c.eliminado) };
      await programarAvisosDePago((fecha) => pagosPendientes(vivos, fecha));
      const ultimo = await baseLocal.leerMeta('aviso_pendientes_dia', '');
      if (pendientes.cantidad && ultimo !== hoy()) {
        if (await avisarPendientesAhora(pendientes)) await baseLocal.escribirMeta('aviso_pendientes_dia', hoy());
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [listo, pendientes.total, pendientes.cantidad, datos]);

  // ---------- escritura ----------
  const despuesDeGuardar = useCallback(async () => {
    await recargar();
    motor.current?.programar();
  }, [recargar]);

  // Guardias: horas y horas en feriado (x2) se calculan al guardar, con los feriados que tocan según el paciente (CABA o Provincia).
  const jurisdiccionDe = useCallback((idPaciente) => todo.pacientes.find((p) => p.id === idPaciente)?.jurisdiccion || null, [todo.pacientes]);
  const feriadosActivos = useMemo(() => (todo.feriados || []).filter((f) => !f.eliminado), [todo.feriados]);
  const prepararFila = (tabla, fila) => {
    if (tabla !== 'guardias' || fila.eliminado) return fila;
    // Si llega solo una parte (por ejemplo { id, id_pago }), se calcula con la guardia completa.
    const completa = { ...(todo.guardias.find((g) => g.id === fila.id) || {}), ...fila };
    if (!completa.ingreso) return fila;
    return { ...fila, horas: horasDeGuardia(completa), horas_dobles: horasEnFeriado(completa, feriadosActivos, jurisdiccionDe(completa.id_paciente)) };
  };
  // Si cambia un feriado (o la jurisdicción de un paciente), se recalculan las guardias que todavía no se pagaron.
  const guardiasARecalcular = (feriados, pacientes) => {
    const jur = (id) => pacientes.find((p) => p.id === id)?.jurisdiccion || null;
    const activos = feriados.filter((f) => !f.eliminado);
    return todo.guardias
      .filter((g) => !g.eliminado && !g.id_pago && g.salida)
      .map((g) => ({ g, dobles: horasEnFeriado(g, activos, jur(g.id_paciente)) }))
      .filter(({ g, dobles }) => Number(g.horas_dobles || 0) !== dobles)
      .map(({ g, dobles }) => ({ tabla: 'guardias', datos: { id: g.id, horas_dobles: dobles } }));
  };

  // Lo que hay que recalcular después de guardar feriados o pacientes (las guardias impagas afectadas).
  const recalculos = (lista) => {
    if (!lista.some(({ tabla }) => tabla === 'feriados' || tabla === 'pacientes')) return [];
    const unir = (actuales, tabla) => {
      const cambios = lista.filter((x) => x.tabla === tabla).map((x) => x.datos);
      const mapa = new Map(actuales.map((f) => [f.id, f]));
      for (const c of cambios) mapa.set(c.id, { ...(mapa.get(c.id) || {}), ...c });
      return [...mapa.values()];
    };
    return guardiasARecalcular(unir(todo.feriados || [], 'feriados'), unir(todo.pacientes, 'pacientes'));
  };

  const guardar = useCallback(async (tabla, fila) => {
    const extra = recalculos([{ tabla, datos: fila }]);
    const r = extra.length
      ? (await baseLocal.guardarVarios([{ tabla, datos: prepararFila(tabla, fila) }, ...extra]))[0]
      : await baseLocal.guardar(tabla, prepararFila(tabla, fila));
    await despuesDeGuardar();
    return r;
  }, [despuesDeGuardar, todo, feriadosActivos]);

  const guardarVarios = useCallback(async (lista) => {
    const extra = recalculos(lista.filter((x) => x.datos.id));
    const r = await baseLocal.guardarVarios([...lista.map(({ tabla, datos: d }) => ({ tabla, datos: prepararFila(tabla, d) })), ...extra]);
    await despuesDeGuardar();
    return r;
  }, [despuesDeGuardar, todo, feriadosActivos]);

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
    // Al borrar un feriado, las guardias sin pagar de ese día dejan de contarse x2.
    if (tabla === 'feriados') lista.push(...recalculos(lista));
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

  // ---------- comprobantes de pago ----------
  const guardarComprobante = useCallback(async (datosComprobante) => {
    await baseLocal.guardarComprobante(datosComprobante);
    await despuesDeGuardar();
  }, [despuesDeGuardar]);
  const anularComprobante = useCallback(async (id) => {
    await baseLocal.anularComprobante(id);
    await despuesDeGuardar();
  }, [despuesDeGuardar]);

  // Bytes del archivo: del celular si ya están; si no (se subió desde el otro celular hace un rato), se bajan ahora.
  const contenidoDe = useCallback(async (archivo, ruta = 'archivos') => {
    const local = await baseLocal.leerContenido(archivo.id);
    if (local) return local;
    if (!api.hayClave()) throw new Error('Este archivo todavía no está en el celular y la app no tiene servidor configurado.');
    try {
      const r = await api.api(`/${ruta}/${archivo.id}`);
      await baseLocal.guardarContenido(archivo.id, r.contenido);
      return r.contenido;
    } catch (error) {
      throw new Error(error.sinConexion ? 'Este archivo todavía no se bajó al celular. Conectate a internet y probá de nuevo.' : error.message);
    }
  }, []);

  const vaciarCelular = useCallback(async () => {
    await baseLocal.vaciarBase();
    await recargar();
    motor.current?.sincronizar('inicio');
  }, [recargar]);

  // ---------- alertas de la app de cuidadoras ----------
  const alertas = useMemo(() => seguridad.alertas.filter((a) => !alertasOcultas.includes(a.id)), [seguridad, alertasOcultas]);
  const verAlertasDespues = useCallback(() => setAlertasOcultas(seguridad.alertas.map((a) => a.id)), [seguridad]);
  // Después de resolverla en el servidor se saca de este celular. Al desbloquear se cierran todas las de esa cuidadora.
  const resolverAlerta = useCallback(async (alerta, soloEsta) => {
    const nueva = { ...seguridad, alertas: seguridad.alertas.filter((a) => (soloEsta ? a.id !== alerta.id : a.id_cuidador !== alerta.id_cuidador)) };
    setSeguridad(nueva);
    await baseLocal.escribirMeta('seguridad', JSON.stringify(nueva));
  }, [seguridad]);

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
      fotoDe: (id) => fotos[id] || null,
      tarifasDe: (idPaciente) => datos.tarifas.filter((t) => t.id_paciente === idPaciente),
      jurisdiccionDe: (idPaciente) => datos.todosPacientes.find((p) => p.id === idPaciente)?.jurisdiccion || null
    };
  }, [datos, fotos]);

  const valor = {
    listo, errorInicio, datos, config, valorHora, diaCorte, pendientes, ahora, sync, ...ayudas,
    servidor: api.servidorActual(), conServidor: api.hayClave(),
    guardar, guardarVarios, eliminar, guardarConfig, recargar, guardarCv, guardarDocumento, descargarDocumento, quitarArchivo, contenidoDe, guardarComprobante, anularComprobante,
    sincronizar: (motivo) => motor.current?.sincronizar(motivo),
    vaciarCelular,
    conCuentas: seguridad.activo, alertas, resolverAlerta, verAlertasDespues,
    plataforma: Platform.OS
  };
  return <DatosContext.Provider value={valor}>{children}</DatosContext.Provider>;
}

export const useDatos = () => {
  const contexto = useContext(DatosContext);
  if (!contexto) throw new Error('useDatos se usa dentro de DatosProvider');
  return contexto;
};
