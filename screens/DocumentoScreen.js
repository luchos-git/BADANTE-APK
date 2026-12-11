// explicación del archivo: muestra un documento del cuidador (CV, antecedentes, recomendación) DENTRO de la app,
// con los botones Descargar (guarda una copia idéntica en el celular) y Compartir / Abrir con…
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import Pantalla from '../components/Pantalla';
import { Boton, Fila, Texto, Titulo } from '../components/ui';
import { colores } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { compartirArchivo, tamanioLegible } from '../services/archivos.js';
import { htmlVisor } from '../services/visor.js';

const TITULOS = { cv: 'CV', antecedentes: 'Antecedentes penales', recomendacion: 'Recomendación', foto: 'Foto' };

// En el celular: WebView con la página del visor guardada en la memoria temporal. En la web: un iframe.
function Visor({ html, clave }) {
  const [uri, setUri] = useState(null);
  useEffect(() => {
    if (Platform.OS === 'web' || !html) return;
    (async () => {
      // eslint-disable-next-line global-require
      const FS = require('expo-file-system/legacy');
      const ruta = `${FS.cacheDirectory}visor-${clave}.html`;
      await FS.writeAsStringAsync(ruta, html);
      setUri(ruta);
    })();
  }, [html, clave]);
  if (!html) return null;
  if (Platform.OS === 'web') {
    return React.createElement('iframe', { srcDoc: html, title: 'documento', style: { flex: 1, width: '100%', height: '100%', border: 0, background: '#E9EFE9', borderRadius: 10 } });
  }
  if (!uri) return <ActivityIndicator color={colores.oscuro} style={{ marginTop: 30 }} />;
  // eslint-disable-next-line global-require
  const { WebView } = require('react-native-webview');
  return (
    <WebView source={{ uri }} originWhitelist={['*']} allowFileAccess allowFileAccessFromFileURLs allowUniversalAccessFromFileURLs
      javaScriptEnabled setBuiltInZoomControls setDisplayZoomControls={false} style={{ flex: 1, borderRadius: 10, backgroundColor: '#E9EFE9' }} />
  );
}

export default function DocumentoScreen({ navigation, route }) {
  const { archivoPorId, nombreCuidador, contenidoDe, descargarDocumento } = useDatos();
  const archivo = archivoPorId(route.params.id);
  const [contenido, setContenido] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    if (!archivo || !archivo.tamanio) return;
    contenidoDe(archivo).then(setContenido).catch((e) => setError(e.message));
  }, [archivo?.id]);

  // La página del visor (librerías + documento) se arma una sola vez por archivo.
  const html = useMemo(() => (contenido && archivo ? htmlVisor({ nombre: archivo.nombre, mime: archivo.mime, contenido }) : null), [contenido, archivo?.id]);

  if (!archivo) return <Pantalla><Texto>Este documento ya no existe.</Texto></Pantalla>;

  const accion = async (fn) => {
    setMensaje('');
    setTrabajando(true);
    try { const r = await fn(); if (r) setMensaje(r); } catch (e) { setMensaje(e.message || 'No se pudo.'); } finally { setTrabajando(false); }
  };
  const fecha = archivo.fecha ? archivo.fecha.split('-').reverse().join('/') : '';

  return (
    <Pantalla scroll={false}>
      <Fila estilo={{ marginBottom: 6 }}>
        <Titulo>{TITULOS[archivo.tipo] || 'Documento'}</Titulo>
        <Boton texto="← Volver" chico variante="claro" alTocar={() => navigation.goBack()} />
      </Fila>
      <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 8 }}>
        <Text style={{ fontWeight: '700', color: colores.texto }} numberOfLines={1}>{nombreCuidador(archivo.id_cuidador)}</Text>
        {archivo.tamanio ? <Text style={{ color: colores.gris, fontSize: 12 }} numberOfLines={1}>{archivo.nombre} · {tamanioLegible(archivo.tamanio)}</Text> : null}
        {fecha ? <Text style={{ color: colores.gris, fontSize: 12 }}>{archivo.tipo === 'antecedentes' ? 'Emitido el' : 'Fecha:'} {fecha}</Text> : null}
        {archivo.descripcion ? <Text style={{ color: colores.texto, marginTop: 4 }}>{archivo.descripcion}</Text> : null}
        {archivo.tamanio ? (
          <Fila estilo={{ marginTop: 8 }}>
            {trabajando ? <ActivityIndicator color={colores.oscuro} /> : <Boton texto="Descargar" chico desactivado={!contenido} alTocar={() => accion(() => descargarDocumento(archivo, contenido))} />}
            <Boton texto="Compartir / Abrir con…" chico variante="claro" desactivado={!contenido} alTocar={() => accion(() => compartirArchivo(archivo, contenido))} estilo={{ borderWidth: 1, borderColor: colores.oscuro }} />
          </Fila>
        ) : null}
        {mensaje ? <Text style={{ color: colores.texto, fontSize: 12, marginTop: 6 }}>{mensaje}</Text> : null}
      </View>
      {error ? <Texto>{error}</Texto> : null}
      {archivo.tamanio ? (
        <View style={{ flex: 1, minHeight: 420 }}>
          {contenido ? <Visor html={html} clave={archivo.id} /> : !error ? <ActivityIndicator color={colores.oscuro} style={{ marginTop: 30 }} /> : null}
        </View>
      ) : <Texto chico>Recomendación escrita, sin archivo adjunto.</Texto>}
    </Pantalla>
  );
}
