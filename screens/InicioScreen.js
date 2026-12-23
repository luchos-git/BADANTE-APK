// explicación del archivo: pantalla principal (menú con Cuidadores, Pacientes, Pagos, Familias, Finanzas e Informes)
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla, { textoSync } from '../components/Pantalla';
import { colores, fuenteTitulo, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { dinero, estadoGuardia } from '../services/calculos.js';
import { aplicarActualizacion, useActualizacion } from '../services/actualizaciones.js';

export default function InicioScreen({ navigation }) {
  const { pendientes, datos, sync, ahora, conCuentas } = useDatos();
  const actualizacion = useActualizacion();
  const activas = datos.guardias.filter((g) => estadoGuardia(g, ahora) === 'activa').length;

  const Enlace = ({ texto, destino }) => (
    <TouchableOpacity onPress={() => navigation.navigate(destino)} style={estilos.enlace} accessibilityRole="button">
      <Text style={estilos.enlaceTexto}>{texto}</Text>
      <View style={estilos.linea} />
    </TouchableOpacity>
  );

  return (
    <Pantalla>
      {actualizacion.fase === 'lista' ? (
        <TouchableOpacity style={[estilos.aviso, { borderLeftColor: colores.azul }]} onPress={aplicarActualizacion} accessibilityRole="button">
          <Text style={estilos.avisoTitulo}>Actualización lista</Text>
          <Text style={estilos.avisoTexto}>{actualizacion.mensaje}</Text>
        </TouchableOpacity>
      ) : null}
      {pendientes.cantidad ? (
        <TouchableOpacity style={estilos.aviso} onPress={() => navigation.navigate('Pagos', { pestania: 'pagar' })}>
          <Text style={estilos.avisoTitulo}>Pagos a realizar</Text>
          <Text style={estilos.avisoTexto}>
            {dinero(pendientes.total)} para {pendientes.cantidad} {pendientes.cantidad === 1 ? 'cuidador/a' : 'cuidadores'}. Tocá para pagar.
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={{ marginTop: 6 }}>
        <Enlace texto="Cuidadores" destino="Cuidadores" />
        <Enlace texto="Pacientes" destino="Pacientes" />
        {conCuentas ? <Enlace texto="Llegadas" destino="Llegadas" /> : null}
        <Enlace texto="Pagos" destino="Pagos" />
        <Enlace texto="Familias" destino="Familias" />
        <Enlace texto="Finanzas" destino="Finanzas" />
      </View>

      <TouchableOpacity onPress={() => navigation.navigate('Informes')} style={estilos.informes} accessibilityRole="button">
        <Text style={[estilos.enlaceTexto, { textAlign: 'center', fontSize: letra(28) }]}>Informes</Text>
        <View style={[estilos.linea, { width: '100%' }]} />
      </TouchableOpacity>

      <View style={estilos.resumen}>
        <Text style={estilos.resumenTexto}>{activas} guardia(s) en curso · {datos.cuidadores.length} cuidadores · {datos.pacientes.length} pacientes</Text>
        <Text style={[estilos.resumenTexto, { opacity: 0.85 }]} onPress={() => navigation.navigate('Configuracion')}>
          {textoSync(sync)}
        </Text>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  enlace: { paddingVertical: 12, paddingHorizontal: 12 },
  enlaceTexto: { fontFamily: fuenteTitulo, fontSize: letra(26), color: colores.texto },
  linea: { height: 3, backgroundColor: colores.oscuro, width: '100%', marginTop: 2 },
  informes: { backgroundColor: colores.blanco, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, marginTop: 18 },
  aviso: { backgroundColor: colores.aviso, borderRadius: 12, padding: 12, marginBottom: 8, borderLeftWidth: 6, borderLeftColor: colores.rojo },
  avisoTitulo: { fontFamily: fuenteTitulo, fontSize: letra(18), color: colores.texto },
  avisoTexto: { fontSize: letra(14), color: colores.texto, marginTop: 2 },
  resumen: { marginTop: 24, gap: 4 },
  resumenTexto: { color: colores.texto, fontSize: letra(14), textAlign: 'center' }
});
