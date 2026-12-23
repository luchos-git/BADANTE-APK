// explicación del archivo: archivo principal de la app: conecta los datos, la navegación y las pantallas
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from './components/TextoBase';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { DatosProvider, useDatos } from './context/DatosContext';
import { colores, modoOscuro } from './components/tema';
import { alTocarAviso } from './services/avisos.js';

import InicioScreen from './screens/InicioScreen';
import CuidadoresScreen from './screens/CuidadoresScreen';
import CuidadorScreen from './screens/CuidadorScreen';
import PacientesScreen from './screens/PacientesScreen';
import PacienteScreen from './screens/PacienteScreen';
import LlamadaScreen from './screens/LlamadaScreen';
import FamiliasScreen from './screens/FamiliasScreen';
import FamiliaScreen from './screens/FamiliaScreen';
import PagosScreen from './screens/PagosScreen';
import GuardiaScreen from './screens/GuardiaScreen';
import PagoScreen from './screens/PagoScreen';
import InformesScreen from './screens/InformesScreen';
import InformeScreen from './screens/InformeScreen';
import ConfiguracionScreen from './screens/ConfiguracionScreen';
import DocumentoScreen from './screens/DocumentoScreen';
import FeriadosScreen from './screens/FeriadosScreen';
import FinanzasScreen from './screens/FinanzasScreen';
import CuentasScreen from './screens/CuentasScreen';
import ComprobanteScreen from './screens/ComprobanteScreen';
import LlegadasScreen from './screens/LlegadasScreen';
import AvisoSeguridad from './components/AvisoSeguridad';

const Pila = createNativeStackNavigator();
// Fondo de la navegación del mismo color que las pantallas (así no se ve un destello blanco en modo oscuro).
const base = modoOscuro ? DarkTheme : DefaultTheme;
const temaNavegacion = { ...base, colors: { ...base.colors, background: colores.fondo, card: colores.encabezado, text: colores.texto } };
const navegacion = createNavigationContainerRef();

function Rutas() {
  const { listo, errorInicio } = useDatos();

  // Tocar un aviso de pagos abre la pantalla Pagos.
  useEffect(() => {
    const sub = alTocarAviso((datos) => {
      if (datos?.pantalla && navegacion.isReady()) navegacion.navigate(datos.pantalla);
    });
    return () => sub.remove();
  }, []);

  if (!listo) {
    return (
      <View style={{ flex: 1, backgroundColor: colores.fondo, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {errorInicio ? (
          <Text style={{ color: colores.texto, textAlign: 'center' }}>No se pudo abrir la base del celular: {errorInicio}</Text>
        ) : (
          <ActivityIndicator size="large" color={colores.acento} />
        )}
      </View>
    );
  }

  // No hay ingreso ni cuentas: la app es compartida y abre directo en el Inicio, con o sin internet.
  return (
    <NavigationContainer ref={navegacion} theme={temaNavegacion}>
      <Pila.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
            <Pila.Screen name="Inicio" component={InicioScreen} />
            <Pila.Screen name="Cuidadores" component={CuidadoresScreen} />
            <Pila.Screen name="Cuidador" component={CuidadorScreen} />
            <Pila.Screen name="Pacientes" component={PacientesScreen} />
            <Pila.Screen name="Paciente" component={PacienteScreen} />
            <Pila.Screen name="Llamada" component={LlamadaScreen} options={{ animation: 'fade' }} />
            <Pila.Screen name="Familias" component={FamiliasScreen} />
            <Pila.Screen name="Familia" component={FamiliaScreen} />
            <Pila.Screen name="Pagos" component={PagosScreen} />
            <Pila.Screen name="Guardia" component={GuardiaScreen} />
            <Pila.Screen name="Pago" component={PagoScreen} />
            <Pila.Screen name="Informes" component={InformesScreen} />
            <Pila.Screen name="Informe" component={InformeScreen} />
            <Pila.Screen name="Configuracion" component={ConfiguracionScreen} />
            <Pila.Screen name="Documento" component={DocumentoScreen} />
            <Pila.Screen name="Feriados" component={FeriadosScreen} />
            <Pila.Screen name="Finanzas" component={FinanzasScreen} />
            <Pila.Screen name="Cuentas" component={CuentasScreen} />
            <Pila.Screen name="Comprobante" component={ComprobanteScreen} />
            <Pila.Screen name="Llegadas" component={LlegadasScreen} />
      </Pila.Navigator>
      <AvisoSeguridad />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <DatosProvider>
        <StatusBar style="light" />
        <Rutas />
      </DatosProvider>
    </SafeAreaProvider>
  );
}
