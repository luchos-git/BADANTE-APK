// explicación del archivo: cargar o editar una guardia: quién, con qué paciente, desde/hasta, forma de guardia, dónde y la tarifa del caso
// (lo que paga la familia por hora y el % que cobra la cuidadora). Las horas en feriado se cuentan x2.
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import LlegadaYSalida from '../components/LlegadaYSalida';
import PagoDeGuardia from '../components/PagoDeGuardia';
import SelectorFechaHora from '../components/SelectorFechaHora';
import { Boton, Campo, EtiquetaEstado, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { aTexto, desgloseHoras, dinero, estadoGuardia, fechaLarga, feriadosDeGuardia, horasEnFeriado, horasEntre, hoy, leerNumero, numeroCorto, redondear, tarifaPara, valorHoraCuidadora } from '../services/calculos.js';
import { leerLlegadasDeGuardia } from '../services/llegadas.js';

const MAX_HORAS = 7 * 24;   // más de una semana seguida es un error de fecha seguro
// Tipo de guardia: sirve para reconocerla y, si el paciente tiene una tarifa distinta para ese tipo, para elegir la tarifa.
const TIPOS = [
  { valor: '12 horas', texto: '12 horas (turno de día o de noche)' },
  { valor: '24 horas', texto: '24 horas (día completo)' },
  { valor: 'por horas', texto: 'Por horas (turno corto o suelto)' },
  { valor: 'reemplazo', texto: 'Reemplazo (cubre a otra cuidadora)' }
];
// Si no se eligió a mano, el tipo se pone solo según cuánto dura.
const tipoSegunHoras = (h) => (h >= 23 ? '24 horas' : h >= 11 ? '12 horas' : 'por horas');

export default function GuardiaScreen({ navigation, route }) {
  const { datos, guardar, eliminar, localidades, ahora, jurisdiccionDe, conCuentas } = useDatos();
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
      valor_hora: null, valor_hora_familia: null, porcentaje_cuidadora: null, pago_al_terminar: 0, notas: ''
    };
  });
  // Tarifa escrita en esta pantalla. null = usar la de la guardia (o la del caso, si es nueva).
  const [familiaTexto, setFamiliaTexto] = useState(null);
  const [porcentajeTexto, setPorcentajeTexto] = useState(null);
  const [guardarComoTarifa, setGuardarComoTarifa] = useState(false);
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [confirmarLarga, setConfirmarLarga] = useState(false);
  const [tipoElegido, setTipoElegido] = useState(Boolean(existente));
  // Lo que marcó la cuidadora en su app. Si no hay internet no se muestra nada: se puede ver después en Llegadas.
  const [llegadas, setLlegadas] = useState(null);
  const idExistente = existente?.id;
  useFocusEffect(useCallback(() => {
    if (conCuentas && idExistente) leerLlegadasDeGuardia(idExistente).then(setLlegadas, () => {});
  }, [conCuentas, idExistente]));
  if (route.params?.id && !existente) return <Pantalla><Titulo>Guardia</Titulo><Texto>Esta guardia ya no existe.</Texto></Pantalla>;

  const cambiar = (campo) => (valor) => setG((x) => {
    const nuevo = { ...x, [campo]: valor };
    // Si se mueve el ingreso, la salida se mueve igual (se conserva la duración: 12 hs sigue siendo 12 hs).
    if (campo === 'ingreso' && x.salida && x.ingreso && valor) {
      const duracion = new Date(x.salida.replace(' ', 'T')) - new Date(x.ingreso.replace(' ', 'T'));
      if (duracion > 0) nuevo.salida = aTexto(new Date(new Date(valor.replace(' ', 'T')).getTime() + duracion));
    }
    if ((campo === 'ingreso' || campo === 'salida') && !tipoElegido && nuevo.salida) {
      nuevo.tipo_guardia = tipoSegunHoras(horasEntre(nuevo.ingreso, nuevo.salida));
    }
    // Al elegir paciente se completa la localidad.
    if (campo === 'id_paciente' && !x.localidad) nuevo.localidad = datos.pacientes.find((p) => p.id === valor)?.localidad || null;
    // Si cambia algo que define la tarifa, se vuelve a buscar la del caso (salvo que la directora la haya escrito a mano).
    if (['id_paciente', 'id_cuidador', 'tipo_guardia', 'ingreso'].includes(campo) && familiaTexto === null && porcentajeTexto === null && !existente?.id_pago) {
      nuevo.valor_hora_familia = null; nuevo.porcentaje_cuidadora = null;
    }
    return nuevo;
  });
  const horas = g.salida ? horasEntre(g.ingreso, g.salida) : 0;

  // ---------- tarifa ----------
  const tarifa = tarifaPara(datos.tarifas, { id_paciente: g.id_paciente, id_cuidador: g.id_cuidador, tipo_guardia: g.tipo_guardia, fecha: g.ingreso });
  const guardadaFamilia = g.valor_hora_familia !== null && g.valor_hora_familia !== undefined && g.valor_hora_familia !== '' ? Number(g.valor_hora_familia) : null;
  const guardadoPorc = g.porcentaje_cuidadora !== null && g.porcentaje_cuidadora !== undefined && g.porcentaje_cuidadora !== '' ? Number(g.porcentaje_cuidadora) : null;
  const vf = familiaTexto !== null ? leerNumero(familiaTexto) : (guardadaFamilia ?? (tarifa ? Number(tarifa.valor_hora_familia) : null));
  const pc = porcentajeTexto !== null ? leerNumero(porcentajeTexto) : (guardadoPorc ?? (tarifa ? Number(tarifa.porcentaje_cuidadora) : null));
  // Guardia vieja (de antes de las tarifas): tiene el valor de la cuidadora pero no el de la familia.
  const vieja = Boolean(existente) && guardadaFamilia === null && familiaTexto === null && porcentajeTexto === null && existente.valor_hora !== null;
  const vh = vieja ? Number(existente.valor_hora) : (vf !== null && pc !== null ? valorHoraCuidadora(vf, pc) : null);

  // ---------- feriados (x2) ----------
  const feriados = feriadosDeGuardia(g, datos.feriados, jurisdiccionDe(g.id_paciente));
  const dobles = g.salida ? horasEnFeriado(g, datos.feriados, jurisdiccionDe(g.id_paciente)) : 0;
  const pagables = horas + dobles;

  const guardarGuardia = async (confirmada = false) => {
    setError('');
    if (!g.id_cuidador) { setError('Elegí el cuidador/a.'); return; }
    if (!g.ingreso) { setError('Falta el ingreso.'); return; }
    if (g.salida && g.salida <= g.ingreso) { setError('La salida tiene que ser después del ingreso.'); return; }
    if (horas > MAX_HORAS) { setError(`La guardia dura ${numeroCorto(horas)} horas: revisá las fechas (como máximo ${MAX_HORAS / 24} días seguidos).`); return; }
    if (!vieja) {
      if (vf === null || vf < 0) { setError('Falta lo que paga la familia por hora (o cargá la tarifa en la ficha del paciente).'); return; }
      if (pc === null || pc < 0 || pc > 100) { setError('Falta el porcentaje de la cuidadora (un número de 0 a 100).'); return; }
    }
    // Más de 48 horas seguidas es raro: se pide confirmar por si se eligió mal una fecha.
    if (horas > 48 && !confirmada) { setConfirmarLarga(true); return; }
    // id_pago sale de lo guardado: pudo cambiar en la pantalla del pago mientras esta quedó abierta.
    const filas = [{ ...g, id_pago: existente?.id_pago ?? null, valor_hora: vh, valor_hora_familia: vieja ? null : vf, porcentaje_cuidadora: vieja ? null : pc, estado: g.estado === 'inconclusa' ? 'inconclusa' : 'disponible' }];
    await guardar('guardias', filas[0]);
    if (guardarComoTarifa && g.id_paciente && !vieja) {
      await guardar('tarifas', { id_paciente: g.id_paciente, id_cuidador: null, tipo_guardia: null, valor_hora_familia: vf, porcentaje_cuidadora: pc, vigente_desde: String(g.ingreso).slice(0, 10) || hoy(ahora) });
    }
    navigation.goBack();
  };

  return (
    <Pantalla>
      <Titulo>{existente ? 'Guardia' : 'Nueva guardia'}</Titulo>
      {existente && (llegadas?.fichajes.length || llegadas?.con_app.includes(existente.id_cuidador)) ? (
        <Tarjeta>
          <Texto negrita>Lo que marcó en su app</Texto>
          <LlegadaYSalida guardia={existente} paciente={paciente0} respuesta={llegadas} ahora={ahora} />
        </Tarjeta>
      ) : null}
      <Tarjeta>
        <Selector etiqueta="Cuidador/a:" valor={g.id_cuidador} opciones={datos.cuidadores.map((c) => ({ valor: c.id, texto: c.nombre_completo }))} alCambiar={cambiar('id_cuidador')} />
        <Selector etiqueta="Paciente:" valor={g.id_paciente} opciones={datos.pacientes.map((p) => ({ valor: p.id, texto: p.nombre_completo }))} alCambiar={cambiar('id_paciente')} />
        <SelectorFechaHora etiqueta="Desde (ingreso):" valor={g.ingreso} alCambiar={cambiar('ingreso')} />
        <SelectorFechaHora etiqueta="Hasta (salida):" valor={g.salida} alCambiar={cambiar('salida')} permitirVacio desde={g.ingreso} />
        <Selector etiqueta="Tipo de guardia (si el paciente tiene una tarifa para ese tipo, se usa esa):" valor={g.tipo_guardia}
          opciones={[...TIPOS, ...(TIPOS.some((t) => t.valor === g.tipo_guardia) || !g.tipo_guardia ? [] : [{ valor: g.tipo_guardia, texto: g.tipo_guardia }])]}
          alCambiar={(v) => { setTipoElegido(true); cambiar('tipo_guardia')(v); }} vacio={false} />
        <Selector etiqueta="Localidad (dónde se hace la guardia):" valor={g.localidad} opciones={localidades} alCambiar={cambiar('localidad')} permitirNuevo />
        <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 10 }}>
          <Texto negrita>Tarifa de este caso</Texto>
          {vieja ? (
            <Texto chico>Guardia cargada antes de las tarifas: la cuidadora cobra {dinero(vh)} la hora. Si escribís abajo lo que paga la familia y el %, se pasa a la tarifa nueva.</Texto>
          ) : tarifa && familiaTexto === null && porcentajeTexto === null && guardadaFamilia === null ? (
            <Texto chico>Se usa la tarifa del paciente vigente desde el {fechaLarga(tarifa.vigente_desde)}{tarifa.id_cuidador ? ' (propia de esta cuidadora)' : ''}{tarifa.tipo_guardia ? ` (para guardias de ${tarifa.tipo_guardia})` : ''}.</Texto>
          ) : !tarifa && guardadaFamilia === null ? (
            <Texto chico>Este paciente no tiene tarifa cargada. Escribí los valores (se pueden guardar como tarifa del paciente).</Texto>
          ) : null}
          <Fila>
            <Campo etiqueta="La familia paga por hora ($):" valor={familiaTexto ?? (vf !== null && !vieja ? numeroCorto(vf) : '')} alCambiar={setFamiliaTexto} teclado="decimal-pad" placeholder="Ej: 5000" estilo={{ flex: 1 }} />
            <Campo etiqueta="% para la cuidadora:" valor={porcentajeTexto ?? (pc !== null && !vieja ? numeroCorto(pc) : '')} alCambiar={setPorcentajeTexto} teclado="decimal-pad" placeholder="Ej: 70" estilo={{ flex: 1 }} />
          </Fila>
          {vh !== null && !vieja ? <Texto chico>La cuidadora cobra {dinero(vh)} la hora · para la agencia quedan {dinero(vf - vh)} la hora.</Texto> : null}
          {!tarifa && !vieja && g.id_paciente ? (
            <Text onPress={() => setGuardarComoTarifa(!guardarComoTarifa)} style={{ color: colores.acento, marginTop: 6 }}>
              {guardarComoTarifa ? '☑' : '☐'} Guardar también como tarifa de este paciente (para las próximas guardias)
            </Text>
          ) : null}
        </View>
        <Fila>
          <Fila separar={false}><Texto>Estado:</Texto><EtiquetaEstado estado={estadoGuardia({ ...g, estado: g.estado === 'inconclusa' ? 'inconclusa' : null }, ahora)} /></Fila>
          <Text onPress={() => cambiar('estado')(g.estado === 'inconclusa' ? 'disponible' : 'inconclusa')} style={{ color: g.estado === 'inconclusa' ? colores.acento : colores.rojo, textDecorationLine: 'underline' }}>
            {g.estado === 'inconclusa' ? 'Quitar "inconclusa"' : 'Marcar inconclusa'}
          </Text>
        </Fila>
        <Texto chico estilo={{ marginTop: 4, marginBottom: 8 }}>El estado se pone solo según la hora: Disponible = todavía no empezó · Activa = está en curso · Finalizada = ya terminó. "Inconclusa" se marca a mano si la guardia se cortó antes de terminar.</Texto>
        <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 10 }}>
          <Texto>Horas: <Text style={{ fontWeight: '700' }}>{numeroCorto(horas)}</Text>{horas > 0 ? ` (${desgloseHoras(horas)})` : ''}</Texto>
          {dobles > 0 ? <Texto chico>Feriado ({feriados.map((f) => f.nombre).join(', ')}): {numeroCorto(dobles)} h se pagan doble.</Texto> : null}
          <Texto>Cobra la cuidadora: <Text style={{ fontWeight: '700' }}>{vh !== null ? dinero(redondear(pagables * vh)) : '—'}</Text></Texto>
          {vh !== null && horas > 0 ? <Texto chico>{numeroCorto(horas)} hs{dobles > 0 ? ` + ${numeroCorto(dobles)} hs x2` : ''} × {dinero(vh)} la hora</Texto> : null}
          {vf !== null && !vieja ? <Texto chico>Paga la familia: {dinero(redondear(pagables * vf))}</Texto> : null}
          {!g.salida ? <Texto chico>Sin salida cargada: las horas se cuentan cuando se cargue.</Texto> : null}
        </View>
        {existente ? <PagoDeGuardia guardia={existente} estilo={{ marginTop: 0, marginBottom: 10 }} /> : null}
        <Text onPress={() => cambiar('pago_al_terminar')(Number(g.pago_al_terminar) ? 0 : 1)} style={{ color: colores.acento, marginBottom: 10 }}>
          {Number(g.pago_al_terminar) ? '☑' : '☐'} Se paga apenas termina (no espera el cierre de la semana; por ejemplo, un día en un hospital)
        </Text>
        <Campo etiqueta="Notas:" valor={g.notas} alCambiar={cambiar('notas')} multilinea />
        {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
        <Fila>
          {existente ? <Boton texto="Eliminar" variante="rojo" grande alTocar={() => setConfirmar(true)} /> : <Boton texto="Cancelar" variante="rojo" grande alTocar={() => navigation.goBack()} />}
          <Boton texto={existente ? 'Guardar' : 'Agregar'} grande alTocar={() => guardarGuardia()} />
        </Fila>
      </Tarjeta>
      <ModalConfirmar visible={confirmarLarga} titulo="¿Guardia tan larga?" peligro={false}
        mensaje={`Esta guardia dura ${numeroCorto(horas)} horas seguidas (${fechaLarga(g.ingreso)} a ${fechaLarga(g.salida)}). ¿Está bien?`}
        textoSi="Sí, guardar" alCerrar={() => setConfirmarLarga(false)}
        alConfirmar={() => { setConfirmarLarga(false); guardarGuardia(true); }} />
      <ModalConfirmar visible={confirmar} titulo="Eliminar guardia" mensaje={existente?.id_pago ? 'Esta guardia ya está pagada. Si la borrás, el pago queda igual.' : '¿Seguro?'}
        textoSi="Eliminar" alCerrar={() => setConfirmar(false)}
        alConfirmar={async () => { setConfirmar(false); await eliminar('guardias', existente.id); navigation.goBack(); }} />
    </Pantalla>
  );
}
