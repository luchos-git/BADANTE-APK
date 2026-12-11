// explicación del archivo: arma el PDF del informe (quincenal o mensual) y lo comparte (WhatsApp, mail, Drive...)
// Se genera en el celular con expo-print: no necesita al servidor ni internet.
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { htmlInforme } from './htmlInforme.js';

export { htmlInforme };

export async function compartirInforme(resumen, extras) {
  const html = htmlInforme(resumen, extras);
  if (Platform.OS === 'web') {
    // En la versión web se abre el diálogo de impresión: desde ahí se elige "Guardar como PDF".
    await Print.printAsync({ html });
    return null;
  }
  const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 });   // A4 apaisado
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Informe ${resumen.periodo.titulo}`, UTI: 'com.adobe.pdf' });
  }
  return uri;
}
