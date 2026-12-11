// explicación del archivo: lista de cuidadores con búsqueda, filtros (localidad, edad, estado, altura, género) y alta
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Pantalla from '../components/Pantalla';
import FormCuidador from '../components/FormCuidador';
import { FotoCuidador } from '../components/CvCuidador';
import { BarraBusqueda, Boton, Campo, Chip, EtiquetaEstado, Fila, Selector, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { useDatos } from '../context/DatosContext';
import { ESTADOS_GUARDIA, GENEROS, capitalizar, estadoDePersona, filtrarPersonas, guardiaActual, rangoGuardia } from '../services/calculos.js';

const filtrosVacios = { localidad: null, edad: '', estado: null, altura: '', genero: null };

export default function CuidadoresScreen({ navigation }) {
  const { datos, guardiasDeCuidador, localidades, guardar, ahora, guardarCv, fotoDe } = useDatos();
  const [texto, setTexto] = useState('');
  const [panel, setPanel] = useState(null);           // null | 'agregar' | 'filtrar'
  const [borrador, setBorrador] = useState(filtrosVacios);
  const [filtros, setFiltros] = useState(filtrosVacios);

  const estadoDe = (c) => estadoDePersona(guardiasDeCuidador(c.id), ahora);
  const lista = useMemo(() => filtrarPersonas(datos.cuidadores, { ...filtros, texto }, estadoDe), [datos, filtros, texto, ahora]);

  const chips = [
    filtros.localidad && ['localidad', filtros.localidad],
    filtros.edad && ['edad', `+${String(filtros.edad).replace(/^\+/, '')}`],
    filtros.estado && ['estado', capitalizar(filtros.estado)],
    filtros.altura && ['altura', `+${String(filtros.altura).replace(/^\+/, '')} m`],
    filtros.genero && ['genero', filtros.genero]
  ].filter(Boolean);

  const agregar = async (c, elegido) => {
    const nuevo = await guardar('cuidadores', c);
    if (elegido) await guardarCv(nuevo.id, elegido);
    setPanel(null);
    navigation.navigate('Cuidador', { id: nuevo.id });
  };

  return (
    <Pantalla>
      <BarraBusqueda valor={texto} alCambiar={setTexto} placeholder="buscar Cuidador/a" />
      <Titulo>Cuidadores</Titulo>
      <Fila separar={false} estilo={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <Boton texto="Agregar" chico variante={panel === 'agregar' ? 'claro' : 'oscuro'} alTocar={() => setPanel(panel === 'agregar' ? null : 'agregar')} />
        <Boton texto="Filtrar" chico variante={panel === 'filtrar' ? 'claro' : 'oscuro'} alTocar={() => { setBorrador(filtros); setPanel(panel === 'filtrar' ? null : 'filtrar'); }} />
      </Fila>

      {panel === 'agregar' ? (
        <Tarjeta>
          <FormCuidador localidades={localidades} alCancelar={() => setPanel(null)} alGuardar={agregar} />
        </Tarjeta>
      ) : null}

      {panel === 'filtrar' ? (
        <Tarjeta>
          <Selector etiqueta="Localidad:" valor={borrador.localidad} opciones={localidades} alCambiar={(v) => setBorrador({ ...borrador, localidad: v })} />
          <Campo etiqueta="Edad (desde):" valor={borrador.edad} alCambiar={(v) => setBorrador({ ...borrador, edad: v })} teclado="number-pad" placeholder="30 o 30-45" />
          <Selector etiqueta="Estado de Guardia:" valor={borrador.estado} opciones={ESTADOS_GUARDIA.map((e) => ({ valor: e, texto: capitalizar(e) }))} alCambiar={(v) => setBorrador({ ...borrador, estado: v })} />
          <Campo etiqueta="Altura (desde, en metros):" valor={borrador.altura} alCambiar={(v) => setBorrador({ ...borrador, altura: v })} teclado="decimal-pad" placeholder="1,60" />
          <Selector etiqueta="Genero:" valor={borrador.genero} opciones={GENEROS} alCambiar={(v) => setBorrador({ ...borrador, genero: v })} />
          <Fila>
            <Boton texto="Limpiar" variante="claro" alTocar={() => { setBorrador(filtrosVacios); setFiltros(filtrosVacios); }} />
            <Boton texto="Buscar" grande alTocar={() => { setFiltros(borrador); setPanel(null); }} />
          </Fila>
        </Tarjeta>
      ) : null}

      {chips.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
          {chips.map(([campo, etiqueta]) => (
            <Chip key={campo} texto={etiqueta} alQuitar={() => setFiltros({ ...filtros, [campo]: filtrosVacios[campo] })} />
          ))}
        </View>
      ) : null}

      {lista.length === 0 ? <Vacio texto={datos.cuidadores.length ? 'No hay cuidadores con esa búsqueda.' : 'Todavía no hay cuidadores. Tocá Agregar.'} /> : null}
      {lista.map((c) => {
        const g = guardiaActual(guardiasDeCuidador(c.id), ahora);
        return (
          <Tarjeta key={c.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {fotoDe(c.id) ? <FotoCuidador id={c.id} nombre={c.nombre_completo} tamanio={40} /> : null}
              <Texto estilo={{ flex: 1 }}>Nombre: {c.nombre_completo}</Texto>
            </View>
            {chips.length ? (
              <View style={{ flexDirection: 'row', marginTop: 2 }}>
                {c.localidad ? <Chip texto={c.localidad} /> : null}
                {c.edad ? <Chip texto={`${c.edad} años`} /> : null}
              </View>
            ) : g ? <Texto chico>Desde: {rangoGuardia(g)}</Texto> : <Texto chico>{c.localidad || ' '}</Texto>}
            <Fila>
              <Fila separar={false}><Texto>Guardia:</Texto><EtiquetaEstado estado={estadoDe(c)} /></Fila>
              <Boton texto="Más info" chico alTocar={() => navigation.navigate('Cuidador', { id: c.id })} />
            </Fila>
          </Tarjeta>
        );
      })}
    </Pantalla>
  );
}
