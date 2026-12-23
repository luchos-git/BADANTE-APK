// explicación del archivo: advertencia a PANTALLA COMPLETA cuando el servidor bloqueó a una cuidadora por actividad sospechosa.
// Tapa toda la app hasta que una directora decide. Cuando una lo resuelve, desaparece también en el celular de la otra.
// "Ver después" existe para no dejarlas trabadas si no hay internet: vuelve a aparecer la próxima vez que se abra la app.
import React, { useState } from 'react';
import { Linking, Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from './TextoBase';
import { Boton } from './ui';
import { colores, espacio, fuenteTitulo, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { cuando, desbloquearCuenta, marcarAlertaVista } from '../services/cuentas.js';

export default function AvisoSeguridad() {
  const { alertas, resolverAlerta, verAlertasDespues, datos } = useDatos();
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const a = alertas[0];
  if (!a) return null;

  const telefono = datos.todosCuidadores.find((c) => c.id === a.id_cuidador)?.telefono;
  const nombre = a.cuidadora || 'una cuidadora';
  const hacer = async (trabajo, soloEsta) => {
    setError('');
    setOcupado(true);
    try {
      await trabajo();
      setConfirmando(false);
      await resolverAlerta(a, soloEsta);
    } catch (e) {
      setError(e.sinConexion ? 'Para esto hace falta internet. Mientras tanto, la cuenta sigue bloqueada.' : e.message);
    } finally {
      setOcupado(false);
    }
  };

  const Dato = ({ titulo, valor }) => (
    <View style={{ marginBottom: espacio(10) }}>
      <Text style={{ color: colores.texto, fontSize: letra(14) }}>{titulo}</Text>
      <Text style={{ color: colores.texto, fontSize: letra(18), fontFamily: fuenteTitulo }}>{valor}</Text>
    </View>
  );

  return (
    <Modal visible animationType="fade" onRequestClose={verAlertasDespues} statusBarTranslucent>
      <SafeAreaView style={{ flex: 1, backgroundColor: colores.rojo }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: espacio(18) }}>
          <Text accessibilityRole="header" style={{ color: colores.sobreOscuro, fontFamily: fuenteTitulo, fontSize: letra(30), textAlign: 'center' }}>Actividad sospechosa</Text>
          <Text style={{ color: colores.sobreOscuro, fontSize: letra(16), textAlign: 'center', marginTop: espacio(8), marginBottom: espacio(16) }}>
            Desde la cuenta de {nombre} intentaron hacer algo que no está permitido. La cuenta ya está bloqueada y no puede ver nada.
          </Text>
          <View style={{ backgroundColor: colores.tarjeta, borderRadius: 14, padding: espacio(16) }}>
            {alertas.length > 1 ? <Text style={{ color: colores.texto, fontSize: letra(14), marginBottom: espacio(8) }}>Aviso 1 de {alertas.length}</Text> : null}
            <Dato titulo="Cuidadora" valor={nombre} />
            <Dato titulo="Celular" valor={a.dispositivo || 'Sin datos'} />
            <Dato titulo="Cuándo" valor={cuando(a.fecha)} />
            <Dato titulo="Qué pasó" valor={a.texto} />
            <Text style={{ color: colores.texto, fontSize: letra(14) }}>
              Puede ser un error o que le hayan robado el celular. Hablá con ella antes de sacar conclusiones.
            </Text>
          </View>

          {error ? <Text style={{ color: colores.sobreOscuro, fontSize: letra(15), textAlign: 'center', marginTop: espacio(12) }}>{error}</Text> : null}

          <View style={{ gap: espacio(10), marginTop: espacio(16) }}>
            {confirmando ? (
              <>
                <Text style={{ color: colores.sobreOscuro, fontSize: letra(16), textAlign: 'center' }}>¿Ya hablaste con ella? Al desbloquearla puede volver a entrar con su PIN.</Text>
                <Boton texto={ocupado ? 'Un momento…' : 'Sí, desbloquear'} variante="claro" grande desactivado={ocupado} alTocar={() => hacer(() => desbloquearCuenta(a.id_cuidador), false)} />
                <Boton texto="Volver" desactivado={ocupado} alTocar={() => setConfirmando(false)} />
              </>
            ) : (
              <>
                {telefono ? <Boton texto={`Llamar a ${nombre.split(' ')[0]}`} variante="claro" grande alTocar={() => Linking.openURL(`tel:${telefono.replace(/[^\d+]/g, '')}`)} /> : null}
                <Boton texto={ocupado ? 'Un momento…' : 'Dejarla bloqueada'} variante="claro" grande desactivado={ocupado} alTocar={() => hacer(() => marcarAlertaVista(a.id), true)} />
                <Boton texto="Desbloquear su cuenta" desactivado={ocupado} alTocar={() => setConfirmando(true)} />
                <Text onPress={verAlertasDespues} accessibilityRole="button" style={{ color: colores.sobreOscuro, fontSize: letra(15), textAlign: 'center', textDecorationLine: 'underline', padding: espacio(8) }}>
                  Ver después (vuelve a aparecer al abrir la app)
                </Text>
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
