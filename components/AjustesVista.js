// explicación del archivo: tarjeta de Configuración para elegir el tamaño de la letra y el modo claro u oscuro.
// Cada opción de tamaño se muestra escrita en ese tamaño, para ver cómo queda antes de elegirla.
import React, { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import { Tarjeta, Texto } from './ui';
import { MODOS, TAMANIOS, colores, espacio, guardarPreferencias, letra, preferencias } from './tema';

function Opcion({ elegida, alTocar, children, accesible }) {
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityState={{ selected: elegida }}
      accessibilityLabel={accesible}
      onPress={alTocar}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: espacio(12), paddingVertical: espacio(12), paddingHorizontal: 14, borderRadius: 10, marginBottom: espacio(10),
        backgroundColor: elegida ? colores.oscuro : colores.blanco, borderWidth: 1, borderColor: colores.oscuro
      }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: elegida ? colores.sobreOscuro : colores.acento, alignItems: 'center', justifyContent: 'center' }}>
        {elegida ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colores.sobreOscuro }} /> : null}
      </View>
      <View style={{ flex: 1 }}>{children(elegida ? colores.sobreOscuro : colores.texto)}</View>
    </TouchableOpacity>
  );
}

export default function AjustesVista() {
  const [aplicando, setAplicando] = useState(false);
  const cambiar = (cambios) => {
    if (aplicando) return;
    setAplicando(true);
    guardarPreferencias(cambios).finally(() => setAplicando(false));
  };

  return (
    <Tarjeta>
      <Texto negrita>Cómo se ve la app</Texto>
      <Texto chico estilo={{ marginBottom: 8 }}>
        Al tocar una opción, la app se vuelve a abrir sola para aplicarla en todas las pantallas (no se pierde nada de lo cargado).
      </Texto>

      <Texto estilo={{ marginBottom: 6 }}>Tamaño de la letra:</Texto>
      {TAMANIOS.map((t) => (
        <Opcion key={t.valor} elegida={preferencias.tamanio === t.valor} accesible={`Tamaño de letra ${t.texto}`}
          alTocar={() => preferencias.tamanio !== t.valor && cambiar({ tamanio: t.valor })}>
          {(color) => <Text style={{ color, fontSize: letra(15, t.escala) }}>{t.texto}</Text>}
        </Opcion>
      ))}

      <Texto estilo={{ marginTop: 8, marginBottom: 6 }}>Modo de colores:</Texto>
      {MODOS.map((m) => (
        <Opcion key={m.valor} elegida={preferencias.modo === m.valor} accesible={`Modo ${m.texto}`}
          alTocar={() => preferencias.modo !== m.valor && cambiar({ modo: m.valor })}>
          {(color) => <Text style={{ color }}>{m.texto}</Text>}
        </Opcion>
      ))}
      {aplicando ? <Texto chico estilo={{ marginTop: 4 }}>Aplicando…</Texto> : null}
    </Tarjeta>
  );
}
