// explicación del archivo: ingreso de la directora (solo la primera vez; después la app abre directo, aun sin internet)
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Text } from '../components/TextoBase';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Boton, Campo, Tarjeta, Titulo } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';

export default function LoginScreen() {
  const { ingresar, usarSinCuenta, sesion } = useDatos();
  const navegacion = useNavigation();
  const [servidor, setServidor] = useState(sesion.servidor);
  const [email, setEmail] = useState(sesion.email || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [esperando, setEsperando] = useState(false);
  const [verAvanzado, setVerAvanzado] = useState(false);

  const entrar = async () => {
    setError('');
    if (!email.trim() || !password) { setError('Escribí tu correo y tu contraseña.'); return; }
    setEsperando(true);
    try {
      await ingresar({ servidor, email, password });
      if (navegacion.canGoBack()) navegacion.goBack();
    } catch (e) {
      setError(e.message);
    } finally {
      setEsperando(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colores.encabezado }}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colores.fondo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ height: 64, backgroundColor: colores.encabezado, justifyContent: 'center', paddingHorizontal: 14 }}>
          <Text style={{ color: colores.blanco, fontSize: letra(22) }}>BADANTE ADMIN</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
          <Titulo recuadro>Ingresar</Titulo>
          <Tarjeta>
            <Text style={{ marginBottom: 10, color: colores.texto }}>
              Ingresá una sola vez con tu cuenta de directora. Después la app abre directo y funciona aunque no haya internet:
              los cambios se guardan en el celular y se sincronizan solos.
            </Text>
            <Campo etiqueta="Correo" valor={email} alCambiar={setEmail} teclado="email-address" autoCapitalize="none" />
            <Campo etiqueta="Contraseña" valor={password} alCambiar={setPassword} autoCapitalize="none" secreto />
            {verAvanzado ? (
              <Campo etiqueta="Servidor" valor={servidor} alCambiar={setServidor} autoCapitalize="none" teclado="url" />
            ) : (
              <Text onPress={() => setVerAvanzado(true)} style={{ color: colores.oscuro, textDecorationLine: 'underline', marginBottom: 10 }}>Cambiar servidor</Text>
            )}
            {esperando ? <Text style={{ marginBottom: 8, color: colores.texto }}>Conectando… si el servidor estaba dormido puede tardar hasta un minuto.</Text> : null}
            {error ? <Text style={{ marginBottom: 8, color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6 }}>{error}</Text> : null}
            <Boton texto={esperando ? 'Ingresando…' : 'Ingresar'} grande alTocar={entrar} desactivado={esperando} />
          </Tarjeta>
          <Boton texto="Usar sin cuenta por ahora" variante="claro" alTocar={usarSinCuenta} />
          <Text style={{ color: colores.blanco, marginTop: 8, fontSize: letra(14), textAlign: 'center' }}>
            Sin cuenta, los datos quedan solo en este celular. Podés ingresar después desde Configuración y se suben solos.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
