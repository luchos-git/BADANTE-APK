// explicación del archivo: comprobantes de un pago (opcionales, solo los ven las directoras).
//   - ElegirComprobante: elige una foto o un PDF. La foto se convierte en PDF en el celular.
//   - Comprobantes: los que ya se subieron, con la fecha y a quién. Se pueden ver o anular; nunca cambiar ni borrar.
import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Text } from './TextoBase';
import AchicarFoto from './AchicarFoto';
import { Boton, Fila, ModalConfirmar, Texto } from './ui';
import { colores, espacio, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { elegirArchivo, tamanioLegible } from '../services/archivos.js';
import { aBase64, deBase64 } from '../services/base64.js';
import { aTexto } from '../services/calculos.js';
import { cuando } from '../services/cuentas.js';
import { pdfDeJpg } from '../services/pdfImagen.js';

const MAX_PDF = 3 * 1048576;
const borde = { borderWidth: 1, borderColor: colores.oscuro };
export const fechaDeSubida = (ms) => cuando(aTexto(new Date(Number(ms))));

// alElegir recibe { nombre, contenido (base64 del PDF), tamanio }.
export function ElegirComprobante({ texto, alElegir }) {
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  const terminar = (nombre, contenido, tamanio) => {
    setFoto(null);
    if (tamanio > MAX_PDF) { setError('El PDF pesa más de 3 MB. Probá con una foto o una captura del comprobante.'); return; }
    alElegir({ nombre: `${nombre.replace(/\.[^.]+$/, '').slice(0, 150) || 'comprobante'}.pdf`, contenido, tamanio });
  };
  const elegir = async () => {
    setError('');
    try {
      const a = await elegirArchivo({ tipos: 'comprobante' });
      if (!a) return;
      if (a.mime === 'application/pdf') {
        if (String.fromCharCode(...deBase64(a.contenido.slice(0, 8)).subarray(0, 5)) !== '%PDF-') throw new Error('Ese archivo no es un PDF válido.');
        terminar(a.nombre, a.contenido, a.tamanio);
      } else setFoto(a);
    } catch (e) { setError(e.message); }
  };
  return (
    <View>
      {foto ? (
        <Fila separar={false}><ActivityIndicator color={colores.acento} /><Texto chico>Convirtiendo la foto en PDF…</Texto></Fila>
      ) : <Boton texto={texto} chico variante="claro" alTocar={elegir} estilo={[borde, { alignSelf: 'flex-start' }]} />}
      {foto ? (
        <AchicarFoto foto={foto}
          alTerminar={({ jpg, ancho, alto }) => { const pdf = pdfDeJpg(jpg, ancho, alto); terminar(foto.nombre, aBase64(pdf), pdf.length); }}
          alFallar={(m) => { setFoto(null); setError(m); }} />
      ) : null}
      {error ? <Text style={{ color: colores.rojo, fontSize: letra(14), marginTop: 6 }}>{error}</Text> : null}
    </View>
  );
}

export default function Comprobantes({ pago, aQuien }) {
  const { datos, guardarComprobante, anularComprobante } = useDatos();
  const navegacion = useNavigation();
  const [elegido, setElegido] = useState(null);
  const [aAnular, setAAnular] = useState(null);
  const [error, setError] = useState('');
  const lista = datos.comprobantes.filter((c) => c.id_pago === pago.id);
  const hacer = async (fn) => { setError(''); try { await fn(); } catch (e) { setError(`No se pudo guardar: ${e.message}`); } };
  return (
    <View>
      <Texto negrita>Comprobante de pago (opcional)</Texto>
      <Texto chico estilo={{ marginBottom: espacio(8) }}>Solo se ve en esta app: la cuidadora no lo ve. La foto se convierte en PDF. Una vez subido no se puede cambiar.</Texto>
      {lista.map((c) => (
        <View key={c.id} style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: espacio(10), marginBottom: espacio(8) }}>
          <Texto negrita>Para {c.a_quien}</Texto>
          <Texto chico>Subido el {fechaDeSubida(c.subido_en)} · PDF, {tamanioLegible(c.tamanio)}</Texto>
          {c.anulado_en ? <Text style={{ color: colores.rojo, fontSize: letra(14), fontWeight: '700' }}>Anulado el {fechaDeSubida(c.anulado_en)}: se subió por error</Text> : null}
          <Fila estilo={{ marginTop: espacio(8) }}>
            <Boton texto="Ver" accesible={`Ver el comprobante para ${c.a_quien}`} chico alTocar={() => navegacion.navigate('Comprobante', { id: c.id })} />
            {c.anulado_en ? null : <Boton texto="Me equivoqué: anular" chico variante="claro" alTocar={() => setAAnular(c)} />}
          </Fila>
        </View>
      ))}
      <ElegirComprobante texto={lista.length ? '+ Subir otro' : '+ Subir foto o PDF'} alElegir={setElegido} />
      {error ? <Text style={{ color: colores.rojo, marginTop: 6 }}>{error}</Text> : null}
      <ModalConfirmar visible={Boolean(elegido)} titulo="¿Subir este comprobante?" peligro={false} textoSi="Subir"
        mensaje={elegido ? `${elegido.nombre} (${tamanioLegible(elegido.tamanio)}), para ${aQuien}. Después no se puede cambiar ni borrar.` : ''}
        alCerrar={() => setElegido(null)}
        alConfirmar={() => { const e = elegido; setElegido(null); hacer(() => guardarComprobante({ ...e, id_pago: pago.id, a_quien: aQuien })); }} />
      <ModalConfirmar visible={Boolean(aAnular)} titulo="¿Anular el comprobante?" textoSi="Anular"
        mensaje="No se borra: queda a la vista, marcado como anulado, y después podés subir el correcto."
        alCerrar={() => setAAnular(null)}
        alConfirmar={() => { const c = aAnular; setAAnular(null); hacer(() => anularComprobante(c.id)); }} />
    </View>
  );
}
