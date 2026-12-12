// explicación del archivo: piezas visuales que se repiten en todas las pantallas (botones, campos, tarjetas, selectores)
import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import { colores, espacio, estilosEstado, fuenteTitulo, letra } from './tema';

// Título con línea debajo ("Cuidadores", "Pacientes"...)
export function Titulo({ children, recuadro = false }) {
  if (recuadro) {
    return (
      <View style={estilos.tituloRecuadro}>
        <Text style={[estilos.titulo, { textAlign: 'center', fontSize: letra(26) }]}>{children}</Text>
        <View style={[estilos.subrayado, { width: '92%', alignSelf: 'center' }]} />
      </View>
    );
  }
  return (
    <View style={{ marginBottom: espacio(12), marginTop: 4 }}>
      <Text style={estilos.titulo}>{children}</Text>
      <View style={estilos.subrayado} />
    </View>
  );
}

export function Boton({ texto, alTocar, variante = 'oscuro', chico = false, grande = false, desactivado = false, estilo, accesible }) {
  const v = {
    oscuro: { fondo: colores.oscuro, texto: colores.sobreOscuro },
    claro: { fondo: colores.blanco, texto: colores.acento },
    rojo: { fondo: colores.rojo, texto: colores.sobreOscuro },
    azul: { fondo: colores.azul, texto: colores.sobreOscuro }
  }[variante];
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accesible || texto}
      disabled={desactivado}
      onPress={alTocar}
      style={[estilos.boton, chico && estilos.botonChico, grande && estilos.botonGrande, { backgroundColor: v.fondo, opacity: desactivado ? 0.5 : 1 }, estilo]}
    >
      <Text style={[estilos.botonTexto, chico && { fontSize: letra(14) }, grande && { fontSize: letra(20) }, { color: v.texto }]}>{texto}</Text>
    </TouchableOpacity>
  );
}

export function Tarjeta({ children, estilo }) {
  return <View style={[estilos.tarjeta, estilo]}>{children}</View>;
}

export function EtiquetaEstado({ estado }) {
  const e = estilosEstado[estado] || estilosEstado.disponible;
  return (
    <View style={[estilos.etiqueta, { backgroundColor: e.fondo }]}>
      <Text style={{ color: e.texto, fontFamily: fuenteTitulo, fontSize: letra(14) }}>{e.etiqueta}</Text>
    </View>
  );
}

export function Campo({ etiqueta, valor, alCambiar, teclado = 'default', multilinea = false, placeholder, editable = true, estilo, maximo, autoCapitalize, secreto = false }) {
  return (
    <View style={[{ marginBottom: espacio(14) }, estilo]}>
      {etiqueta ? <Text style={estilos.etiquetaCampo}>{etiqueta}</Text> : null}
      <TextInput
        value={valor === null || valor === undefined ? '' : String(valor)}
        onChangeText={alCambiar}
        keyboardType={teclado}
        multiline={multilinea}
        placeholder={placeholder}
        placeholderTextColor={colores.placeholder}
        editable={editable}
        maxLength={maximo}
        autoCapitalize={autoCapitalize}
        secureTextEntry={secreto}
        accessibilityLabel={etiqueta || placeholder}
        style={[estilos.campo, multilinea && estilos.campoMultilinea, !editable && estilos.campoSoloLectura]}
      />
    </View>
  );
}

