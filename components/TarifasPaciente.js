// explicación del archivo: tarifas de un paciente (lo que paga la familia por hora y el % que cobra la cuidadora)
// Un paciente puede tener una tarifa general y otras para una cuidadora o un tipo de guardia en particular.
// Un aumento es una tarifa nueva "vigente desde" una fecha: las guardias anteriores no cambian.
import React, { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { Text } from './TextoBase';
import SelectorFechaHora from './SelectorFechaHora';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Texto, estilos } from './ui';
import { colores, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { TIPOS_GUARDIA, dinero, fechaLarga, hoy, leerNumero, numeroCorto, valorHoraCuidadora } from '../services/calculos.js';

const TODOS = '__todos__';

export default function TarifasPaciente({ idPaciente }) {
  const { datos, tarifasDe, nombreCuidador, guardar, eliminar, ahora } = useDatos();
  const [editando, setEditando] = useState(null);   // tarifa que se está cargando o corrigiendo
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState(null);
  const tarifas = tarifasDe(idPaciente);

  const abrir = (t) => {
    setError('');
    setEditando(t
      ? { ...t, familia: numeroCorto(t.valor_hora_familia), porcentaje: numeroCorto(t.porcentaje_cuidadora) }
      : { id_cuidador: null, tipo_guardia: null, familia: '', porcentaje: '', vigente_desde: hoy(ahora), notas: '' });
  };
  // "Aumento": copia la tarifa con un valor nuevo desde hoy (la anterior queda para las guardias viejas).
  const aumentar = (t) => {
    setError('');
    setEditando({ id_cuidador: t.id_cuidador, tipo_guardia: t.tipo_guardia, familia: '', porcentaje: numeroCorto(t.porcentaje_cuidadora), vigente_desde: hoy(ahora), notas: '', anterior: t });
  };

  const vf = editando ? leerNumero(editando.familia) : null;
  const pc = editando ? leerNumero(editando.porcentaje) : null;

  const guardarTarifa = async () => {
    setError('');
    if (vf === null || vf <= 0) { setError('Escribí cuánto paga la familia por hora.'); return; }
    if (pc === null || pc < 0 || pc > 100) { setError('El porcentaje de la cuidadora va de 0 a 100.'); return; }
    if (!editando.vigente_desde) { setError('Elegí desde qué día vale.'); return; }
    const { familia, porcentaje, anterior, ...resto } = editando;
    await guardar('tarifas', { ...resto, id_paciente: idPaciente, valor_hora_familia: vf, porcentaje_cuidadora: pc });
    setEditando(null);
  };

  const opcionesCuidador = [{ valor: TODOS, texto: 'Todas las cuidadoras' }, ...datos.cuidadores.map((c) => ({ valor: c.id, texto: c.nombre_completo }))];
  const opcionesTipo = [{ valor: TODOS, texto: 'Todos los tipos de guardia' }, ...TIPOS_GUARDIA.map((t) => ({ valor: t, texto: t }))];
  const aumento = editando?.anterior && vf ? ((vf / Number(editando.anterior.valor_hora_familia)) - 1) * 100 : null;

  return (
    <View>
      <Text style={{ fontSize: letra(16), color: colores.texto, fontWeight: '700', marginBottom: 4 }}>Tarifas (lo que paga la familia y lo que cobra la cuidadora)</Text>
      {tarifas.length === 0 ? <Texto chico estilo={{ marginBottom: 6 }}>Sin tarifas. Cargá una para que las guardias se calculen solas.</Texto> : null}
      {tarifas.map((t) => {
        const vh = valorHoraCuidadora(t.valor_hora_familia, t.porcentaje_cuidadora);
        return (
          <View key={t.id} style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontSize: letra(15), color: colores.texto, fontWeight: '600' }}>
              {t.id_cuidador ? nombreCuidador(t.id_cuidador) : 'Todas las cuidadoras'}{t.tipo_guardia ? ` · ${t.tipo_guardia}` : ''}
            </Text>
            <Text style={{ fontSize: letra(14), color: colores.texto }}>
              Familia: {dinero(t.valor_hora_familia)} la hora · Cuidadora: {numeroCorto(t.porcentaje_cuidadora)} % = {dinero(vh)} la hora
            </Text>
            <Text style={{ fontSize: letra(14), color: colores.gris }}>Vale desde el {fechaLarga(t.vigente_desde)}{t.notas ? ` · ${t.notas}` : ''}</Text>
            <Fila separar={false} estilo={{ marginTop: 6, gap: 14 }}>
              <Text style={{ color: colores.acento }} onPress={() => aumentar(t)}>Aumento</Text>
              <Text style={{ color: colores.acento }} onPress={() => abrir(t)}>Corregir</Text>
              <Text style={{ color: colores.rojo }} onPress={() => setBorrar(t)}>Borrar</Text>
            </Fila>
          </View>
        );
      })}
      <Boton texto="+ Agregar tarifa" chico alTocar={() => abrir(null)} estilo={{ alignSelf: 'center', marginBottom: 10 }} />

      <Modal visible={Boolean(editando)} transparent animationType="fade" onRequestClose={() => setEditando(null)}>
        <View style={estilos.fondoModal}>
          <View style={estilos.cajaModal}>
            <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: 10 }]}>{editando?.anterior ? 'Aumento de tarifa' : editando?.id ? 'Corregir tarifa' : 'Nueva tarifa'}</Text>
            {editando?.anterior ? (
              <Texto chico estilo={{ marginBottom: 8 }}>Antes: {dinero(editando.anterior.valor_hora_familia)} la hora. Las guardias anteriores a la fecha de abajo siguen con el valor viejo.</Texto>
            ) : null}
            <Selector etiqueta="Para qué cuidadora:" valor={editando?.id_cuidador || TODOS} opciones={opcionesCuidador} vacio={false}
              alCambiar={(v) => setEditando({ ...editando, id_cuidador: v === TODOS ? null : v })} />
            <Selector etiqueta="Para qué tipo de guardia:" valor={editando?.tipo_guardia || TODOS} opciones={opcionesTipo} vacio={false}
              alCambiar={(v) => setEditando({ ...editando, tipo_guardia: v === TODOS ? null : v })} />
            <Fila>
              <Campo etiqueta="La familia paga por hora ($):" valor={editando?.familia} alCambiar={(v) => setEditando({ ...editando, familia: v })} teclado="decimal-pad" placeholder="Ej: 5000" estilo={{ flex: 1 }} />
              <Campo etiqueta="% para la cuidadora:" valor={editando?.porcentaje} alCambiar={(v) => setEditando({ ...editando, porcentaje: v })} teclado="decimal-pad" placeholder="Ej: 70" estilo={{ flex: 1 }} />
            </Fila>
            {vf && pc !== null ? (
              <Texto chico estilo={{ marginBottom: 8 }}>
                La cuidadora cobra {dinero(valorHoraCuidadora(vf, pc))} la hora (12 hs = {dinero(valorHoraCuidadora(vf, pc) * 12)}). Para la agencia: {dinero(vf - valorHoraCuidadora(vf, pc))} la hora.
                {aumento !== null ? ` Aumento: ${numeroCorto(Math.round(aumento * 100) / 100)} %.` : ''}
              </Texto>
            ) : null}
            {editando ? <SelectorFechaHora etiqueta="Vale desde el día:" valor={editando.vigente_desde} soloFecha alCambiar={(v) => setEditando({ ...editando, vigente_desde: v })} /> : null}
            <Campo etiqueta="Notas (opcional):" valor={editando?.notas} alCambiar={(v) => setEditando({ ...editando, notas: v })} placeholder="Ej: aumento por IPC de noviembre" />
            {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
            <Fila>
              <Boton texto="Cancelar" variante="rojo" alTocar={() => setEditando(null)} />
              <Boton texto="Guardar" alTocar={guardarTarifa} />
            </Fila>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <ModalConfirmar visible={Boolean(borrar)} titulo="Borrar tarifa" mensaje="Las guardias ya cargadas no cambian. Las nuevas van a usar otra tarifa (o te la van a pedir)."
        textoSi="Borrar" alCerrar={() => setBorrar(null)} alConfirmar={async () => { const t = borrar; setBorrar(null); await eliminar('tarifas', t.id); }} />
    </View>
  );
}
