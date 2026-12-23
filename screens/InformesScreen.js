// explicación del archivo: lista de informes por semana (lunes a domingo, como se paga) o por quincena (1 a 16 y 17 a fin de mes),
// con Notas (solo quincenas), Agregar y Más info
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import SelectorMes from '../components/SelectorMes';
import { Boton, Fila, ModalTexto, Tarjeta, Texto, Titulo, Vacio, estilos } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { dinero, listarInformes, numeroCorto, periodoMes, resumenPeriodo } from '../services/calculos.js';

export default function InformesScreen({ navigation }) {
  const { datos, diaCorte, notasInforme, guardar, ahora } = useDatos();
  const [filtro, setFiltro] = useState({ anio: null, mes: null, dia: null });
  const [notas, setNotas] = useState(null);
  const [agregar, setAgregar] = useState(null);
  const [modo, setModo] = useState('semana');

  const dos = (n) => String(n).padStart(2, '0');
  const informes = useMemo(() => listarInformes(datos.guardias, datos.pagos, { diaCorte, ahora, modo })
    // Semanas: entra si alguno de sus días cae en el mes (o el día) elegido.
    .filter((q) => !filtro.anio || (q.semana
      ? (filtro.dia
        ? `${filtro.anio}-${dos(filtro.mes)}-${dos(filtro.dia)}` >= q.desde && `${filtro.anio}-${dos(filtro.mes)}-${dos(filtro.dia)}` <= q.hasta
        : q.desde.slice(0, 7) <= `${filtro.anio}-${dos(filtro.mes)}` && q.hasta.slice(0, 7) >= `${filtro.anio}-${dos(filtro.mes)}`)
      : (q.anio === filtro.anio && q.mes === filtro.mes && (!filtro.dia || (q.quincena === 1 ? filtro.dia <= diaCorte : filtro.dia > diaCorte))))),
  [datos, diaCorte, filtro, ahora, modo]);

  const guardarNotas = async (texto) => {
    await guardar('notas_informe', { id: notas.id, anio: notas.anio, mes: notas.mes, quincena: notas.quincena, notas: texto });
    setNotas(null);
  };

  return (
    <Pantalla>
      <Titulo recuadro>Informes</Titulo>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
        {[['semana', 'Por semana'], ['quincena', 'Por quincena']].map(([id, texto]) => (
          <Pressable key={id} onPress={() => setModo(id)} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: modo === id ? colores.blanco : colores.oscuro }}>
            <Text style={{ textAlign: 'center', color: modo === id ? colores.acento : colores.sobreOscuro, fontSize: letra(14) }}>{texto}</Text>
          </Pressable>
        ))}
      </View>
      <SelectorMes valor={filtro} alCambiar={setFiltro} ahora={ahora} conTodos />
      <View style={{ height: 2, backgroundColor: colores.oscuro, marginBottom: 12, width: '85%', alignSelf: 'center' }} />
      {filtro.anio ? (
        <Boton texto={`PDF de todo el mes`} variante="claro" alTocar={() => navigation.navigate('Informe', { mes: { anio: filtro.anio, mes: filtro.mes } })} estilo={{ marginBottom: 10 }} />
      ) : null}
      {informes.length === 0 ? <Vacio texto="No hay informes para esa fecha." /> : null}
      {informes.map((q) => {
        const r = resumenPeriodo({ guardias: datos.guardias, pagos: datos.pagos, cuidadores: datos.todosCuidadores }, q);
        return (
          <Tarjeta key={q.id}>
            <Texto estilo={{ textAlign: 'center' }}>Informe: {q.titulo}</Texto>
            <Texto chico estilo={{ textAlign: 'center', marginBottom: 6 }}>
              {r.totales.guardias} guardias · {numeroCorto(r.totales.horas)} hs · {dinero(r.totales.importe)}{r.totales.saldo > 0 ? ` · falta pagar ${dinero(r.totales.saldo)}` : ''}
            </Texto>
            <Fila separar={false} estilo={{ justifyContent: 'center' }}>
              {!q.semana ? <Boton texto="Notas" chico variante={notasInforme(q.id) ? 'claro' : 'oscuro'} alTocar={() => setNotas(q)} /> : null}
              <Boton texto="Agregar" chico alTocar={() => setAgregar(q)} />
              <Boton texto="Más info" chico alTocar={() => navigation.navigate('Informe', { quincena: q })} />
            </Fila>
          </Tarjeta>
        );
      })}

      <ModalTexto visible={Boolean(notas)} titulo={notas ? `Notas · ${notas.titulo}` : ''} valor={notas ? notasInforme(notas.id) : ''} alCerrar={() => setNotas(null)} alGuardar={guardarNotas} />

      {/* "Agregar": cargar algo dentro de esa quincena */}
      <Modal visible={Boolean(agregar)} transparent animationType="fade" onRequestClose={() => setAgregar(null)}>
        <Pressable style={estilos.fondoModal} onPress={() => setAgregar(null)}>
          <View style={estilos.cajaModal}>
            <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: 12 }]}>Agregar a {agregar?.titulo}</Text>
            <Boton texto="Una guardia" alTocar={() => { const q = agregar; setAgregar(null); navigation.navigate('Guardia', { fecha: q.desde }); }} estilo={{ marginBottom: 8 }} />
            <Boton texto="Un pago" alTocar={() => { setAgregar(null); navigation.navigate('Pago', {}); }} estilo={{ marginBottom: 8 }} />
            {!agregar?.semana ? <Boton texto="Una nota" alTocar={() => { const q = agregar; setAgregar(null); setNotas(q); }} estilo={{ marginBottom: 8 }} /> : null}
            <Boton texto="Cerrar" variante="claro" alTocar={() => setAgregar(null)} />
          </View>
        </Pressable>
      </Modal>
    </Pantalla>
  );
}
