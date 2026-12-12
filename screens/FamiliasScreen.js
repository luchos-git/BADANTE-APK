// explicación del archivo: familias de cada paciente: buscar, agregar un familiar y ver o editar la familia
import React, { useMemo, useState } from 'react';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { BarraBusqueda, Boton, Campo, Fila, Selector, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { colores } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { ROLES_FAMILIARES, normalizar } from '../services/calculos.js';

const vacio = { id_paciente: null, nombre_completo: '', localidad: null, rol_familiar: null, telefono: '' };

export default function FamiliasScreen({ navigation }) {
  const { datos, familiaresDe, localidades, guardar } = useDatos();
  const [texto, setTexto] = useState('');
  const [agregando, setAgregando] = useState(false);
  const [f, setF] = useState(vacio);
  const [error, setError] = useState('');

  // Se busca por el nombre del paciente o por el de cualquiera de sus familiares.
  const lista = useMemo(() => {
    const b = normalizar(texto);
    return datos.pacientes.filter((p) => !b || normalizar(p.nombre_completo).includes(b) || familiaresDe(p.id).some((x) => normalizar(x.nombre_completo).includes(b)));
  }, [datos, texto]);

  const agregar = async () => {
    setError('');
    if (!f.id_paciente) { setError('Elegí de qué paciente es familiar.'); return; }
    if (!f.nombre_completo.trim()) { setError('Escribí el nombre completo.'); return; }
    const yaHay = familiaresDe(f.id_paciente).length > 0;
    await guardar('familiares', { ...f, nombre_completo: f.nombre_completo.trim(), principal: yaHay ? 0 : 1 });
    setF(vacio);
    setAgregando(false);
  };

  return (
    <Pantalla>
      <BarraBusqueda valor={texto} alCambiar={setTexto} placeholder="buscar Familia de paciente" />
      <Titulo>Familias</Titulo>
      <Fila separar={false} estilo={{ justifyContent: 'flex-end', marginBottom: 10 }}>
        <Boton texto="Agregar" chico variante={agregando ? 'claro' : 'oscuro'} alTocar={() => setAgregando(!agregando)} />
      </Fila>
      {agregando ? (
        <Tarjeta>
          <Selector etiqueta="Familiar de:" valor={f.id_paciente} opciones={datos.pacientes.map((p) => ({ valor: p.id, texto: p.nombre_completo }))} alCambiar={(v) => setF({ ...f, id_paciente: v })} />
          <Campo etiqueta="Nombre completo:" valor={f.nombre_completo} alCambiar={(v) => setF({ ...f, nombre_completo: v })} autoCapitalize="words" />
          <Fila>
            <Selector etiqueta="Localidad:" valor={f.localidad} opciones={localidades} permitirNuevo alCambiar={(v) => setF({ ...f, localidad: v })} estilo={{ flex: 1 }} />
            <Selector etiqueta="Rol familiar:" valor={f.rol_familiar} opciones={ROLES_FAMILIARES} alCambiar={(v) => setF({ ...f, rol_familiar: v })} estilo={{ flex: 1 }} />
          </Fila>
          <Campo etiqueta="Num telefono:" valor={f.telefono} alCambiar={(v) => setF({ ...f, telefono: v })} teclado="phone-pad" />
          {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
          <Fila>
            <Boton texto="Cancelar" variante="rojo" grande alTocar={() => { setAgregando(false); setF(vacio); }} />
            <Boton texto="Agregar" grande alTocar={agregar} />
          </Fila>
        </Tarjeta>
      ) : null}

      {lista.length === 0 ? <Vacio texto={datos.pacientes.length ? 'No hay familias con esa búsqueda.' : 'Primero cargá pacientes.'} /> : null}
      {lista.map((p) => {
        const cantidad = familiaresDe(p.id).length;
        return (
          <Tarjeta key={p.id}>
            <Texto estilo={{ textAlign: 'center' }}>Familia de: {p.nombre_completo}</Texto>
            <Texto chico estilo={{ textAlign: 'center', marginBottom: 4 }}>{cantidad ? `${cantidad} familiar(es)` : 'Sin familiares cargados'}</Texto>
            <Fila separar={false} estilo={{ justifyContent: 'flex-end' }}>
              <Boton texto="Editar" chico alTocar={() => navigation.navigate('Familia', { id: p.id, editar: true })} />
              <Boton texto="Más info" chico alTocar={() => navigation.navigate('Familia', { id: p.id })} />
            </Fila>
          </Tarjeta>
        );
      })}
    </Pantalla>
  );
}
