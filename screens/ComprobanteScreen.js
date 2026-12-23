// explicación del archivo: muestra el PDF de un comprobante de pago. Solo se mira: no se puede cambiar, borrar ni descargar.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Pantalla from '../components/Pantalla';
import Visor from '../components/Visor';
import { fechaDeSubida } from '../components/Comprobantes';
import { Boton, Fila, Texto, Titulo } from '../components/ui';
import { colores, espacio } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { dinero, fechaLarga, textoMedio } from '../services/calculos.js';
import { htmlVisor } from '../services/visor.js';

export default function ComprobanteScreen({ navigation, route }) {
  const { datos, contenidoDe } = useDatos();
  const c = datos.comprobantes.find((x) => x.id === route.params.id);
  const pago = datos.pagos.find((p) => p.id === c?.id_pago);
  const [contenido, setContenido] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { if (c) contenidoDe(c, 'comprobantes').then(setContenido).catch((e) => setError(e.message)); }, [c?.id]);
  const html = useMemo(() => (contenido ? htmlVisor({ nombre: 'comprobante.pdf', mime: 'application/pdf', contenido }) : null), [contenido]);
  if (!c) return <Pantalla><Texto>Este comprobante no existe.</Texto></Pantalla>;
  return (
    <Pantalla scroll={false}>
      <Fila estilo={{ marginBottom: 6 }}>
        <Titulo>Comprobante</Titulo>
        <Boton texto="← Volver" chico variante="claro" alTocar={() => navigation.goBack()} />
      </Fila>
      <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: espacio(10), marginBottom: 8 }}>
        <Texto negrita>Para {c.a_quien}</Texto>
        {pago ? <Texto chico>{dinero(pago.monto)} · {textoMedio(pago.medio)} · pagado el {fechaLarga(pago.fecha)}{pago.pagado_por ? ` por ${pago.pagado_por}` : ''}</Texto> : null}
        <Texto chico>Subido el {fechaDeSubida(c.subido_en)}</Texto>
        {c.anulado_en ? <Texto negrita estilo={{ color: colores.rojo }}>ANULADO el {fechaDeSubida(c.anulado_en)}</Texto> : null}
      </View>
      {error ? <Texto>{error}</Texto> : null}
      <View style={{ flex: 1, minHeight: 420 }}>
        {html ? <Visor html={html} clave={c.id} /> : error ? null : <ActivityIndicator color={colores.acento} style={{ marginTop: 30 }} />}
      </View>
    </Pantalla>
  );
}
