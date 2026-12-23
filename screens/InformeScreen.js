// explicación del archivo: detalle de un informe (semana, quincena o mes): resumen por cuidador, guardias, tabla PAGOS y PDF para compartir
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { Boton, EtiquetaEstado, Fila, ModalTexto, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { desgloseHoras, dinero, estadoGuardia, fechaLarga, horasDobles, importeDeGuardia, importeFamilia, horasDeGuardia, numeroCorto, periodoMes, rangoGuardia, resumenPeriodo } from '../services/calculos.js';
import { compartirInforme } from '../services/pdf.js';
import { armarExcelInforme, MIME_EXCEL } from '../services/excelInforme.js';
import { aBase64 } from '../services/base64.js';
import { compartirArchivo } from '../services/archivos.js';

const Celda = ({ children, flex = 1, negrita, derecha }) => (
  <Text style={{ flex, fontSize: letra(14), fontWeight: negrita ? '700' : '400', textAlign: derecha ? 'right' : 'left', color: colores.texto }} numberOfLines={2}>{children}</Text>
);

export default function InformeScreen({ navigation, route }) {
  const { datos, nombreCuidador, nombrePaciente, notasInforme, guardar, ahora, descargarDocumento } = useDatos();
  const periodo = route.params?.quincena || periodoMes(route.params.mes.anio, route.params.mes.mes);
  const esMes = !route.params?.quincena;
  const esSemana = Boolean(periodo.semana);   // las semanas no tienen notas propias (las notas son por quincena)
  const r = useMemo(() => resumenPeriodo({ guardias: datos.guardias, pagos: datos.pagos, cuidadores: datos.todosCuidadores }, periodo), [datos, periodo.id]);
  const notas = esSemana ? '' : esMes ? [1, 2].map((q) => notasInforme(`${periodo.id}-${q}`)).filter(Boolean).join('\n\n') : notasInforme(periodo.id);
  const [generando, setGenerando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [editarNotas, setEditarNotas] = useState(false);

  const pdf = async () => {
    setGenerando(true);
    setMensaje('');
    try {
      await compartirInforme(r, { nombreCuidador, nombrePaciente, notas, ahora });
    } catch (e) {
      setMensaje(`No se pudo generar el PDF: ${e.message}`);
    } finally {
      setGenerando(false);
    }
  };

  // Excel con las mismas fórmulas de la planilla: horas = (salida − ingreso) × 24, sumas por cuidadora,
  // guardias de 12 h + horas extras, PAGOS, total abonado y diferencia. Se recalcula solo si se cambia un dato.
  const excel = (modo) => async () => {
    setGenerando(true);
    setMensaje('');
    try {
      const bytes = armarExcelInforme(r, { nombreCuidador, nombrePaciente, titulo: `${esMes ? 'Informe mensual' : 'Informe'} ${periodo.titulo}` });
      const archivo = { nombre: `Informe ${periodo.titulo}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), mime: MIME_EXCEL };
      const b64 = aBase64(bytes);
      if (modo === 'compartir') await compartirArchivo(archivo, b64);
      else setMensaje((await descargarDocumento(archivo, b64)) || '');
    } catch (e) {
      setMensaje(`No se pudo generar el Excel: ${e.message}`);
    } finally {
      setGenerando(false);
    }
  };

  return (
    <Pantalla>
      <Titulo recuadro>{esMes ? 'Informe mensual' : 'Informe'}</Titulo>
      <Texto estilo={{ color: colores.texto, fontSize: letra(18), textAlign: 'center', marginBottom: 10 }}>{periodo.titulo}</Texto>
      <Boton texto={generando ? 'Generando PDF…' : 'Generar PDF y compartir'} grande alTocar={pdf} desactivado={generando} estilo={{ marginBottom: 10 }} />
      <Fila estilo={{ marginBottom: 10 }}>
        <Boton texto="Descargar Excel" alTocar={excel('descargar')} desactivado={generando} estilo={{ flex: 1 }} />
        <Boton texto="Compartir Excel" variante="claro" alTocar={excel('compartir')} desactivado={generando} estilo={{ flex: 1 }} />
      </Fila>
      {mensaje ? <Texto estilo={{ color: colores.texto, marginBottom: 8 }}>{mensaje}</Texto> : null}

      <Tarjeta>
        <Fila><Texto>Guardias: {r.totales.guardias}</Texto><Texto>Horas: {numeroCorto(r.totales.horas)}</Texto></Fila>
        {r.totales.horas_dobles ? <Texto chico>Incluye {numeroCorto(r.totales.horas_dobles)} hs de feriado que se pagan doble.</Texto> : null}
        <Fila><Texto>Total cuidadoras: {dinero(r.totales.importe)}</Texto><Texto>Pagado: {dinero(r.totales.pagado)}</Texto></Fila>
        {r.totales.familia ? <Texto chico>Cobran las familias: {dinero(r.totales.familia)} · para la agencia: {dinero(r.totales.familia - r.totales.importe)} (solo guardias con tarifa)</Texto> : null}
        <Texto negrita estilo={{ color: r.totales.saldo > 0 ? colores.rojo : colores.texto }}>Falta pagar: {dinero(r.totales.saldo)}</Texto>
      </Tarjeta>

      <Titulo>Por cuidador/a</Titulo>
      <Tarjeta>
        <View style={{ flexDirection: 'row', gap: 4, marginBottom: 4 }}>
          <Celda flex={2} negrita>Cuidador/a</Celda><Celda negrita derecha>Horas</Celda><Celda flex={1.6} negrita derecha>Total</Celda><Celda flex={1.6} negrita derecha>Saldo</Celda>
        </View>
        {r.filas.map((f) => (
          <TouchableOpacity key={f.id_cuidador} onPress={() => navigation.navigate('Cuidador', { id: f.id_cuidador })} style={{ flexDirection: 'row', gap: 4, paddingVertical: 4, borderTopWidth: 1, borderTopColor: colores.linea }}>
            <Celda flex={2}>{f.cuidador}</Celda><Celda derecha>{numeroCorto(f.horas)}</Celda><Celda flex={1.6} derecha>{dinero(f.importe)}</Celda><Celda flex={1.6} derecha>{dinero(f.saldo)}</Celda>
          </TouchableOpacity>
        ))}
        {r.filas.length === 0 ? <Texto chico>Sin guardias en este período.</Texto> : null}
      </Tarjeta>

      <Titulo>Pagos</Titulo>
      <Tarjeta>
        {r.pagos.map((p) => (
          <TouchableOpacity key={p.id} onPress={() => navigation.navigate('Pago', { id: p.id })} style={{ paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colores.linea }}>
            <Fila><Texto negrita>{p.titular_cuenta}</Texto><Texto negrita>{dinero(p.monto)}</Texto></Fila>
            <Texto chico>{fechaLarga(p.fecha)} · {p.cuenta_banco || '—'} · {p.horas ? `${numeroCorto(p.horas)} hs · ` : ''}{p.medio || ''} · {p.concepto || ''} · {p.cuenta || ''}</Texto>
          </TouchableOpacity>
        ))}
        {r.pagos.length === 0 ? <Texto chico>No hay pagos registrados en este período.</Texto> : null}
        <Boton texto="+ Registrar pago" chico alTocar={() => navigation.navigate('Pagos', { pestania: 'pagar' })} estilo={{ alignSelf: 'flex-end', marginTop: 8 }} />
      </Tarjeta>

      {!esSemana ? <Titulo>Notas</Titulo> : null}
      {!esSemana ? (
        <Tarjeta>
          <Texto chico>{notas || 'Sin notas.'}</Texto>
          {!esMes ? <Boton texto="Editar notas" chico alTocar={() => setEditarNotas(true)} estilo={{ alignSelf: 'flex-end', marginTop: 6 }} /> : null}
        </Tarjeta>
      ) : null}

      <Titulo>Guardias</Titulo>
      {r.guardias.map((g) => (
        <TouchableOpacity key={g.id} onPress={() => navigation.navigate('Guardia', { id: g.id })}>
          <Tarjeta>
            <Fila><Texto negrita>{nombreCuidador(g.id_cuidador)}</Texto><EtiquetaEstado estado={estadoGuardia(g, ahora)} /></Fila>
            <Texto chico>{rangoGuardia(g)} · {numeroCorto(horasDeGuardia(g))} hs ({desgloseHoras(horasDeGuardia(g))}){horasDobles(g) ? ` + ${numeroCorto(horasDobles(g))} hs feriado x2` : ''} · {g.tipo_guardia}</Texto>
            <Texto chico>{nombrePaciente(g.id_paciente) || 'Sin paciente'} · {g.localidad || '—'} · {dinero(g.valor_hora)}/h = {dinero(importeDeGuardia(g))}{importeFamilia(g) !== null ? ` · familia ${dinero(importeFamilia(g))}` : ''}{g.id_pago ? ' · pagada' : ''}</Texto>
          </Tarjeta>
        </TouchableOpacity>
      ))}

      <ModalTexto visible={editarNotas} titulo={`Notas · ${periodo.titulo}`} valor={notas} alCerrar={() => setEditarNotas(false)}
        alGuardar={async (texto) => { await guardar('notas_informe', { id: periodo.id, anio: periodo.anio, mes: periodo.mes, quincena: periodo.quincena, notas: texto }); setEditarNotas(false); }} />
    </Pantalla>
  );
}
