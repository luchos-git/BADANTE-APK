// explicación del archivo: lista de feriados y puentes (se pagan x2 a la cuidadora y se cobran x2 a la familia)
// Los nacionales valen para todos; los de CABA o Provincia, solo para los pacientes de esa jurisdicción.
// Al agregar, cambiar o borrar uno, las guardias que todavía no se pagaron se recalculan solas.
import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import SelectorFechaHora, { fechaEscrita } from '../components/SelectorFechaHora';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo, Vacio, estilos } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { ALCANCES_FERIADO, TIPOS_FERIADO, aFecha, hoy } from '../services/calculos.js';

const NOMBRE_ALCANCE = { nacional: 'Nacional', CABA: 'CABA', Provincia: 'Provincia' };

export default function FeriadosScreen() {
  const { datos, guardar, eliminar, ahora } = useDatos();
  const [verPasados, setVerPasados] = useState(false);
  const [editando, setEditando] = useState(null);
  const [borrar, setBorrar] = useState(null);
  const [error, setError] = useState('');
  const hoyTexto = hoy(ahora);
  const lista = useMemo(() => datos.feriados.filter((f) => verPasados || String(f.fecha).slice(0, 10) >= hoyTexto), [datos.feriados, verPasados, hoyTexto]);

  const guardarFeriado = async () => {
    setError('');
    if (!editando.fecha) { setError('Elegí la fecha.'); return; }
    if (!String(editando.nombre || '').trim()) { setError('Escribí el nombre (por ejemplo: Navidad).'); return; }
    const repetido = datos.feriados.find((f) => f.id !== editando.id && String(f.fecha).slice(0, 10) === editando.fecha && (f.alcance || 'nacional') === editando.alcance);
    if (repetido) { setError(`Ese día ya está cargado: ${repetido.nombre}.`); return; }
    await guardar('feriados', { ...editando, nombre: editando.nombre.trim() });
    setEditando(null);
  };

  return (
    <Pantalla>
      <Titulo>Feriados</Titulo>
      <Tarjeta>
        <Texto chico>
          Las horas trabajadas dentro de un feriado o de un feriado puente se pagan doble a la cuidadora y se cobran doble a la familia (solo esas horas, no la guardia entera).
          Los de CABA o Provincia valen solo para pacientes de esa jurisdicción (se elige en la ficha del paciente).
        </Texto>
        <Texto chico estilo={{ marginTop: 6 }}>Cuando el gobierno publica los feriados trasladables y los puentes del año, cargalos acá.</Texto>
      </Tarjeta>
      <Boton texto="+ Agregar feriado" variante="claro" estilo={{ marginBottom: 10 }}
        alTocar={() => { setError(''); setEditando({ fecha: hoyTexto, nombre: '', alcance: 'nacional', tipo: 'feriado' }); }} />
      <Text onPress={() => setVerPasados(!verPasados)} style={{ color: colores.acento, textAlign: 'center', marginBottom: 10 }}>
        {verPasados ? 'Ocultar los que ya pasaron' : 'Ver también los que ya pasaron'}
      </Text>
      {lista.length === 0 ? <Vacio texto="No hay feriados cargados." /> : null}
      {lista.map((f) => (
        <Tarjeta key={f.id} estilo={{ paddingVertical: 10 }}>
          <Text style={{ fontSize: letra(16), color: colores.texto, fontWeight: '600' }}>{fechaEscrita(aFecha(f.fecha))}</Text>
          <Text style={{ fontSize: letra(15), color: colores.texto }}>{f.nombre}</Text>
          <Text style={{ fontSize: letra(14), color: colores.gris }}>{NOMBRE_ALCANCE[f.alcance] || 'Nacional'} · {f.tipo === 'puente' ? 'Puente / no laborable' : 'Feriado'} · x2</Text>
          <Fila separar={false} estilo={{ marginTop: 6, gap: 14 }}>
            <Text style={{ color: colores.acento }} onPress={() => { setError(''); setEditando({ ...f, fecha: String(f.fecha).slice(0, 10) }); }}>Corregir</Text>
            <Text style={{ color: colores.rojo }} onPress={() => setBorrar(f)}>Borrar</Text>
          </Fila>
        </Tarjeta>
      ))}

      <Modal visible={Boolean(editando)} transparent animationType="fade" onRequestClose={() => setEditando(null)}>
        <View style={estilos.fondoModal}>
          <View style={estilos.cajaModal}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: 10 }]}>{editando?.id ? 'Corregir feriado' : 'Nuevo feriado'}</Text>
              {editando ? <SelectorFechaHora etiqueta="Día:" valor={editando.fecha} soloFecha alCambiar={(v) => setEditando({ ...editando, fecha: v })} /> : null}
              <Campo etiqueta="Nombre:" valor={editando?.nombre} alCambiar={(v) => setEditando({ ...editando, nombre: v })} placeholder="Ej: Día de la Soberanía Nacional" />
              <Selector etiqueta="Dónde vale:" valor={editando?.alcance} opciones={ALCANCES_FERIADO} vacio={false} alCambiar={(v) => setEditando({ ...editando, alcance: v })} />
              <Selector etiqueta="Tipo:" valor={editando?.tipo} opciones={TIPOS_FERIADO} vacio={false} alCambiar={(v) => setEditando({ ...editando, tipo: v })} />
              {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
              <Fila>
                <Boton texto="Cancelar" variante="rojo" alTocar={() => setEditando(null)} />
                <Boton texto="Guardar" alTocar={guardarFeriado} />
              </Fila>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <ModalConfirmar visible={Boolean(borrar)} titulo="Borrar feriado" mensaje="Las guardias sin pagar de ese día dejan de contarse x2. Las ya pagadas no cambian."
        textoSi="Borrar" alCerrar={() => setBorrar(null)} alConfirmar={async () => { const f = borrar; setBorrar(null); await eliminar('feriados', f.id); }} />
    </Pantalla>
  );
}
