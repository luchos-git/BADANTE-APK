// explicación del archivo: llamada urgente a la familia de un paciente (abre el marcador de teléfono del celular)
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { Boton, Selector, Tarjeta, Texto } from '../components/ui';
import { colores, fuenteTitulo, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { guardiaActual, rangoGuardia } from '../services/calculos.js';

const limpiarTelefono = (t) => String(t || '').replace(/[^\d+*#]/g, '');

export default function LlamadaScreen({ navigation, route }) {
  const { datos, familiaresDe, guardiasDePaciente, nombreCuidador, ahora } = useDatos();
  const p = datos.pacientes.find((x) => x.id === route.params?.id);
  const familiares = p ? familiaresDe(p.id) : [];
  // Cada familiar puede tener dos números: se ofrecen los dos.
  const opciones = familiares.flatMap((f) => [
    f.telefono && { valor: limpiarTelefono(f.telefono), texto: `${f.nombre_completo}${f.rol_familiar ? ` (${f.rol_familiar.toLowerCase()})` : ''} · ${f.telefono}` },
    f.telefono_alt && { valor: limpiarTelefono(f.telefono_alt), texto: `${f.nombre_completo} · otro número ${f.telefono_alt}` }
  ].filter(Boolean));
  const [numero, setNumero] = useState(opciones[0]?.valor || null);
  const g = p ? guardiaActual(guardiasDePaciente(p.id), ahora) : null;

  if (!p) return <Pantalla><Texto>El paciente no existe.</Texto></Pantalla>;

  return (
    <Pantalla>
      <Tarjeta estilo={{ paddingVertical: 20 }}>
        <Text style={{ fontFamily: fuenteTitulo, fontSize: letra(22), textAlign: 'center', color: colores.texto }}>{p.nombre_completo}</Text>
        {g ? <Texto estilo={{ textAlign: 'center', marginTop: 4 }}>Guardia: {rangoGuardia(g)}</Texto> : null}
        {g ? <Texto chico estilo={{ textAlign: 'center', marginBottom: 14 }}>Cuidador: {nombreCuidador(g.id_cuidador)}</Texto> : <Text style={{ marginBottom: 14 }} />}
        {opciones.length ? (
          <Selector etiqueta="Familiar:" valor={numero} opciones={opciones} alCambiar={setNumero} vacio={false} />
        ) : (
          <Texto estilo={{ marginBottom: 10 }}>Este paciente no tiene familiares con teléfono. Cargalos en Más info o en Familias.</Texto>
        )}
        <Boton texto="LLAMAR A FAMILIA" variante="rojo" desactivado={!numero} alTocar={() => Linking.openURL(`tel:${numero}`)} estilo={{ alignSelf: 'center', marginVertical: 18 }} />
        {p.emergencia_telefono ? (
          <>
            <Boton texto="LLAMAR A EMERGENCIAS" variante="rojo" alTocar={() => Linking.openURL(`tel:${limpiarTelefono(p.emergencia_telefono)}`)} estilo={{ alignSelf: 'center' }} />
            <Texto chico estilo={{ textAlign: 'center', marginTop: 4 }}>{[p.emergencia_servicio, p.obra_social && `Obra social: ${p.obra_social}`, p.nro_afiliado && `Afiliado ${p.nro_afiliado}`].filter(Boolean).join(' · ')}</Texto>
          </>
        ) : null}
        <Boton texto="Cancelar" variante="rojo" grande alTocar={() => navigation.goBack()} estilo={{ alignSelf: 'center', marginTop: 30, paddingHorizontal: 36 }} />
      </Tarjeta>
    </Pantalla>
  );
}
