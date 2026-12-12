// explicación del archivo: familia de un paciente: familiares con sus teléfonos (llamar), editar, quitar y marcar el principal
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { ROLES_FAMILIARES } from '../services/calculos.js';

export default function FamiliaScreen({ navigation, route }) {
  const { datos, familiaresDe, localidades, guardar, guardarVarios, eliminar } = useDatos();
  const p = datos.pacientes.find((x) => x.id === route.params?.id);
  const nuevoBorrador = (cantidad) => ({ id_paciente: route.params?.id, nombre_completo: '', telefono: '', telefono_alt: '', localidad: null, rol_familiar: null, principal: cantidad ? 0 : 1 });
  // Desde "Editar" en Familias se abre directo el primer familiar (o uno nuevo si no hay).
  const [editandoId, setEditandoId] = useState(() => {
    if (!route.params?.editar) return null;
    return familiaresDe(route.params.id)[0]?.id ?? 'nuevo';
  });
  const [borrador, setBorrador] = useState(() => {
    if (!route.params?.editar) return null;
    const primero = familiaresDe(route.params.id)[0];
    return primero ? { ...primero } : nuevoBorrador(0);
  });
  const [quitar, setQuitar] = useState(null);
  if (!p) return <Pantalla><Texto>El paciente no existe.</Texto></Pantalla>;
  const familiares = familiaresDe(p.id);

  const empezar = (f) => { setEditandoId(f ? f.id : 'nuevo'); setBorrador(f ? { ...f } : nuevoBorrador(familiares.length)); };
  const guardarBorrador = async () => {
    if (!borrador.nombre_completo.trim()) return;
    await guardar('familiares', { ...borrador, nombre_completo: borrador.nombre_completo.trim() });
    setEditandoId(null);
    setBorrador(null);
  };
  const hacerPrincipal = (id) => guardarVarios(familiares.map((f) => ({ tabla: 'familiares', datos: { id: f.id, principal: f.id === id ? 1 : 0 } })));
  const llamar = (t) => Linking.openURL(`tel:${String(t).replace(/[^\d+]/g, '')}`);

  return (
    <Pantalla>
      <Titulo>Familias</Titulo>
      <Texto estilo={{ color: colores.texto, marginBottom: 8, fontSize: letra(18) }}>Familia de: {p.nombre_completo}</Texto>
      {familiares.map((f) => (editandoId === f.id && borrador ? null : (
        <Tarjeta key={f.id}>
          <Texto negrita>{f.nombre_completo}{f.principal ? '  ★ principal' : ''}</Texto>
          <Texto chico>{[f.rol_familiar, f.localidad].filter(Boolean).join(' · ') || ' '}</Texto>
          {f.telefono ? <Text style={{ color: colores.azul, marginTop: 4 }} onPress={() => llamar(f.telefono)}>📞 {f.telefono}</Text> : null}
          {f.telefono_alt ? <Text style={{ color: colores.azul, marginTop: 2 }} onPress={() => llamar(f.telefono_alt)}>📞 {f.telefono_alt}</Text> : null}
          <Fila separar={false} estilo={{ justifyContent: 'flex-end', marginTop: 6, flexWrap: 'wrap' }}>
            {!f.principal ? <Boton texto="Hacer principal" chico variante="claro" alTocar={() => hacerPrincipal(f.id)} /> : null}
            <Boton texto="Quitar" chico variante="rojo" alTocar={() => setQuitar(f)} />
            <Boton texto="Editar" chico alTocar={() => empezar(f)} />
          </Fila>
        </Tarjeta>
      )))}
      {editandoId && borrador ? (
        <Tarjeta>
          <Campo etiqueta="Nombre completo:" valor={borrador.nombre_completo} alCambiar={(v) => setBorrador({ ...borrador, nombre_completo: v })} autoCapitalize="words" />
          <Fila>
            <Selector etiqueta="Localidad:" valor={borrador.localidad} opciones={localidades} permitirNuevo alCambiar={(v) => setBorrador({ ...borrador, localidad: v })} estilo={{ flex: 1 }} />
            <Selector etiqueta="Rol familiar:" valor={borrador.rol_familiar} opciones={ROLES_FAMILIARES} alCambiar={(v) => setBorrador({ ...borrador, rol_familiar: v })} estilo={{ flex: 1 }} />
          </Fila>
          <Campo etiqueta="Num telefono:" valor={borrador.telefono} alCambiar={(v) => setBorrador({ ...borrador, telefono: v })} teclado="phone-pad" />
          <Campo etiqueta="Otro num:" valor={borrador.telefono_alt} alCambiar={(v) => setBorrador({ ...borrador, telefono_alt: v })} teclado="phone-pad" />
          <Fila>
            <Boton texto="Cancelar" variante="rojo" grande alTocar={() => { setEditandoId(null); setBorrador(null); }} />
            <Boton texto={editandoId === 'nuevo' ? 'Agregar' : 'Guardar'} grande alTocar={guardarBorrador} />
          </Fila>
        </Tarjeta>
      ) : (
        <Boton texto="+ Agregar familiar" variante="claro" alTocar={() => empezar(null)} />
      )}
      <Boton texto="Ver paciente" alTocar={() => navigation.navigate('Paciente', { id: p.id })} estilo={{ marginTop: 10 }} />
      <ModalConfirmar visible={Boolean(quitar)} titulo="Quitar familiar" mensaje={quitar ? `¿Quitar a ${quitar.nombre_completo}?` : ''} textoSi="Quitar"
        alCerrar={() => setQuitar(null)} alConfirmar={async () => { const id = quitar.id; setQuitar(null); await eliminar('familiares', id); }} />
    </Pantalla>
  );
}
