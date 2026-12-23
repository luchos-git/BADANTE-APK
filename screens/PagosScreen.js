// explicación del archivo: pantalla Pagos: guardias del mes (con estado y notas), lo que falta pagar a cada cuidador y los pagos hechos
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import PagoDeGuardia from '../components/PagoDeGuardia';
import SelectorMes from '../components/SelectorMes';
import { Boton, EtiquetaEstado, Fila, ModalTexto, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { desgloseHoras, dinero, estadoGuardia, fechaLarga, numeroCorto, rangoGuardia, textoMedio } from '../services/calculos.js';

const dos = (n) => String(n).padStart(2, '0');

export default function PagosScreen({ navigation, route }) {
  const { datos, pendientes, nombreCuidador, nombrePaciente, guardar, ahora } = useDatos();
  const [pestania, setPestania] = useState(route.params?.pestania || 'guardias');
  const [filtro, setFiltro] = useState({ anio: ahora.getFullYear(), mes: ahora.getMonth() + 1, dia: null });
  const [notas, setNotas] = useState(null);

  const prefijo = filtro.anio ? `${filtro.anio}-${dos(filtro.mes)}${filtro.dia ? `-${dos(filtro.dia)}` : ''}` : '';
  const guardias = useMemo(() => datos.guardias.filter((g) => {
    if (!prefijo) return true;
    if (!filtro.dia) return g.ingreso.startsWith(prefijo);
    // con día elegido: las guardias que estaban en curso ese día (también las que empezaron la noche anterior)
    const dia = prefijo;
    return g.ingreso.slice(0, 10) <= dia && (g.salida || g.ingreso).slice(0, 10) >= dia;
  }), [datos.guardias, prefijo]);
  const pagos = useMemo(() => datos.pagos.filter((p) => !prefijo || p.fecha.startsWith(prefijo)), [datos.pagos, prefijo]);

  const conComprobante = useMemo(() => new Set(datos.comprobantes.filter((c) => !c.anulado_en).map((c) => c.id_pago)), [datos.comprobantes]);

  const Pestania = ({ id, texto }) => (
    <TouchableOpacity onPress={() => setPestania(id)} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: pestania === id ? colores.blanco : colores.oscuro }}>
      <Text style={{ textAlign: 'center', color: pestania === id ? colores.acento : colores.sobreOscuro, fontSize: letra(14) }}>{texto}</Text>
    </TouchableOpacity>
  );

  return (
    <Pantalla>
      <Titulo>Pagos</Titulo>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
        <Pestania id="guardias" texto="Guardias" />
        <Pestania id="pagar" texto={`A pagar${pendientes.cantidad ? ` (${pendientes.cantidad})` : ''}`} />
        <Pestania id="hechos" texto="Pagos hechos" />
      </View>

      {pestania !== 'pagar' ? <SelectorMes valor={filtro} alCambiar={setFiltro} ahora={ahora} conTodos /> : null}
      <View style={{ height: 2, backgroundColor: colores.oscuro, marginBottom: 12, width: '85%', alignSelf: 'center' }} />

      {pestania === 'guardias' ? (
        <View>
          <Boton texto="+ Nueva guardia" variante="claro" alTocar={() => navigation.navigate('Guardia', filtro.dia ? { fecha: prefijo } : {})} estilo={{ marginBottom: 10 }} />
          {guardias.length === 0 ? <Vacio texto="No hay guardias en esta fecha." /> : null}
          {guardias.map((g) => (
            <Tarjeta key={g.id}>
              <Texto estilo={{ textAlign: 'center' }}>Guardia: {nombreCuidador(g.id_cuidador)}</Texto>
              <Texto chico estilo={{ textAlign: 'center' }}>{rangoGuardia(g)}{g.id_paciente ? ` · ${nombrePaciente(g.id_paciente)}` : ''}</Texto>
              <Fila estilo={{ marginTop: 4 }}>
                <Fila separar={false}><Texto chico>Guardia:</Texto><EtiquetaEstado estado={estadoGuardia(g, ahora)} /></Fila>
                <Fila separar={false}>
                  <Boton texto="Notas" chico variante={g.notas ? 'claro' : 'oscuro'} alTocar={() => setNotas(g)} />
                  <Boton texto="Más info" chico alTocar={() => navigation.navigate('Guardia', { id: g.id })} />
                </Fila>
              </Fila>
              <PagoDeGuardia guardia={g} />
            </Tarjeta>
          ))}
        </View>
      ) : null}

      {pestania === 'pagar' ? (
        <View>
          <Texto chico estilo={{ textAlign: 'center', marginBottom: 8 }}>
            Pago semanal: la semana va de lunes a domingo, cierra el domingo a las 23:59 y se paga de miércoles a viernes. Acá aparecen las semanas ya cerradas y las guardias que se pagan al terminar.
          </Texto>
          {pendientes.cantidad ? (
            <Texto estilo={{ color: colores.texto, marginBottom: 8, textAlign: 'center' }}>Total a pagar: {dinero(pendientes.total)}</Texto>
          ) : <Vacio texto="No hay pagos pendientes de semanas cerradas." />}
          {pendientes.filas.map((f) => (
            <Tarjeta key={f.cuidador.id}>
              <Texto negrita>{f.cuidador.nombre_completo}{f.cuidador.forma_pago === 'al_terminar' ? ' (se paga al terminar)' : ''}</Texto>
              <Texto chico>{f.guardias.length} guardia(s) · {numeroCorto(f.horas)} hs ({desgloseHoras(f.horas)}) · desde {fechaLarga(f.guardias[0].ingreso)}</Texto>
              {f.cuidador.cuenta_banco || f.cuidador.alias_pago ? <Texto chico>{[f.cuidador.cuenta_banco, f.cuidador.alias_pago].filter(Boolean).join(' · ')}</Texto> : null}
              <Fila estilo={{ marginTop: 6 }}>
                <Texto negrita>{dinero(f.importe)}</Texto>
                <Boton texto="Pagar" alTocar={() => navigation.navigate('Pago', { id_cuidador: f.cuidador.id })} />
              </Fila>
            </Tarjeta>
          ))}
        </View>
      ) : null}

      {pestania === 'hechos' ? (
        <View>
          <Boton texto="+ Registrar otro pago" variante="claro" alTocar={() => navigation.navigate('Pago', {})} estilo={{ marginBottom: 10 }} />
          {pagos.length === 0 ? <Vacio texto="No hay pagos en esta fecha." /> : null}
          {pagos.map((p) => (
            <TouchableOpacity key={p.id} onPress={() => navigation.navigate('Pago', { id: p.id })}>
              <Tarjeta>
                <Fila><Texto negrita>{p.titular_cuenta}</Texto><Texto negrita>{dinero(p.monto)}</Texto></Fila>
                <Texto chico>{fechaLarga(p.fecha)} · {textoMedio(p.medio)}{p.pagado_por ? ` · pagó ${p.pagado_por}` : ''} · {p.concepto || ''}{p.horas ? ` · ${numeroCorto(p.horas)} hs` : ''}</Texto>
                <Texto chico>{p.cuenta_banco || ''}{p.cuenta ? ` · desde ${p.cuenta}` : ''}</Texto>
                {conComprobante.has(p.id) ? <Texto chico negrita>Con comprobante</Texto> : null}
              </Tarjeta>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <ModalTexto visible={Boolean(notas)} titulo={notas ? `Notas · ${nombreCuidador(notas.id_cuidador)}` : ''} valor={notas?.notas}
        alCerrar={() => setNotas(null)} alGuardar={async (texto) => { await guardar('guardias', { ...notas, notas: texto }); setNotas(null); }} />
    </Pantalla>
  );
}
