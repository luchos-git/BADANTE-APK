// explicación del archivo: cargar o editar una guardia: quién, con qué paciente, desde/hasta, forma de guardia, dónde y a cuánto la hora
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Pantalla from '../components/Pantalla';
import SelectorFechaHora from '../components/SelectorFechaHora';
import { Boton, Campo, EtiquetaEstado, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { TIPOS_GUARDIA, aTexto, dinero, estadoGuardia, fechaLarga, horasEntre, leerNumero, numeroCorto, redondear } from '../services/calculos.js';

export default function GuardiaScreen({ navigation, route }) {
  const { datos, guardar, eliminar, valorHora, localidades, ahora } = useDatos();
  const existente = route.params?.id ? datos.guardias.find((g) => g.id === route.params.id) : null;
  const paciente0 = datos.pacientes.find((p) => p.id === (existente?.id_paciente || route.params?.id_paciente));
  const cuidador0 = datos.cuidadores.find((c) => c.id === (existente?.id_cuidador || route.params?.id_cuidador || paciente0?.id_cuidador));
  const inicio = () => {
    if (route.params?.fecha) return `${route.params.fecha} 07:00`;
    const d = new Date(ahora); d.setMinutes(0, 0, 0); return aTexto(d);
  };
  const [g, setG] = useState(() => {
    if (existente) return { ...existente };
    const ingreso = inicio();
    return {
      id_cuidador: cuidador0?.id || null, id_paciente: paciente0?.id || null, ingreso,
      salida: aTexto(new Date(new Date(ingreso.replace(' ', 'T')).getTime() + 12 * 3_600_000)),
      tipo_guardia: '12 horas', estado: 'disponible', localidad: paciente0?.localidad || null,
      valor_hora: Number(cuidador0?.valor_hora || valorHora), notas: ''
    };
  });
  // El valor de la hora se muestra redondeado ("4166,67") pero se guarda exacto (100000/24) salvo que la directora lo cambie.
  const [valorTexto, setValorTexto] = useState(null);
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  if (route.params?.id && !existente) return <Pantalla><Titulo>Guardia</Titulo><Texto>Esta guardia ya no existe.</Texto></Pantalla>;

  const cambiar = (campo) => (valor) => setG((x) => {
    const nuevo = { ...x, [campo]: valor };
    // Al elegir paciente se completa la localidad; al elegir cuidador, su valor hora (si tiene uno propio).
    if (campo === 'id_paciente' && !x.localidad) nuevo.localidad = datos.pacientes.find((p) => p.id === valor)?.localidad || null;
    if (campo === 'id_cuidador' && !existente) {
      const c = datos.cuidadores.find((y) => y.id === valor);
      nuevo.valor_hora = Number(c?.valor_hora || valorHora);
      setValorTexto(null);
    }
    return nuevo;
  });
  const horas = g.salida ? horasEntre(g.ingreso, g.salida) : 0;
  const vh = valorTexto !== null ? leerNumero(valorTexto) : Number(g.valor_hora);
  const pago = g.id_pago ? datos.pagos.find((p) => p.id === g.id_pago) : null;

  const guardarGuardia = async () => {
    setError('');
    if (!g.id_cuidador) { setError('Elegí el cuidador/a.'); return; }
    if (!g.ingreso) { setError('Falta el ingreso.'); return; }
    if (g.salida && g.salida <= g.ingreso) { setError('La salida tiene que ser después del ingreso.'); return; }
    if (vh === null || vh < 0) { setError('El valor de la hora no es válido (podés escribir 100000/24).'); return; }
    await guardar('guardias', { ...g, valor_hora: vh, estado: g.estado === 'inconclusa' ? 'inconclusa' : 'disponible' });
    navigation.goBack();
  };

  return (
    <Pantalla>
      <Titulo>{existente ? 'Guardia' : 'Nueva guardia'}</Titulo>
      <Tarjeta>
        <Selector etiqueta="Cuidador/a:" valor={g.id_cuidador} opciones={datos.cuidadores.map((c) => ({ valor: c.id, texto: c.nombre_completo }))} alCambiar={cambiar('id_cuidador')} />
        <Selector etiqueta="Paciente:" valor={g.id_paciente} opciones={datos.pacientes.map((p) => ({ valor: p.id, texto: p.nombre_completo }))} alCambiar={cambiar('id_paciente')} />
        <SelectorFechaHora etiqueta="Desde (ingreso):" valor={g.ingreso} alCambiar={cambiar('ingreso')} />
        <SelectorFechaHora etiqueta="Hasta (salida):" valor={g.salida} alCambiar={cambiar('salida')} permitirVacio />
        <Fila>
          <Selector etiqueta="Forma de guardia:" valor={g.tipo_guardia} opciones={TIPOS_GUARDIA} alCambiar={cambiar('tipo_guardia')} vacio={false} estilo={{ flex: 1 }} />
          <Selector etiqueta="Localidad:" valor={g.localidad} opciones={localidades} alCambiar={cambiar('localidad')} permitirNuevo estilo={{ flex: 1 }} />
        </Fila>
        <Campo etiqueta="Valor de la hora ($):" valor={valorTexto ?? numeroCorto(g.valor_hora)} alCambiar={setValorTexto} teclado="decimal-pad" placeholder="100000/24" />
        <Fila>
          <Fila separar={false}><Texto>Estado:</Texto><EtiquetaEstado estado={estadoGuardia({ ...g, estado: g.estado === 'inconclusa' ? 'inconclusa' : null }, ahora)} /></Fila>
          <Text onPress={() => cambiar('estado')(g.estado === 'inconclusa' ? 'disponible' : 'inconclusa')} style={{ color: g.estado === 'inconclusa' ? colores.oscuro : colores.rojo, textDecorationLine: 'underline' }}>
            {g.estado === 'inconclusa' ? 'Quitar "inconclusa"' : 'Marcar inconclusa'}
          </Text>
        </Fila>
        <Texto chico estilo={{ marginTop: 4, marginBottom: 8 }}>El estado se calcula solo con la hora (Disponible → Activa → Finalizada). "Inconclusa" es para una guardia que se cortó antes.</Texto>
        <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 10 }}>
          <Texto>Horas: <Text style={{ fontWeight: '700' }}>{numeroCorto(horas)}</Text>{'   '}Total: <Text style={{ fontWeight: '700' }}>{vh !== null ? dinero(redondear(horas * vh)) : '—'}</Text></Texto>
          {vh !== null ? <Texto chico>{dinero(vh)} la hora · 12 hs = {dinero(vh * 12)}</Texto> : null}
          {pago ? <Text style={{ color: colores.azul, marginTop: 4 }} onPress={() => navigation.navigate('Pago', { id: pago.id })}>Pagada el {fechaLarga(pago.fecha)} ({dinero(pago.monto)}). Ver pago</Text> : g.id_pago ? null : <Texto chico>Todavía sin pagar</Texto>}
        </View>
        <Campo etiqueta="Notas:" valor={g.notas} alCambiar={cambiar('notas')} multilinea />
        {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
        <Fila>
          {existente ? <Boton texto="Eliminar" variante="rojo" grande alTocar={() => setConfirmar(true)} /> : <Boton texto="Cancelar" variante="rojo" grande alTocar={() => navigation.goBack()} />}
          <Boton texto={existente ? 'Guardar' : 'Agregar'} grande alTocar={guardarGuardia} />
        </Fila>
      </Tarjeta>
      <ModalConfirmar visible={confirmar} titulo="Eliminar guardia" mensaje={g.id_pago ? 'Esta guardia ya está pagada. Si la borrás, el pago queda igual.' : '¿Seguro?'}
        textoSi="Eliminar" alCerrar={() => setConfirmar(false)}
        alConfirmar={async () => { setConfirmar(false); await eliminar('guardias', existente.id); navigation.goBack(); }} />
    </Pantalla>
  );
}
