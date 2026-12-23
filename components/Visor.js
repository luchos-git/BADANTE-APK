// explicación del archivo: muestra un documento dentro de la app. En el celular, un WebView con la página del visor
// guardada en la memoria temporal; en la web, un iframe. La página la arma services/visor.js.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { colores } from './tema';
import { archivoTemporal } from '../services/archivos.js';

export default function Visor({ html, clave }) {
  const [uri, setUri] = useState(null);
  useEffect(() => {
    if (Platform.OS === 'web' || !html) return;
    (async () => {
      try { setUri(await archivoTemporal(`visor-${clave}.html`, html, { base64: false })); } catch { setUri(null); }
    })();
  }, [html, clave]);
  if (!html) return null;
  if (Platform.OS === 'web') {
    return React.createElement('iframe', { srcDoc: html, title: 'documento', style: { flex: 1, width: '100%', height: '100%', border: 0, background: '#E9EFE9', borderRadius: 10 } });
  }
  if (!uri) return <ActivityIndicator color={colores.acento} style={{ marginTop: 30 }} />;
  // eslint-disable-next-line global-require
  const { WebView } = require('react-native-webview');
  return (
    <WebView source={{ uri }} originWhitelist={['*']} allowFileAccess allowFileAccessFromFileURLs allowUniversalAccessFromFileURLs
      javaScriptEnabled setBuiltInZoomControls setDisplayZoomControls={false} style={{ flex: 1, borderRadius: 10, backgroundColor: '#E9EFE9' }} />
  );
}
