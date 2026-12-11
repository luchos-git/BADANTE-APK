// explicación del archivo: elige fecha y hora como en el diseño del perfil: [Nov] [20] hs: [20]
// Se usan campos simples (no el calendario del sistema) para que funcione igual en Android, iPhone y web.
import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { Selector, estilos } from './ui';
import { colores } from './tema';
import { MESES_CORTOS, aFecha, aTexto, capitalizar } from '../services/calculos.js';

const dos = (n) => String(n).padStart(2, '0');

export default function SelectorFechaHora({ etiqueta, valor, alCambiar, permitirVacio = false }) {
  const f = aFecha(valor);
  const ahora = new Date();
  const base = f || new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours(), 0);
  const actualizar = (cambios) => {
    const anio = cambios.anio ?? base.getFullYear();
    const mes = cambios.mes ?? base.getMonth();
    const ultimo = new Date(anio, mes + 1, 0).getDate();
    const dia = Math.min(Math.max(1, cambios.dia ?? base.getDate()), ultimo);
    const hora = Math.min(Math.max(0, cambios.hora ?? base.getHours()), 23);
    const minuto = Math.min(Math.max(0, cambios.minuto ?? base.getMinutes()), 59);
    alCambiar(aTexto(new Date(anio, mes, dia, hora, minuto)));
  };
  const numero = (texto) => Number(String(texto).replace(/\D/g, '') || 0);
  // Mes y año en un solo selector ("dic 26"): desde un año atrás hasta tres meses adelante.
  const meses = [];
  for (let i = -12; i <= 3; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth() + i, 1);
    meses.push({ valor: `${d.getFullYear()}-${d.getMonth()}`, texto: `${capitalizar(MESES_CORTOS[d.getMonth()])} ${String(d.getFullYear()).slice(2)}` });
  }
  const actual = `${base.getFullYear()}-${base.getMonth()}`;
  if (!meses.some((m) => m.valor === actual)) meses.unshift({ valor: actual, texto: `${capitalizar(MESES_CORTOS[base.getMonth()])} ${String(base.getFullYear()).slice(2)}` });
  return (
    <View style={{ marginBottom: 10 }}>
      {etiqueta ? <Text style={[estilos.etiquetaCampo, { fontSize: 15 }]}>{etiqueta}</Text> : null}
      {!f && permitirVacio ? (
        <Text onPress={() => actualizar({})} style={{ color: colores.oscuro, textDecorationLine: 'underline', marginBottom: 4 }}>
          Sin cargar (tocar para poner ahora)
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', opacity: !f && permitirVacio ? 0.5 : 1 }}>
        <Selector
          valor={actual}
          opciones={meses}
          alCambiar={(v) => { if (!v) return; const [anio, mes] = v.split('-').map(Number); actualizar({ anio, mes }); }}
          vacio={false}
          estilo={{ width: 92, marginBottom: 0 }}
          etiqueta=""
        />
        <TextInput
          accessibilityLabel="Día"
          keyboardType="number-pad"
          maxLength={2}
          value={dos(base.getDate())}
          onChangeText={(t) => actualizar({ dia: numero(t) || 1 })}
          style={[estilos.campo, { width: 46, textAlign: 'center' }]}
        />
        <Text style={{ fontSize: 15, color: colores.texto }}>hs:</Text>
        <TextInput
          accessibilityLabel="Hora"
          keyboardType="number-pad"
          maxLength={2}
          value={dos(base.getHours())}
          onChangeText={(t) => actualizar({ hora: numero(t) })}
          style={[estilos.campo, { width: 46, textAlign: 'center' }]}
        />
        <Text style={{ fontSize: 15 }}>:</Text>
        <TextInput
          accessibilityLabel="Minutos"
          keyboardType="number-pad"
          maxLength={2}
          value={dos(base.getMinutes())}
          onChangeText={(t) => actualizar({ minuto: numero(t) })}
          style={[estilos.campo, { width: 46, textAlign: 'center' }]}
        />
        {permitirVacio && f ? <Text onPress={() => alCambiar(null)} style={{ color: colores.rojo, marginLeft: 4 }}>Quitar</Text> : null}
      </View>
    </View>
  );
}
