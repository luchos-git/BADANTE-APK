// explicación del archivo: avisos (notificaciones) a las directoras sobre los pagos que hay que hacer
// Son notificaciones LOCALES: las programa el propio celular, así llegan aunque el servidor esté apagado.
//   - Al cierre de cada quincena (día de corte y último día del mes, 9 hs): "Cierre de quincena: hay $X para pagar".
//   - Una vez por día, al abrir la app, si hay guardias terminadas sin pagar.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { dinero, proximosCierres } from './calculos.js';

const CANAL = 'pagos';
const TIPO = 'aviso-pagos';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

export async function pedirPermiso() {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL, { name: 'Pagos a realizar', importance: Notifications.AndroidImportance.HIGH });
    }
    const actual = await Notifications.getPermissionsAsync();
    if (actual.granted) return true;
    const pedido = await Notifications.requestPermissionsAsync();
    return pedido.granted;
  } catch {
    return false;
  }
}

const textoPendientes = (pendientes) =>
  pendientes.cantidad === 1
    ? `Hay ${dinero(pendientes.total)} para pagarle a ${pendientes.filas[0].cuidador.nombre_completo}.`
    : `Hay ${dinero(pendientes.total)} para pagar a ${pendientes.cantidad} cuidadores.`;

// Vuelve a programar los avisos de cierre de quincena con los montos actuales.
export async function programarAvisosDePago(pendientes, { diaCorte = 16, ahora = new Date() } = {}) {
  if (Platform.OS === 'web') return;
  try {
    const permiso = await Notifications.getPermissionsAsync();
    if (!permiso.granted) return;
    const programadas = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of programadas) {
      if (n.content?.data?.tipo === TIPO) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
    for (const fecha of proximosCierres(ahora, diaCorte, 2)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Cierre de quincena',
          body: pendientes.cantidad ? `${textoPendientes(pendientes)} Abrí Pagos para registrarlo.` : 'Revisá las guardias de la quincena y generá el informe.',
          data: { tipo: TIPO, pantalla: 'Pagos' },
          sound: true
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fecha, channelId: CANAL }
      });
    }
  } catch (error) {
    console.warn('No se pudieron programar los avisos de pago:', error?.message);
  }
}

// Aviso inmediato (una vez por día) si hay pagos pendientes.
export async function avisarPendientesAhora(pendientes) {
  if (Platform.OS === 'web' || !pendientes.cantidad) return false;
  try {
    const permiso = await Notifications.getPermissionsAsync();
    if (!permiso.granted) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Pagos a realizar', body: textoPendientes(pendientes), data: { tipo: 'pendientes-hoy', pantalla: 'Pagos' }, sound: true },
      trigger: null
    });
    return true;
  } catch {
    return false;
  }
}

export const alTocarAviso = (callback) =>
  Platform.OS === 'web' ? { remove() {} } : Notifications.addNotificationResponseReceivedListener((r) => callback(r?.notification?.request?.content?.data || {}));
