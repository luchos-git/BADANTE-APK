// explicación del archivo: los dos renglones "Llegada" y "Salida" de una guardia, con el enlace para ver el lugar en el mapa
import React from 'react';
import { Linking, View } from 'react-native';
import { Text } from './TextoBase';
import { Texto } from './ui';
import { colores, espacio, letra } from './tema';
import { mapaDelPunto, mapaHastaElDomicilio, renglonesDe } from '../services/llegadas.js';

const COLOR = { bien: 'estadoActiva', mal: 'rojo', neutro: 'gris' };
const Enlace = ({ texto, url }) => (
  <Text accessibilityRole="link" onPress={() => Linking.openURL(url)} style={{ color: colores.azul, fontSize: letra(15), paddingVertical: espacio(6), textDecorationLine: 'underline' }}>{texto}</Text>
);

export default function LlegadaYSalida({ guardia, paciente, respuesta, ahora }) {
  return (
    <View style={{ gap: espacio(8), marginTop: espacio(8) }}>
      {renglonesDe(guardia, respuesta, ahora).map((r) => (
        <View key={r.texto} style={{ borderLeftWidth: 5, borderLeftColor: colores[COLOR[r.tono]], paddingLeft: espacio(10) }}>
          <Texto negrita>{r.texto}</Texto>
          {r.lugar ? <Texto chico>{r.lugar}</Texto> : null}
          {r.avisos.map((a) => <Text key={a} style={{ color: r.tono === 'mal' ? colores.rojo : colores.texto, fontSize: letra(14) }}>{a}</Text>)}
          {r.punto ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio(18) }}>
              <Enlace texto="Ver dónde estaba" url={mapaDelPunto(r.punto)} />
              {mapaHastaElDomicilio(r.punto, paciente) ? <Enlace texto="Distancia al domicilio" url={mapaHastaElDomicilio(r.punto, paciente)} /> : null}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}
