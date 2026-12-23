// explicación del archivo: avisos (notificaciones) a las directoras sobre los pagos que hay que hacer
// Son notificaciones LOCALES: las programa el propio celular, así llegan aunque el servidor esté apagado.
//   - Cada lunes a las 9 (cierra la semana) y cada viernes a las 9 (último día para pagar), con el monto a pagar.
//   - Una vez por día, al abrir la app, si hay guardias terminadas sin pagar.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { dinero, proximosAvisosSemanales } from './calculos.js';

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

// Vuelve a programar los avisos semanales con los montos que va a haber en cada fecha.
//   lunes 9 hs: "Semana cerrada: hay $X para pagar entre el miércoles y el viernes"
//   viernes 9 hs: "Hoy es el último día para pagar la semana" (si queda algo sin pagar)
// pendientesEn(fecha) devuelve lo que habría para pagar en ese momento (con las guardias cargadas hasta ahora).
export async function programarAvisosDePago(pendientesEn, { ahora = new Date() } = {}) {
  if (Platform.OS === 'web') return;
  try {
    const permiso = await Notifications.getPermissionsAsync();
    if (!permiso.granted) return;
    const programadas = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of programadas) {
      if (n.content?.data?.tipo === TIPO) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
    for (const { fecha, tipo } of proximosAvisosSemanales(ahora, 4)) {
      const p = pendientesEn(fecha);
      if (tipo === 'recordatorio' && !p.cantidad) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: tipo === 'cierre' ? 'Semana cerrada' : 'Último día para pagar la semana',
          body: p.cantidad
            ? `${textoPendientes(p)} ${tipo === 'cierre' ? 'Se paga entre el miércoles y el viernes.' : 'Abrí Pagos para registrarlo.'}`
            : 'No quedan guardias sin pagar de la semana pasada.',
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

// Aviso inmediato: el servidor bloqueó a una cuidadora por actividad sospechosa. Va por su propio canal, para que suene aunque
// silencien los avisos de pago. Es local: sale cuando la app sincroniza (al abrirla o cada 5 minutos con la app abierta).
export async function avisarSeguridad(alerta) {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('seguridad', { name: 'Seguridad', importance: Notifications.AndroidImportance.MAX });
    }
    const permiso = await Notifications.getPermissionsAsync();
    if (!permiso.granted) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Actividad sospechosa', body: `Se bloqueó la cuenta de ${alerta.cuidadora || 'una cuidadora'}. Abrí la app para ver qué pasó.`, data: { tipo: 'seguridad' }, sound: true },
      trigger: Platform.OS === 'android' ? { channelId: 'seguridad' } : null
    });
    return true;
  } catch {
    return false;
  }
}

export const alTocarAviso = (callback) =>
  Platform.OS === 'web' ? { remove() {} } : Notifications.addNotificationResponseReceivedListener((r) => callback(r?.notification?.request?.content?.data || {}));
