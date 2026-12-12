// explicación del archivo: perfil del cuidador/a ("Más info"): datos, CV, contador de horas, guardia rápida, editar y eliminar
import React, { useMemo, useState } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import FormCuidador from '../components/FormCuidador';
import CvCuidador, { FotoCuidador } from '../components/CvCuidador';
import SelectorFechaHora from '../components/SelectorFechaHora';
import { Boton, Campo, EtiquetaEstado, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import {
  aTexto, dinero, estadoDePersona, estadoGuardia, guardiaActual, guardiaParaPagar, horasDeGuardia, horasEntre,
  numeroCorto, periodoMes, enPeriodo, rangoGuardia
} from '../services/calculos.js';

const Dato = ({ etiqueta, valor, ancho = 1 }) => (
  <Campo etiqueta={etiqueta} valor={valor ?? ''} editable={false} estilo={{ flex: ancho }} />
);

export default function CuidadorScreen({ navigation, route }) {
  const { datos, guardiasDeCuidador, nombrePaciente, localidades, guardar, eliminar, valorHora, ahora, guardarCv } = useDatos();
  const c = datos.cuidadores.find((x) => x.id === route.params?.id);
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const guardias = c ? guardiasDeCuidador(c.id) : [];
  const actual = guardiaActual(guardias, ahora);

  // Guardia rápida (De guardia con / Desde / Hasta), como en el diseño del perfil.
  const inicioPorDefecto = () => { const d = new Date(ahora); d.setMinutes(0, 0, 0); return aTexto(d); };
  const [rapida, setRapida] = useState(() => (actual && estadoGuardia(actual, ahora) !== 'finalizada'
    ? { id: actual.id, id_paciente: actual.id_paciente, ingreso: actual.ingreso, salida: actual.salida }
    : { id: null, id_paciente: null, ingreso: inicioPorDefecto(), salida: aTexto(new Date(new Date(inicioPorDefecto().replace(' ', 'T')).getTime() + 12 * 3_600_000)) }));
  const [aviso, setAviso] = useState('');

  const contador = useMemo(() => {
    const mes = periodoMes(ahora.getFullYear(), ahora.getMonth() + 1);
    const horasMes = guardias.filter((g) => enPeriodo(g.ingreso, mes)).reduce((s, g) => s + horasDeGuardia(g), 0);
    const total = guardias.reduce((s, g) => s + horasDeGuardia(g), 0);
    const aPagar = guardias.filter((g) => guardiaParaPagar(g, ahora));
    const importe = aPagar.reduce((s, g) => s + horasDeGuardia(g) * Number(g.valor_hora || 0), 0);
    return { horasMes, total, aPagar: aPagar.length, importe };
  }, [guardias, ahora]);

  if (!c) {
    return <Pantalla><Titulo>Cuidadores</Titulo><Texto>Este cuidador ya no existe.</Texto></Pantalla>;
  }

  const guardarRapida = async () => {
    setAviso('');
    if (!rapida.ingreso || !rapida.salida) { setAviso('Completá desde y hasta.'); return; }
    if (rapida.salida <= rapida.ingreso) { setAviso('El "Hasta" tiene que ser después del "Desde".'); return; }
    if (horasEntre(rapida.ingreso, rapida.salida) > 48) { setAviso('Más de 48 horas seguidas: revisá las fechas o cargala desde "+ Nueva guardia".'); return; }
    const paciente = datos.pacientes.find((p) => p.id === rapida.id_paciente);
    const horas = horasEntre(rapida.ingreso, rapida.salida);
    const anterior = rapida.id ? datos.guardias.find((g) => g.id === rapida.id) : null;
    const g = await guardar('guardias', {
      ...(anterior || {}),
      id: rapida.id || undefined,
      id_cuidador: c.id,
      id_paciente: rapida.id_paciente,
      ingreso: rapida.ingreso,
      salida: rapida.salida,
      tipo_guardia: anterior?.tipo_guardia || (horas >= 23 ? '24 horas' : horas >= 11 ? '12 horas' : 'por horas'),
      estado: anterior?.estado === 'inconclusa' ? 'inconclusa' : 'disponible',
      localidad: anterior?.localidad || paciente?.localidad || c.localidad,
      valor_hora: anterior?.valor_hora ?? (c.valor_hora || valorHora)
    });
    setRapida((r) => ({ ...r, id: g.id }));
    setAviso(`Guardia guardada: ${numeroCorto(horas)} horas.`);
  };

  if (editando) {
    return (
      <Pantalla>
        <Titulo>Cuidadores</Titulo>
        <Tarjeta>
          <FormCuidador inicial={c} localidades={localidades} textoGuardar="Guardar" alCancelar={() => setEditando(false)}
            alGuardar={async (cambios, elegido) => {
              await guardar('cuidadores', { ...cambios, id: c.id });
              if (elegido) await guardarCv(c.id, elegido);
              setEditando(false);
            }} />
        </Tarjeta>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Titulo>Cuidadores</Titulo>
      <Tarjeta>
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <FotoCuidador id={c.id} nombre={c.nombre_completo} />
          <View style={{ marginTop: 6 }}><EtiquetaEstado estado={estadoDePersona(guardias, ahora)} /></View>
        </View>
        <Dato etiqueta="Nombre Completo:" valor={c.nombre_completo} />
        <Fila><Dato etiqueta="Edad:" valor={c.edad} /><Dato etiqueta="Altura:" valor={c.altura ? `${Number(c.altura).toFixed(2).replace('.', ',')} m` : ''} /></Fila>
        <Fila>
          <View style={{ flex: 1 }}>
            <Dato etiqueta="Num telefono:" valor={c.telefono} />
            {c.telefono ? <Text style={{ color: colores.azul, marginTop: -6, marginBottom: 6 }} onPress={() => Linking.openURL(`tel:${c.telefono.replace(/[^\d+]/g, '')}`)}>Llamar</Text> : null}
          </View>
          <Dato etiqueta="Alias de pago:" valor={c.alias_pago} />
        </Fila>
        <Dato etiqueta="Experiencia:" valor={c.experiencia} />
        <Fila><Dato etiqueta="Localidad:" valor={c.localidad} /><Dato etiqueta="Genero:" valor={c.genero} /></Fila>
        <Campo etiqueta="Descripción:" valor={c.descripcion || ''} editable={false} multilinea />
        <CvCuidador cuidador={c} />
        <Texto chico negrita>Horas:</Texto>
        <Texto chico>Este mes: {numeroCorto(contador.horasMes)} hs · Total: {numeroCorto(contador.total)} hs</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>Para pagar: {contador.aPagar} guardia(s) · {dinero(contador.importe)}</Texto>
        {c.titular_cuenta || c.cuenta_banco ? <Texto chico estilo={{ marginBottom: 8 }}>Cuenta: {c.titular_cuenta} {c.cuenta_banco ? `· ${c.cuenta_banco}` : ''}</Texto> : null}

        <Selector etiqueta="De guardia con:" valor={rapida.id_paciente} opciones={datos.pacientes.map((p) => ({ valor: p.id, texto: p.nombre_completo }))}
          alCambiar={(v) => setRapida({ ...rapida, id_paciente: v })} />
        <SelectorFechaHora etiqueta="Desde:" valor={rapida.ingreso} alCambiar={(v) => setRapida((r) => {
          // Al mover el ingreso, la salida se mueve igual (se conserva la duración).
          const duracion = r.ingreso && r.salida ? new Date(r.salida.replace(' ', 'T')) - new Date(r.ingreso.replace(' ', 'T')) : 0;
          return { ...r, ingreso: v, salida: duracion > 0 ? aTexto(new Date(new Date(v.replace(' ', 'T')).getTime() + duracion)) : r.salida };
        })} />
        <SelectorFechaHora etiqueta="Hasta:" valor={rapida.salida} alCambiar={(v) => setRapida({ ...rapida, salida: v })} desde={rapida.ingreso} />
        <Fila>
          <Texto chico>{rapida.id ? 'Modificando la guardia actual' : 'Guardia nueva'}{rapida.ingreso && rapida.salida ? ` · ${numeroCorto(horasEntre(rapida.ingreso, rapida.salida))} hs` : ''}</Texto>
          <Boton texto="Guardar guardia" chico alTocar={guardarRapida} />
        </Fila>
        {aviso ? <Texto chico estilo={{ marginTop: 6 }}>{aviso}</Texto> : null}

        <Fila estilo={{ marginTop: 16 }}>
          <Boton texto="Eliminar" variante="rojo" grande alTocar={() => setConfirmar(true)} />
          <Boton texto="Editar" grande alTocar={() => setEditando(true)} />
        </Fila>
      </Tarjeta>

      <Titulo>Guardias</Titulo>
      <Boton texto="+ Nueva guardia" variante="claro" alTocar={() => navigation.navigate('Guardia', { id_cuidador: c.id })} estilo={{ marginBottom: 10 }} />
      {guardias.slice(0, 30).map((g) => (
        <TouchableOpacity key={g.id} onPress={() => navigation.navigate('Guardia', { id: g.id })}>
          <Tarjeta>
            <Texto>{rangoGuardia(g)}</Texto>
            <Texto chico>{nombrePaciente(g.id_paciente) || 'Sin paciente'} · {g.localidad || ''} · {g.tipo_guardia}</Texto>
            <Fila>
              <EtiquetaEstado estado={estadoGuardia(g, ahora)} />
              <Texto chico>{numeroCorto(horasDeGuardia(g))} hs · {g.id_pago ? 'pagada' : 'sin pagar'}</Texto>
            </Fila>
          </Tarjeta>
        </TouchableOpacity>
      ))}

      <ModalConfirmar
        visible={confirmar}
        titulo="Eliminar cuidador/a"
        mensaje={guardias.length ? 'Tiene guardias cargadas: se da de baja pero se conserva su historial y sus pagos.' : '¿Seguro? Se borra de todos los celulares.'}
        textoSi="Eliminar"
        alCerrar={() => setConfirmar(false)}
        alConfirmar={async () => { setConfirmar(false); await eliminar('cuidadores', c.id); navigation.goBack(); }}
      />
    </Pantalla>
  );
}
