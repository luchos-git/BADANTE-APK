// explicación del archivo: las guardias de un día con la hora y el lugar en que cada cuidadora marcó "Llegué" y "Me voy".
// Se lee del servidor al entrar. Lo último que se vio queda en el celular por si después no hay internet.
import React, { useCallback, useRef, useState } from 'react';
import { TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import LlegadaYSalida from '../components/LlegadaYSalida';
import { Boton, Fila, Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { colores, espacio, fuenteTitulo, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import * as baseLocal from '../services/baseLocal.js';
import { aDia, aFecha, fechaLarga, hoy, rangoGuardia } from '../services/calculos.js';
import { guardiasDelDia, leerLlegadas } from '../services/llegadas.js';

const mover = (dia, n) => { const f = aFecha(dia); f.setDate(f.getDate() + n); return aDia(f); };
const GUARDADO = 'llegadas_ultimo_dia';

export default function LlegadasScreen({ navigation }) {
  const { datos, nombreCuidador, nombrePaciente } = useDatos();
  const [dia, setDia] = useState(hoy());
  const [info, setInfo] = useState(null); // { dia, respuesta, leido }
  const [error, setError] = useState('');
  const pedido = useRef(0);

  const cargar = useCallback(async () => {
    const numero = ++pedido.current; // si se cambia de día rápido, vale solo el último pedido
    try {
      const nuevo = { dia, respuesta: await leerLlegadas(dia), leido: Date.now() };
      if (numero !== pedido.current) return;
      setInfo(nuevo);
      setError('');
      await baseLocal.escribirMeta(GUARDADO, JSON.stringify(nuevo));
    } catch (e) {
      if (numero !== pedido.current) return;
      const guardado = await baseLocal.leerMeta(GUARDADO, 'null').then(JSON.parse).catch(() => null);
      if (guardado?.dia === dia) {
        const f = new Date(guardado.leido);
        setInfo(guardado);
        setError(`Sin internet. Esto es lo que se vio el ${fechaLarga(aDia(f))} a las ${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}.`);
      } else {
        setError(e.sinConexion ? 'Para ver las llegadas hace falta internet. Deslizá hacia abajo para probar de nuevo.' : e.message);
      }
    }
  }, [dia]);
  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  const lista = guardiasDelDia(datos.guardias, dia);
  const respuesta = info?.dia === dia ? info.respuesta : null;
  const leido = respuesta ? new Date(info.leido) : null;
  return (
    <Pantalla alRefrescar={cargar}>
      <Titulo>Llegadas</Titulo>
      <Fila estilo={{ marginBottom: espacio(12), flexWrap: 'nowrap' }}>
        <Boton texto="Antes" accesible="Día anterior" variante="claro" chico alTocar={() => setDia(mover(dia, -1))} />
        <Text style={{ flex: 1, textAlign: 'center', fontFamily: fuenteTitulo, fontSize: letra(18), color: colores.texto }}>{dia === hoy() ? 'Hoy, ' : ''}{fechaLarga(dia)}</Text>
        <Boton texto="Después" accesible="Día siguiente" variante="claro" chico alTocar={() => setDia(mover(dia, 1))} />
      </Fila>
      {error ? <Text style={{ color: colores.rojo, fontSize: letra(15), marginBottom: espacio(10) }}>{error}</Text> : null}
      {!respuesta && !error ? <Vacio texto="Buscando las llegadas…" /> : null}
      {respuesta && !lista.length ? <Vacio texto="No hay guardias este día." /> : null}
      {respuesta ? lista.map((g) => (
        <Tarjeta key={g.id}>
          <TouchableOpacity onPress={() => navigation.navigate('Guardia', { id: g.id })} accessibilityRole="button">
            <Text style={{ fontFamily: fuenteTitulo, fontSize: letra(18), color: colores.texto }}>{nombreCuidador(g.id_cuidador)}</Text>
            <Texto chico>{rangoGuardia(g)}{g.id_paciente ? ` · con ${nombrePaciente(g.id_paciente)}` : ''}</Texto>
          </TouchableOpacity>
          <LlegadaYSalida guardia={g} paciente={datos.todosPacientes.find((p) => p.id === g.id_paciente)} respuesta={respuesta} ahora={leido} />
        </Tarjeta>
      )) : null}
    </Pantalla>
  );
}
