// explicación del archivo: achica una foto y la pasa a JPG sin mostrar nada en pantalla (la usa components/Comprobantes.js).
// En el celular lo hace un WebView escondido: así no hace falta una librería nueva ni reinstalar la APK.
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { archivoTemporal } from '../services/archivos.js';
import { CODIGO_ACHICAR } from '../services/pdfImagen.js';

// foto: { mime, contenido (base64) }. Llama UNA vez a alTerminar({ jpg, ancho, alto }) o a alFallar(mensaje).
export default function AchicarFoto({ foto, alTerminar, alFallar }) {
  const [uri, setUri] = useState(null);
  const listo = useRef(false);
  const una = (fn) => (valor) => { if (!listo.current) { listo.current = true; fn(valor); } };
  const termino = una(alTerminar);
  const fallo = una(alFallar);

  useEffect(() => {
    const origen = `data:${foto.mime};base64,${foto.contenido}`;
    const reloj = setTimeout(() => fallo('La foto tardó demasiado en prepararse. Probá de nuevo.'), 45_000);
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-new-func
      new Function(`${CODIGO_ACHICAR}; return achicar;`)()(origen, termino, fallo);
    } else {
      const pagina = `<!DOCTYPE html><html><body><script>${CODIGO_ACHICAR}
        function avisar(x) { window.ReactNativeWebView.postMessage(JSON.stringify(x)); }
        achicar(${JSON.stringify(origen)}, avisar, function (m) { avisar({ error: m }); });</script></body></html>`;
      archivoTemporal('achicar.html', pagina, { base64: false }).then(setUri, (e) => fallo(e.message));
    }
    return () => clearTimeout(reloj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!uri) return null;
  // eslint-disable-next-line global-require
  const { WebView } = require('react-native-webview');
  return (
    <View style={{ width: 1, height: 1, opacity: 0 }} pointerEvents="none">
      <WebView source={{ uri }} originWhitelist={['*']} allowFileAccess javaScriptEnabled
        onMessage={({ nativeEvent }) => {
          const r = JSON.parse(nativeEvent.data);
          if (r.error) fallo(r.error); else termino(r);
        }}
        onError={() => fallo('No se pudo preparar la foto. Probá de nuevo.')} />
    </View>
  );
}
