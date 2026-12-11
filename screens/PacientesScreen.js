// explicación del archivo: lista de pacientes con búsqueda, filtros, alta y el botón rojo LLAMAR A FAMILIA
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Pantalla from '../components/Pantalla';
import { BarraBusqueda, Boton, Campo, Chip, EtiquetaEstado, Fila, Selector, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { useDatos } from '../context/DatosContext';
import { ESTADOS_GUARDIA, GENEROS, capitalizar, estadoDePersona, filtrarPersonas, guardiaActual, rangoGuardia } from '../services/calculos.js';

const filtrosVacios = { localidad: null, edad: '', estado: null, genero: null };

export default function PacientesScreen({ navigation }) {
  const { datos, guardiasDePaciente, localidades, ahora } = useDatos();
  const [texto, setTexto] = useState('');
  const [filtrando, setFiltrando] = useState(false);
  const [borrador, setBorrador] = useState(filtrosVacios);
  const [filtros, setFiltros] = useState(filtrosVacios);

  const estadoDe = (p) => estadoDePersona(guardiasDePaciente(p.id), ahora);
  const lista = useMemo(() => filtrarPersonas(datos.pacientes, { ...filtros, texto }, estadoDe), [datos, filtros, texto, ahora]);
  const chips = [
    filtros.localidad && ['localidad', filtros.localidad],
    filtros.edad && ['edad', `+${String(filtros.edad).replace(/^\+/, '')}`],
    filtros.estado && ['estado', capitalizar(filtros.estado)],
    filtros.genero && ['genero', filtros.genero]
  ].filter(Boolean);

  return (
    <Pantalla>
      <BarraBusqueda valor={texto} alCambiar={setTexto} placeholder="buscar Paciente" />
      <Titulo>Pacientes</Titulo>
      <Fila separar={false} estilo={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <Boton texto="Agregar" chico alTocar={() => navigation.navigate('Paciente', { nuevo: true })} />
        <Boton texto="Filtrar" chico variante={filtrando ? 'claro' : 'oscuro'} alTocar={() => { setBorrador(filtros); setFiltrando(!filtrando); }} />
      </Fila>

      {filtrando ? (
        <Tarjeta>
          <Selector etiqueta="Localidad:" valor={borrador.localidad} opciones={localidades} alCambiar={(v) => setBorrador({ ...borrador, localidad: v })} />
          <Campo etiqueta="Edad (desde):" valor={borrador.edad} alCambiar={(v) => setBorrador({ ...borrador, edad: v })} teclado="number-pad" placeholder="70 o 70-85" />
          <Selector etiqueta="Estado de Guardia:" valor={borrador.estado} opciones={ESTADOS_GUARDIA.map((e) => ({ valor: e, texto: capitalizar(e) }))} alCambiar={(v) => setBorrador({ ...borrador, estado: v })} />
          <Selector etiqueta="Genero:" valor={borrador.genero} opciones={GENEROS} alCambiar={(v) => setBorrador({ ...borrador, genero: v })} />
          <Fila>
            <Boton texto="Limpiar" variante="claro" alTocar={() => { setBorrador(filtrosVacios); setFiltros(filtrosVacios); }} />
            <Boton texto="Buscar" grande alTocar={() => { setFiltros(borrador); setFiltrando(false); }} />
          </Fila>
        </Tarjeta>
      ) : null}

      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
          {chips.map(([campo, etiqueta]) => <Chip key={campo} texto={etiqueta} alQuitar={() => setFiltros({ ...filtros, [campo]: filtrosVacios[campo] })} />)}
        </View>
      ) : null}

      {lista.length === 0 ? <Vacio texto={datos.pacientes.length ? 'No hay pacientes con esa búsqueda.' : 'Todavía no hay pacientes. Tocá Agregar.'} /> : null}
      {lista.map((p) => {
        const g = guardiaActual(guardiasDePaciente(p.id), ahora);
        return (
          <Tarjeta key={p.id}>
            <Texto>Nombre: {p.nombre_completo}</Texto>
            {g ? <Texto chico>Desde: {rangoGuardia(g)}</Texto> : <Texto chico>{p.localidad || ' '}</Texto>}
            <Boton texto="LLAMAR A FAMILIA" variante="rojo" chico alTocar={() => navigation.navigate('Llamada', { id: p.id })} estilo={{ alignSelf: 'flex-start', marginVertical: 6, paddingHorizontal: 18 }} />
            <Fila>
              <Fila separar={false}><Texto>Guardia:</Texto><EtiquetaEstado estado={estadoDe(p)} /></Fila>
              <Boton texto="Más info" chico alTocar={() => navigation.navigate('Paciente', { id: p.id })} />
            </Fila>
          </Tarjeta>
        );
      })}
    </Pantalla>
  );
}
