// explicación del archivo: cómo está el pago de una guardia terminada: pendiente (con el botón para pagarla) o pagada (medio, día y quién pagó)
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Text } from './TextoBase';
import { Boton, Fila, Texto } from './ui';
import { colores, espacio, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { dinero, fechaLarga, guardiaParaPagar, importeDeGuardia, textoMedio } from '../services/calculos.js';

export default function PagoDeGuardia({ guardia: g, estilo }) {
  const { datos, ahora } = useDatos();
  const navegacion = useNavigation();
  const pago = g.id_pago ? datos.pagos.find((p) => p.id === g.id_pago) : null;
  const caja = [{ backgroundColor: colores.blanco, borderRadius: 10, padding: espacio(10), marginTop: espacio(8) }, estilo];
  if (pago) {
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityHint="Abre el pago" style={caja} onPress={() => navegacion.navigate('Pago', { id: pago.id })}>
        <Text style={{ color: colores.estadoActiva, fontWeight: '700', fontSize: letra(15) }}>Pagada: {dinero(importeDeGuardia(g))}</Text>
        <Texto chico>{[textoMedio(pago.medio), `el ${fechaLarga(pago.fecha)}`, pago.pagado_por ? `por ${pago.pagado_por}` : null].filter(Boolean).join(' · ')} · tocá para ver</Texto>
      </TouchableOpacity>
    );
  }
  if (!guardiaParaPagar(g, ahora)) return null;
  return (
    <View style={caja}>
      <Fila>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: colores.rojo, fontWeight: '700', fontSize: letra(15) }}>Pago pendiente</Text>
          <Texto>{dinero(importeDeGuardia(g))}</Texto>
        </View>
        <Boton texto="Pagar" chico alTocar={() => navegacion.navigate('Pago', { id_cuidador: g.id_cuidador, id_guardia: g.id })} />
      </Fila>
    </View>
  );
}
