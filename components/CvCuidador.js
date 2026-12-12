// explicación del archivo: foto de perfil y CV del cuidador/a.
//   - FotoCuidador: la foto (sacada del CV) o, si no hay, las iniciales.
//   - BotonSubirCv: un toque para elegir el PDF o Word; devuelve el CV y la foto encontrada adentro.
//   - CvCuidador: en el perfil, los documentos del cuidador/a:
//       CV (tocarlo abre el PDF/Word dentro de la app con Descargar), antecedentes penales (con fecha de
//       emisión y aviso si tienen más de 6 meses) y recomendaciones (texto y archivo opcional).
import React, { useState } from 'react';
import { ActivityIndicator, Image, Linking, TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import { useNavigation } from '@react-navigation/native';
import { Boton, Campo, Fila, ModalConfirmar, Texto } from './ui';
import { colores, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { elegirArchivo, elegirCv, tamanioLegible } from '../services/archivos.js';
import { deFechaTexto, fechaLarga, iniciales } from '../services/calculos.js';

export function FotoCuidador({ id, nombre, foto: fotoElegida, tamanio = 110 }) {
  const { fotoDe } = useDatos();
  const foto = fotoElegida || (id ? fotoDe(id) : null);
  const estilo = { width: tamanio, height: tamanio, borderRadius: tamanio / 2, backgroundColor: colores.blanco, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' };
  return (
    <View style={estilo} accessibilityLabel={foto ? `Foto de ${nombre}` : `Iniciales de ${nombre}`}>
      {foto ? <Image source={{ uri: foto }} style={{ width: tamanio, height: tamanio }} resizeMode="cover" />
        : <Text style={{ fontSize: tamanio * 0.36, color: colores.acento }}>{iniciales(nombre || '')}</Text>}
    </View>
  );
}

// Abre el selector y avisa qué encontró. "alElegir" recibe { cv, foto }.
export function BotonSubirCv({ alElegir, texto = 'SUBIR CV (PDF o Word)', variante = 'oscuro', chico = false, soloImagen = false, estilo }) {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  const elegir = async () => {
    setError('');
    setTrabajando(true);
    try {
      const elegido = await elegirCv({ soloImagen });
      if (elegido) await alElegir(elegido);
    } catch (e) {
      setError(e.message || 'No se pudo leer el archivo.');
    } finally {
      setTrabajando(false);
    }
  };
  return (
    <View style={estilo}>
      {trabajando ? <ActivityIndicator color={colores.acento} style={{ marginVertical: 8 }} />
        : <Boton texto={texto} variante={variante} chico={chico} alTocar={elegir} />}
      {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

const textoResultado = ({ cv, foto }) => (cv ? (foto ? 'CV guardado. La foto de perfil se tomó del CV.' : 'CV guardado. El CV no trae foto.') : 'Foto guardada.');

const formato = (a) => {
  if (!a?.tamanio) return 'Sin archivo';
  if (a.mime === 'application/pdf') return 'PDF';
  if (String(a.mime).startsWith('image/')) return 'Imagen';
  return 'Word / documento';
};

// Meses completos entre una fecha "aaaa-mm-dd" y hoy.
export const mesesDesde = (iso, ahora = new Date()) => {
  if (!iso) return null;
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  let meses = (ahora.getFullYear() - a) * 12 + (ahora.getMonth() + 1 - m);
  if (ahora.getDate() < d) meses -= 1;
  return meses;
};

// Tarjeta de un documento: tocarla lo abre dentro de la app (visor con Descargar).
function TarjetaDocumento({ archivo, detalle, aviso, children }) {
  const navegacion = useNavigation();
  const abrir = archivo.tamanio ? () => navegacion.navigate('Documento', { id: archivo.id }) : null;
  return (
    <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginTop: 4 }}>
      <TouchableOpacity onPress={abrir} disabled={!abrir} accessibilityLabel={`Abrir ${archivo.nombre}`}>
        <Text style={{ color: colores.texto, fontWeight: '700' }} numberOfLines={1}>{archivo.tamanio ? '📄 ' : ''}{archivo.nombre}</Text>
        <Text style={{ color: colores.gris, fontSize: letra(14) }}>{formato(archivo)}{archivo.tamanio ? ` · ${tamanioLegible(archivo.tamanio)} · tocá para ver` : ''}</Text>
        {detalle ? <Text style={{ color: colores.texto, marginTop: 4 }}>{detalle}</Text> : null}
        {aviso ? <Text style={{ color: colores.rojo, marginTop: 4, fontWeight: '700' }}>{aviso}</Text> : null}
      </TouchableOpacity>
      <Fila estilo={{ marginTop: 8 }}>
        {abrir ? <Boton texto="Ver / descargar" chico alTocar={abrir} /> : null}
        {children}
      </Fila>
    </View>
  );
}

const borde = { borderWidth: 1, borderColor: colores.oscuro };

// Formulario corto para antecedentes o recomendación: texto, fecha y archivo (opcional en recomendaciones).
function FormDocumento({ tipo, alGuardar, alCancelar }) {
  const esRec = tipo === 'recomendacion';
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState(fechaLarga(new Date().toISOString().slice(0, 10)));
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  const elegir = async () => {
    setError('');
    try { const a = await elegirArchivo({ tipos: 'todo' }); if (a) setArchivo(a); } catch (e) { setError(e.message); }
  };
  const guardar = async () => {
    setError('');
    const iso = fecha.trim() ? deFechaTexto(fecha) : null;
    if (fecha.trim() && !iso) { setError('La fecha va como dd/mm/aaaa.'); return; }
    if (!esRec && !archivo) { setError('Elegí el archivo del certificado (PDF o foto).'); return; }
    if (esRec && !archivo && !descripcion.trim()) { setError('Escribí la recomendación o adjuntá un archivo.'); return; }
    setTrabajando(true);
    try { await alGuardar(archivo, { descripcion: descripcion.trim(), fecha: iso }); } catch (e) { setError(e.message); setTrabajando(false); }
  };

  return (
    <View style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginTop: 4 }}>
      <Campo etiqueta={esRec ? 'Quién recomienda, contacto y comentario:' : 'Observaciones (opcional):'} valor={descripcion} alCambiar={setDescripcion} multilinea maximo={500}
        placeholder={esRec ? 'Ej.: Familia Pérez, tel. 000-0000. Cuidó a su madre 2 años.' : 'Ej.: Sin antecedentes.'} />
      <Campo etiqueta={esRec ? 'Fecha (dd/mm/aaaa):' : 'Fecha de emisión (dd/mm/aaaa):'} valor={fecha} alCambiar={setFecha} teclado="numbers-and-punctuation" />
      <Fila estilo={{ alignItems: 'center' }}>
        <Boton texto={archivo ? 'Cambiar archivo' : (esRec ? 'Adjuntar archivo (opcional)' : 'Elegir archivo')} chico variante="claro" alTocar={elegir} estilo={borde} />
        {archivo ? <Text style={{ color: colores.texto, flexShrink: 1 }} numberOfLines={1}>{archivo.nombre} · {tamanioLegible(archivo.tamanio)}</Text> : null}
      </Fila>
      {error ? <Text style={{ color: colores.rojo, marginTop: 6 }}>{error}</Text> : null}
      <Fila estilo={{ marginTop: 8 }}>
        {trabajando ? <ActivityIndicator color={colores.acento} /> : <Boton texto="Guardar" chico alTocar={guardar} />}
        <Boton texto="Cancelar" chico variante="claro" alTocar={alCancelar} estilo={borde} />
      </Fila>
    </View>
  );
}

export default function CvCuidador({ cuidador }) {
  const { cvDe, antecedentesDe, recomendacionesDe, guardarCv, guardarDocumento, quitarArchivo } = useDatos();
  const cv = cvDe(cuidador.id);
  const antecedentes = antecedentesDe(cuidador.id);
  const recomendaciones = recomendacionesDe(cuidador.id);
  const [mensaje, setMensaje] = useState('');
  const [form, setForm] = useState(null);           // 'antecedentes' | 'recomendacion' | null
  const [aQuitar, setAQuitar] = useState(null);

  const subir = async (elegido) => {
    await guardarCv(cuidador.id, elegido);
    setMensaje(textoResultado(elegido));
  };
  const guardarForm = (tipo) => async (archivo, extra) => {
    await guardarDocumento(cuidador.id, tipo, archivo, extra);
    setForm(null);
    setMensaje(tipo === 'antecedentes' ? 'Antecedentes guardados.' : 'Recomendación guardada.');
  };
  const quitar = (archivo) => <Boton texto="Quitar" chico variante="rojo" alTocar={() => setAQuitar(archivo)} />;

  const meses = mesesDesde(antecedentes?.fecha);

  return (
    <View style={{ marginBottom: 8 }}>
      <Texto chico negrita>CV:</Texto>
      {cv ? (
        <TarjetaDocumento archivo={cv}>
          <BotonSubirCv texto="Cambiar" chico alElegir={subir} />
          {quitar(cv)}
        </TarjetaDocumento>
      ) : (
        <View>
          {cuidador.cv_url ? <Text style={{ color: colores.azul, marginBottom: 6 }} onPress={() => Linking.openURL(cuidador.cv_url)}>(enlace del CV)</Text> : null}
          <BotonSubirCv alElegir={subir} estilo={{ marginTop: 4 }} />
        </View>
      )}
      <BotonSubirCv texto="Cambiar foto" chico variante="claro" soloImagen alElegir={subir} estilo={{ marginTop: 6, alignSelf: 'flex-start' }} />

      <Texto chico negrita estilo={{ marginTop: 12 }}>Antecedentes penales:</Texto>
      {form === 'antecedentes' ? <FormDocumento tipo="antecedentes" alGuardar={guardarForm('antecedentes')} alCancelar={() => setForm(null)} />
        : antecedentes ? (
          <TarjetaDocumento archivo={antecedentes}
            detalle={[antecedentes.fecha ? `Emitido el ${fechaLarga(antecedentes.fecha)}` : 'Sin fecha de emisión', antecedentes.descripcion].filter(Boolean).join(' · ')}
            aviso={meses !== null && meses >= 6 ? `Tiene ${meses} meses: conviene pedir uno nuevo.` : ''}>
            <Boton texto="Cambiar" chico alTocar={() => setForm('antecedentes')} />
            {quitar(antecedentes)}
          </TarjetaDocumento>
        ) : <Boton texto="+ Subir antecedentes" chico variante="claro" alTocar={() => setForm('antecedentes')} estilo={{ marginTop: 4, alignSelf: 'flex-start' }} />}

      <Texto chico negrita estilo={{ marginTop: 12 }}>Recomendaciones ({recomendaciones.length}):</Texto>
      {recomendaciones.map((r) => (
        <TarjetaDocumento key={r.id} archivo={r.tamanio ? r : { ...r, nombre: 'Recomendación escrita' }}
          detalle={[r.fecha ? fechaLarga(r.fecha) : '', r.descripcion].filter(Boolean).join(' · ')}>
          {quitar(r)}
        </TarjetaDocumento>
      ))}
      {form === 'recomendacion' ? <FormDocumento tipo="recomendacion" alGuardar={guardarForm('recomendacion')} alCancelar={() => setForm(null)} />
        : <Boton texto="+ Agregar recomendación" chico variante="claro" alTocar={() => setForm('recomendacion')} estilo={{ marginTop: 6, alignSelf: 'flex-start' }} />}

      {mensaje ? <Texto chico estilo={{ marginTop: 6 }}>{mensaje}</Texto> : null}
      <ModalConfirmar visible={!!aQuitar} titulo="Quitar documento" mensaje={`¿Quitar "${aQuitar?.nombre}"?`} textoSi="Quitar"
        alCerrar={() => setAQuitar(null)}
        alConfirmar={async () => { const a = aQuitar; setAQuitar(null); await quitarArchivo(a.id); setMensaje('Documento quitado.'); }} />
    </View>
  );
}
