// explicación del archivo: marco común de todas las pantallas: barra "BADANTE ADMIN", menú lateral e indicador de sincronización
import React, { useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { colores, fuenteTitulo, letra } from './tema';
import { useDatos } from '../context/DatosContext';

const SECCIONES = [
  ['Inicio', 'Inicio'],
  ['Cuidadores', 'Cuidadores'],
  ['Pacientes', 'Pacientes'],
  ['Pagos', 'Pagos'],
  ['Familias', 'Familias'],
  ['Informes', 'Informes'],
  ['Finanzas (plata de la agencia)', 'Finanzas'],
  ['Llegadas de cuidadoras', 'Llegadas'], // esta y la siguiente, solo si la app de cuidadoras está prendida en el servidor
  ['Cuentas de cuidadoras', 'Cuentas'],
  ['Configuración', 'Configuracion']
];

export function textoSync(sync) {
  if (!sync) return '';
  const pend = sync.pendientes ? ` · ${sync.pendientes} sin enviar` : '';
  switch (sync.fase) {
    case 'sincronizando': return `Sincronizando…${pend}`;
    case 'al-dia': return sync.pendientes ? `Cambios guardados${pend}` : 'Todo sincronizado';
    case 'sin-conexion': return `Sin conexión: todo queda guardado en el celular${pend}`;
    case 'sin-servidor': return `Solo en este celular${pend}`;
    case 'clave-incorrecta': return `El servidor no acepta la clave de la app${pend}`;
    case 'con-errores': return `Hay cambios con problemas${pend}`;
    default: return pend ? pend.slice(3) : '';
  }
}

const colorSync = (fase) => ({ 'al-dia': '#8FD69A', sincronizando: '#E6D27A', 'sin-conexion': '#E0A866', 'sin-servidor': '#C4C8C4', 'clave-incorrecta': '#E07A7A', 'con-errores': '#E07A7A' }[fase] || '#C4C8C4');

export default function Pantalla({ children, scroll = true, alRefrescar }) {
  const navegacion = useNavigation();
  const { sync, sincronizar, conCuentas } = useDatos();
  const [menu, setMenu] = useState(false);
  const [refrescando, setRefrescando] = useState(false);

  const refrescar = async () => {
    setRefrescando(true);
    try { await (alRefrescar ? alRefrescar() : sincronizar('manual')); } finally { setRefrescando(false); }
  };
  const ir = (destino) => {
    setMenu(false);
    navegacion.navigate(destino);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colores.encabezado }} edges={['top']}>
      <StatusBar barStyle="light-content" backgroundColor={colores.encabezado} />
      <View style={estilos.encabezado}>
        <TouchableOpacity onPress={() => navegacion.navigate('Inicio')} accessibilityLabel="Ir al inicio">
          <Text style={estilos.marca}>BADANTE ADMIN</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <TouchableOpacity onPress={() => navegacion.navigate('Configuracion')} accessibilityLabel={`Estado de sincronización: ${textoSync(sync)}`}>
            <View style={[estilos.punto, { backgroundColor: colorSync(sync?.fase) }]} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMenu(true)} accessibilityLabel="Abrir menú" style={estilos.hamburguesa}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={estilos.lineaMenu}>
                <View style={estilos.puntoMenu} />
                <View style={estilos.barraMenu} />
              </View>
            ))}
          </TouchableOpacity>
        </View>
      </View>
      <View style={{ flex: 1, backgroundColor: colores.fondo }}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
            keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={colores.acento} />}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, padding: 14 }}>{children}</View>
        )}
      </View>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={estilos.fondoMenu} onPress={() => setMenu(false)}>
          <Pressable style={estilos.menu} onPress={() => {}}>
            <Text style={[estilos.marca, { color: colores.sobreOscuro, marginBottom: 16 }]}>Menú</Text>
            {SECCIONES.filter(([, destino]) => !['Cuentas', 'Llegadas'].includes(destino) || conCuentas).map(([texto, destino]) => (
              <TouchableOpacity key={destino} onPress={() => ir(destino)} style={estilos.itemMenu}>
                <Text style={estilos.itemMenuTexto}>{texto}</Text>
              </TouchableOpacity>
            ))}
            <View style={{ flex: 1 }} />
            <TouchableOpacity onPress={() => { setMenu(false); sincronizar('manual'); }} style={estilos.itemMenu}>
              <Text style={[estilos.itemMenuTexto, { fontSize: letra(16) }]}>Sincronizar ahora</Text>
              <Text style={{ color: '#D7F5DA', fontSize: letra(14), marginTop: 2 }}>{textoSync(sync)}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  encabezado: { height: 64, backgroundColor: colores.encabezado, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  marca: { color: colores.sobreOscuro, fontSize: letra(22), letterSpacing: 0.5 },
  punto: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: '#0006' },
  hamburguesa: { paddingVertical: 6, paddingHorizontal: 2, gap: 4 },
  lineaMenu: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  puntoMenu: { width: 6, height: 6, borderRadius: 3, backgroundColor: colores.sobreOscuro },
  barraMenu: { width: 20, height: 5, borderRadius: 3, backgroundColor: colores.sobreOscuro },
  fondoMenu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', flexDirection: 'row', justifyContent: 'flex-end' },
  menu: { width: '72%', maxWidth: 320, backgroundColor: colores.encabezado, paddingTop: 54, paddingHorizontal: 18, paddingBottom: 30 },
  itemMenu: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colores.linea },
  itemMenuTexto: { color: colores.sobreOscuro, fontSize: letra(20), fontFamily: fuenteTitulo }
});
