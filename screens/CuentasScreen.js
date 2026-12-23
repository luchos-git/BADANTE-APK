// explicación del archivo: cuentas de la app de cuidadoras: quién tiene, en qué celular, y los últimos avisos de seguridad.
// Los datos se leen del servidor cada vez que se entra (acá siempre hace falta internet).
import React, { useCallback, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import CuentaCuidadora from '../components/CuentaCuidadora';
import { Tarjeta, Texto, Titulo, Vacio } from '../components/ui';
import { colores, espacio, fuenteTitulo, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { cuando, leerCuentas, textoEstado } from '../services/cuentas.js';

export default function CuentasScreen() {
  const { datos } = useDatos();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [abierta, setAbierta] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setInfo(await leerCuentas());
      setError('');
    } catch (e) {
      setError(e.sinConexion ? 'Para ver las cuentas hace falta internet. Deslizá hacia abajo para probar de nuevo.' : e.message);
    }
  }, []);
  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  const cuentaDe = (id) => info?.cuentas.find((c) => c.id_cuidador === id);
  return (
    <Pantalla alRefrescar={cargar}>
      <Titulo>Cuentas de cuidadoras</Titulo>
      <Texto chico estilo={{ marginBottom: espacio(12) }}>
        Cada cuidadora entra una sola vez a su app, con el código que le das y un PIN que elige ella. Su celular queda registrado y no puede usar otra cuenta.
      </Texto>
      {error ? <Text style={{ color: colores.rojo, fontSize: letra(15), marginBottom: espacio(10) }}>{error}</Text> : null}
      {!info && !error ? <Vacio texto="Buscando las cuentas…" /> : null}
      {info && !datos.cuidadores.length ? <Vacio texto="Todavía no hay cuidadoras cargadas." /> : null}

      {info ? datos.cuidadores.map((c) => {
        const cuenta = cuentaDe(c.id);
        const visible = abierta === c.id;
        return (
          <Tarjeta key={c.id}>
            <TouchableOpacity onPress={() => setAbierta(visible ? null : c.id)} accessibilityRole="button" accessibilityState={{ expanded: visible }}>
              <Text style={{ fontFamily: fuenteTitulo, fontSize: letra(18), color: colores.texto }}>{c.nombre_completo}</Text>
              {visible ? null : (
                <Text style={{ fontSize: letra(15), color: cuenta?.estado === 'bloqueada' ? colores.rojo : colores.acento, marginTop: 2 }}>{textoEstado(cuenta)} · tocá para ver</Text>
              )}
            </TouchableOpacity>
            {visible ? <View style={{ marginTop: espacio(8) }}><CuentaCuidadora cuidador={c} cuenta={cuenta} alCambiar={cargar} /></View> : null}
          </Tarjeta>
        );
      }) : null}

      {info ? (
        <>
          <Titulo>Avisos de seguridad</Titulo>
          <Tarjeta>
            {info.historial.length ? info.historial.map((a) => (
              <View key={a.id} style={{ borderLeftWidth: 5, borderLeftColor: a.gravedad === 'bloqueo' ? colores.rojo : colores.linea, paddingLeft: espacio(10), marginBottom: espacio(12) }}>
                <Texto negrita>{a.cuidadora || 'Alguien sin cuenta'}{a.gravedad === 'bloqueo' ? ' (se bloqueó)' : ''}</Texto>
                <Texto chico>{cuando(a.fecha)}{a.dispositivo ? ` · ${a.dispositivo}` : ''}</Texto>
                <Texto chico>{a.texto}</Texto>
              </View>
            )) : <Texto chico>No hubo nada sospechoso.</Texto>}
          </Tarjeta>
        </>
      ) : null}
    </Pantalla>
  );
}