// Lista desplegable. "opciones" puede ser ['A', 'B'] o [{ valor, texto }].
// Con permitirNuevo se puede escribir un valor que no está en la lista (por ejemplo, una localidad nueva).
export function Selector({ etiqueta, valor, opciones = [], alCambiar, placeholder = 'Elegir', permitirNuevo = false, editable = true, estilo, vacio = true }) {
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState('');
  const lista = opciones.map((o) => (typeof o === 'object' ? o : { valor: o, texto: o }));
  const elegida = lista.find((o) => o.valor === valor);
  const textoMostrado = elegida ? elegida.texto : valor || '';
  return (
    <View style={[{ marginBottom: espacio(14) }, estilo]}>
      {etiqueta ? <Text style={estilos.etiquetaCampo}>{etiqueta}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta || placeholder}: ${textoMostrado || 'sin elegir'}`}
        onPress={() => editable && setAbierto(true)}
        style={[estilos.campo, estilos.selector, !editable && estilos.campoSoloLectura]}
      >
        <Text numberOfLines={1} style={{ flex: 1, color: textoMostrado ? colores.texto : colores.placeholder, fontSize: letra(15) }}>{textoMostrado || placeholder}</Text>
        {editable ? <Text style={{ fontSize: letra(15), color: colores.texto }}>v</Text> : null}
      </Pressable>
      <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
        <Pressable style={estilos.fondoModal} onPress={() => setAbierto(false)}>
          <Pressable style={estilos.cajaModal} onPress={() => {}}>
            <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: espacio(10) }]}>{etiqueta || placeholder}</Text>
            {permitirNuevo ? (
              <View style={{ flexDirection: 'row', gap: espacio(8), marginBottom: espacio(10) }}>
                <TextInput value={nuevo} onChangeText={setNuevo} placeholder="Escribir otro…" placeholderTextColor={colores.placeholder} style={[estilos.campo, { flex: 1 }]} />
                <Boton texto="Usar" chico alTocar={() => { if (nuevo.trim()) { alCambiar(nuevo.trim()); setNuevo(''); setAbierto(false); } }} />
              </View>
            ) : null}
            <FlatList
              data={vacio ? [{ valor: null, texto: '— Ninguno —' }, ...lista] : lista}
              keyExtractor={(o, i) => `${o.valor}-${i}`}
              style={{ maxHeight: 360 }}
              renderItem={({ item }) => (
                <TouchableOpacity style={estilos.opcion} onPress={() => { alCambiar(item.valor); setAbierto(false); }}>
                  <Text style={{ fontSize: letra(16), color: item.valor === valor ? colores.acento : colores.texto, fontWeight: item.valor === valor ? '700' : '400' }}>{item.texto}</Text>
                </TouchableOpacity>
              )}
            />
            <Boton texto="Cerrar" variante="claro" alTocar={() => setAbierto(false)} estilo={{ marginTop: 8, borderWidth: 1, borderColor: colores.oscuro }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function BarraBusqueda({ valor, alCambiar, placeholder }) {
  return (
    <View style={estilos.busqueda}>
      <TextInput
        value={valor}
        onChangeText={alCambiar}
        placeholder={placeholder}
        placeholderTextColor={colores.placeholder}
        style={estilos.busquedaCampo}
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      <View style={estilos.busquedaBoton} accessibilityElementsHidden>
        {/* lupa dibujada con dos vistas para no depender de una fuente de íconos */}
        <View style={estilos.lupaCirculo} />
        <View style={estilos.lupaMango} />
      </View>
    </View>
  );
}

export function Chip({ texto, alQuitar }) {
  return (
    <TouchableOpacity onPress={alQuitar} style={estilos.chip} accessibilityLabel={`Quitar filtro ${texto}`}>
      <Text style={estilos.chipTexto}>{alQuitar ? 'X  ' : ''}{texto}</Text>
    </TouchableOpacity>
  );
}

export function Fila({ children, estilo, separar = true }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espacio(10), rowGap: espacio(10), justifyContent: separar ? 'space-between' : 'flex-start' }, estilo]}>{children}</View>;
}

export function Texto({ children, estilo, chico = false, negrita = false, serif = true, numberOfLines }) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: colores.texto, fontFamily: serif ? fuenteTitulo : undefined, fontSize: chico ? letra(14) : letra(15), fontWeight: negrita ? '700' : '400' }, estilo]}>
      {children}
    </Text>
  );
}

export function Vacio({ texto }) {
  return <Text style={{ color: colores.texto, textAlign: 'center', marginVertical: 24, fontSize: letra(15) }}>{texto}</Text>;
}

// Ventana para escribir notas (botón "Notas" de Pagos e Informes).
export function ModalTexto({ visible, titulo, valor, alGuardar, alCerrar }) {
  const [texto, setTexto] = useState(valor || '');
  React.useEffect(() => { if (visible) setTexto(valor || ''); }, [visible, valor]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={alCerrar}>
      <View style={estilos.fondoModal}>
        <View style={estilos.cajaModal}>
          <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: espacio(10) }]}>{titulo}</Text>
          <TextInput value={texto} onChangeText={setTexto} multiline style={[estilos.campo, estilos.campoMultilinea, { minHeight: 140 }]} placeholder="Escribí acá…" placeholderTextColor={colores.placeholder} />
          <Fila estilo={{ marginTop: 10 }}>
            <Boton texto="Cancelar" variante="rojo" alTocar={alCerrar} />
            <Boton texto="Guardar" alTocar={() => alGuardar(texto)} />
          </Fila>
        </View>
      </View>
    </Modal>
  );
}

// Pregunta de confirmación (en vez de Alert, que no funciona igual en la versión web).
export function ModalConfirmar({ visible, titulo, mensaje, textoSi = 'Sí', alConfirmar, alCerrar, peligro = true }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={alCerrar}>
      <View style={estilos.fondoModal}>
        <View style={estilos.cajaModal}>
          <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: espacio(10) }]}>{titulo}</Text>
          {mensaje ? <Text style={{ fontSize: letra(15), color: colores.texto, marginBottom: espacio(16) }}>{mensaje}</Text> : null}
          <Fila>
            <Boton texto="Cancelar" variante="claro" alTocar={alCerrar} estilo={{ borderWidth: 1, borderColor: colores.oscuro }} />
            <Boton texto={textoSi} variante={peligro ? 'rojo' : 'oscuro'} alTocar={alConfirmar} />
          </Fila>
        </View>
      </View>
    </Modal>
  );
}

export const estilos = StyleSheet.create({
  titulo: { fontFamily: fuenteTitulo, fontSize: letra(24), color: colores.texto },
  subrayado: { height: 2, backgroundColor: colores.oscuro, width: 150, marginTop: 2 },
  tituloRecuadro: { backgroundColor: colores.blanco, borderRadius: 12, paddingVertical: 10, marginBottom: espacio(16) },
  boton: { backgroundColor: colores.oscuro, borderRadius: 10, paddingVertical: espacio(11), paddingHorizontal: espacio(16), alignItems: 'center', justifyContent: 'center' },
  botonChico: { paddingVertical: espacio(8), paddingHorizontal: espacio(12), borderRadius: 8 },
  botonGrande: { paddingVertical: espacio(14), paddingHorizontal: espacio(22) },
  botonTexto: { color: colores.sobreOscuro, fontSize: letra(15), fontFamily: fuenteTitulo },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: 12, padding: espacio(16), marginBottom: espacio(16) },
  etiqueta: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start' },
  etiquetaCampo: { fontSize: letra(14), color: colores.texto, marginBottom: espacio(6) },
  campo: { backgroundColor: colores.blanco, borderRadius: 10, paddingHorizontal: 12, paddingVertical: espacio(10), fontSize: letra(15), color: colores.texto, minHeight: espacio(44) },
  campoMultilinea: { minHeight: 90, textAlignVertical: 'top' },
  campoSoloLectura: { backgroundColor: colores.soloLectura },
  selector: { flexDirection: 'row', alignItems: 'center' },
  fondoModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  cajaModal: { backgroundColor: colores.tarjeta, borderRadius: 14, padding: espacio(18), maxHeight: '90%' },
  opcion: { backgroundColor: colores.blanco, borderRadius: 8, padding: espacio(14), marginBottom: espacio(8) },
  busqueda: { flexDirection: 'row', alignItems: 'center', gap: espacio(10), marginBottom: espacio(10) },
  busquedaCampo: { flex: 1, backgroundColor: colores.blanco, borderRadius: 14, paddingHorizontal: 12, paddingVertical: espacio(9), fontSize: letra(15), color: colores.texto, minWidth: 0 },
  busquedaBoton: { backgroundColor: colores.azul, borderRadius: 14, width: 54, height: 34, alignItems: 'center', justifyContent: 'center' },
  lupaCirculo: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: colores.sobreOscuro, marginLeft: -4, marginTop: -4 },
  lupaMango: { width: 3, height: 9, backgroundColor: colores.sobreOscuro, position: 'absolute', transform: [{ rotate: '-45deg' }], left: 31, top: 19 },
  chip: { backgroundColor: colores.oscuro, borderRadius: 12, paddingHorizontal: espacio(12), paddingVertical: espacio(6), marginRight: espacio(8), marginBottom: espacio(8) },
  chipTexto: { color: colores.sobreOscuro, fontSize: letra(14), fontFamily: fuenteTitulo }
});
