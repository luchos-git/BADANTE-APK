// explicación del archivo: formulario de cuidador/a (se usa para Agregar y para Editar el perfil)
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { Text } from './TextoBase';
import { Boton, Campo, Fila, Selector } from './ui';
import { BotonSubirCv, FotoCuidador } from './CvCuidador';
import { colores, letra } from './tema';
import { EXPERIENCIAS, FORMAS_PAGO, GENEROS, leerNumero } from '../services/calculos.js';

export const cuidadorVacio = {
  nombre_completo: '', edad: '', altura: '', telefono: '', alias_pago: '', experiencia: null, localidad: null, genero: null,
  cv_url: '', descripcion: '', titular_cuenta: '', cuenta_banco: '', forma_pago: 'semanal'
};

// Revisa los datos antes de guardar y devuelve un mensaje si algo está mal.
export function validarCuidador(c) {
  if (!String(c.nombre_completo || '').trim()) return 'Escribí el nombre completo.';
  const edad = c.edad === '' || c.edad === null ? null : Number(c.edad);
  if (edad !== null && (!Number.isInteger(edad) || edad < 16 || edad > 99)) return 'La edad tiene que ser un número entre 16 y 99.';
  const altura = c.altura === '' || c.altura === null ? null : leerNumero(c.altura);
  if (altura !== null && (altura < 0.5 || altura > 2.5)) return 'La altura va en metros, por ejemplo 1,60.';
  if (c.cv_url && !/^https?:\/\//i.test(c.cv_url)) return 'El enlace del CV tiene que empezar con http:// o https://';
  return '';
}

export const prepararCuidador = (c) => ({
  ...c,
  nombre_completo: String(c.nombre_completo).trim(),
  edad: c.edad === '' || c.edad === null ? null : Number(c.edad),
  altura: c.altura === '' || c.altura === null ? null : leerNumero(c.altura),
  forma_pago: c.forma_pago || 'semanal',
  titular_cuenta: c.titular_cuenta || c.nombre_completo
});

export default function FormCuidador({ inicial = cuidadorVacio, localidades = [], alCancelar, alGuardar, textoGuardar = 'Agregar' }) {
  const [c, setC] = useState({ ...cuidadorVacio, ...inicial, edad: inicial.edad ?? '', altura: inicial.altura ? Number(inicial.altura).toFixed(2).replace('.', ',') : '' });
  const [error, setError] = useState('');
  // CV elegido en este formulario: se guarda junto con el cuidador al tocar Agregar / Guardar.
  const [elegido, setElegido] = useState(null);
  const cambiar = (campo) => (valor) => setC((x) => ({ ...x, [campo]: valor }));

  const guardar = () => {
    const mensaje = validarCuidador(c);
    if (mensaje) { setError(mensaje); return; }
    alGuardar(prepararCuidador(c), elegido);
  };

  return (
    <View>
      <Campo etiqueta="Nombre Completo:" valor={c.nombre_completo} alCambiar={cambiar('nombre_completo')} autoCapitalize="words" />
      <Fila>
        <Campo etiqueta="Edad:" valor={c.edad} alCambiar={cambiar('edad')} teclado="number-pad" maximo={2} estilo={{ flex: 1 }} />
        <Campo etiqueta="Altura:" valor={c.altura} alCambiar={cambiar('altura')} teclado="decimal-pad" placeholder="1,60" estilo={{ flex: 1 }} />
      </Fila>
      <Fila>
        <Campo etiqueta="Num telefono:" valor={c.telefono} alCambiar={cambiar('telefono')} teclado="phone-pad" estilo={{ flex: 1 }} />
        <Campo etiqueta="Alias de pago:" valor={c.alias_pago} alCambiar={cambiar('alias_pago')} autoCapitalize="none" estilo={{ flex: 1 }} />
      </Fila>
      <Selector etiqueta="Experiencia:" valor={c.experiencia} opciones={EXPERIENCIAS} alCambiar={cambiar('experiencia')} />
      <Fila>
        <Selector etiqueta="Localidad:" valor={c.localidad} opciones={localidades} alCambiar={cambiar('localidad')} permitirNuevo estilo={{ flex: 1 }} />
        <Selector etiqueta="Genero:" valor={c.genero} opciones={GENEROS} alCambiar={cambiar('genero')} estilo={{ flex: 1 }} />
      </Fila>
      {elegido?.cv ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colores.blanco, borderRadius: 10, padding: 8, marginBottom: 10 }}>
          <FotoCuidador nombre={c.nombre_completo} foto={elegido.foto ? `data:${elegido.foto.mime};base64,${elegido.foto.contenido}` : null} tamanio={56} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: colores.texto }} numberOfLines={1}>{elegido.cv.nombre}</Text>
            <Text style={{ fontSize: letra(14), color: colores.gris }}>{elegido.foto ? 'Foto tomada del CV' : 'El CV no trae foto'}</Text>
            <Text style={{ color: colores.rojo, fontSize: letra(14), marginTop: 2 }} onPress={() => setElegido(null)}>Quitar</Text>
          </View>
        </View>
      ) : (
        <BotonSubirCv texto={inicial.id ? 'CAMBIAR CV (PDF o Word)' : 'AGREGAR CV (PDF o Word)'} alElegir={setElegido} estilo={{ marginBottom: 10 }} />
      )}
      {c.cv_url ? (
        <Text style={{ color: colores.azul, marginTop: -4, marginBottom: 8 }} onPress={() => Linking.openURL(c.cv_url)}>Abrir el enlace del CV anterior</Text>
      ) : null}
      <Campo etiqueta="Descripción:" valor={c.descripcion} alCambiar={cambiar('descripcion')} multilinea />
      <Text style={{ fontSize: letra(14), color: colores.texto, marginTop: 2, marginBottom: 6, fontWeight: '700' }}>Datos para los pagos</Text>
      <Campo etiqueta="Titular de la cuenta:" valor={c.titular_cuenta} alCambiar={cambiar('titular_cuenta')} placeholder="Si se deja vacío, el nombre" />
      <Campo etiqueta="N° de cuenta y banco:" valor={c.cuenta_banco} alCambiar={cambiar('cuenta_banco')} placeholder="N° de cuenta y banco" />
      <Selector etiqueta="¿Cuándo se le paga?" valor={c.forma_pago || 'semanal'} opciones={FORMAS_PAGO} alCambiar={cambiar('forma_pago')} vacio={false} />
      <Text style={{ fontSize: letra(14), color: colores.gris, marginTop: -6, marginBottom: 10 }}>Lo que cobra por hora sale de la tarifa de cada paciente (en la ficha del paciente).</Text>
      {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
      <Fila estilo={{ marginTop: 6 }}>
        <Boton texto="Cancelar" variante="rojo" grande alTocar={alCancelar} />
        <Boton texto={textoGuardar} grande alTocar={guardar} />
      </Fila>
    </View>
  );
}
