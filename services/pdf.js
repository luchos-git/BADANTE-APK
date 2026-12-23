// explicación del archivo: arma el PDF del informe (semanal, quincenal o mensual) y el recibo de un pago, y los comparte (WhatsApp, mail, Drive...)
// Se genera en el celular con expo-print: no necesita al servidor ni internet.
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { htmlInforme } from './htmlInforme.js';
import { htmlRecibo } from './htmlRecibo.js';
import { archivoTemporal } from './archivos.js';

export { htmlInforme };

export async function compartirInforme(resumen, extras) {
  const html = htmlInforme(resumen, extras);
  if (Platform.OS === 'web') {
    // En la versión web se abre el diálogo de impresión: desde ahí se elige "Guardar como PDF".
    await Print.printAsync({ html });
    return null;
  }
  // Se pide el PDF en base64 y se guarda en la caché propia de la app: el archivo que deja expo-print
  // queda en una carpeta que el menú de compartir no siempre puede leer ("Not allowed to read file").
  const { base64 } = await Print.printToFileAsync({ html, width: 842, height: 595, base64: true });   // A4 apaisado
  const uri = await archivoTemporal(`Informe ${resumen.periodo.titulo}.pdf`, base64);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Informe ${resumen.periodo.titulo}`, UTI: 'com.adobe.pdf' });
  }
  return uri;
}

// Recibo de un pago (A4 vertical) para que lo firme la cuidadora: se comparte por WhatsApp o se imprime.
export async function compartirRecibo(pago, extras) {
  const html = htmlRecibo(pago, extras);
  const nombre = `Recibo ${extras?.cuidador?.nombre_completo || pago.titular_cuenta || ''} ${pago.fecha}.pdf`;
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return null;
  }
  const { base64 } = await Print.printToFileAsync({ html, width: 595, height: 842, base64: true });   // A4 vertical
  const uri = await archivoTemporal(nombre, base64);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: nombre, UTI: 'com.adobe.pdf' });
  }
  return uri;
}
