// explicación del archivo: alta, perfil y edición de un paciente con sus familiares (todo en un solo formulario),
// su obra social (para saber a qué emergencias llamar), la jurisdicción (feriados de CABA o Provincia) y sus tarifas.
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { GENEROS, JURISDICCIONES, ROLES_FAMILIARES, leerNumero } from '../services/calculos.js';
import TarifasPaciente from '../components/TarifasPaciente';
import { nuevoId } from '../services/ids.js';

const familiarVacio = () => ({ id: nuevoId(), nombre_completo: '', telefono: '', telefono_alt: '', localidad: null, rol_familiar: null, principal: 0, nuevo: true });

export default function PacienteScreen({ navigation, route }) {
  const { datos, familiaresDe, localidades, guardarVarios, eliminar } = useDatos();
  const esNuevo = Boolean(route.params?.nuevo);
  const existente = datos.pacientes.find((x) => x.id === route.params?.id);
  const [editando, setEditando] = useState(esNuevo);
  const [p, setP] = useState(() => ({
    nombre_completo: '', edad: '', altura: '', localidad: null, genero: null, condicion_tratamiento: '', descripcion: '', id_cuidador: null,
    obra_social: '', nro_afiliado: '', emergencia_servicio: '', emergencia_telefono: '', jurisdiccion: null,
    ...(existente || {}),
    altura: existente?.altura ? Number(existente.altura).toFixed(2).replace('.', ',') : ''
  }));
  const [familiares, setFamiliares] = useState(() => (existente ? familiaresDe(existente.id).map((f) => ({ ...f })) : [{ ...familiarVacio(), principal: 1 }]));
  const [quitados, setQuitados] = useState([]);
  const [verOtroNumero, setVerOtroNumero] = useState({});
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(false);

  if (!esNuevo && !existente) return <Pantalla><Titulo>Paciente</Titulo><Texto>Este paciente ya no existe.</Texto></Pantalla>;

  const cambiar = (campo) => (valor) => setP((x) => ({ ...x, [campo]: valor }));
  const cambiarFamiliar = (id, campo) => (valor) => setFamiliares((lista) => lista.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)));
  const marcarPrincipal = (id) => setFamiliares((lista) => lista.map((f) => ({ ...f, principal: f.id === id ? 1 : 0 })));

  const guardarTodo = async () => {
    setError('');
    if (!String(p.nombre_completo).trim()) { setError('Escribí el nombre completo del paciente.'); return; }
    const edad = p.edad === '' || p.edad === null ? null : Number(p.edad);
    if (edad !== null && (!Number.isInteger(edad) || edad < 0 || edad > 120)) { setError('La edad no es válida.'); return; }
    const altura = p.altura ? leerNumero(p.altura) : null;
    if (altura !== null && (altura < 0.5 || altura > 2.5)) { setError('La altura va en metros, por ejemplo 1,60.'); return; }
    const conNombre = familiares.filter((f) => String(f.nombre_completo).trim());
    if (familiares.some((f) => !String(f.nombre_completo).trim() && (f.telefono || f.telefono_alt))) { setError('Hay un familiar con teléfono pero sin nombre.'); return; }
    const id = existente?.id || nuevoId();
    if (conNombre.length && !conNombre.some((f) => f.principal)) conNombre[0].principal = 1;
    await guardarVarios([
      { tabla: 'pacientes', datos: { ...p, id, nombre_completo: p.nombre_completo.trim(), edad, altura } },
      ...conNombre.map(({ nuevo, ...f }) => ({ tabla: 'familiares', datos: { ...f, id_paciente: id, nombre_completo: f.nombre_completo.trim() } })),
      ...quitados.map((fid) => ({ tabla: 'familiares', datos: { id: fid, eliminado: 1 } }))
    ]);
    if (esNuevo) navigation.replace('Paciente', { id });
    else { setEditando(false); setQuitados([]); }
  };

  const cuidadores = datos.cuidadores.map((c) => ({ valor: c.id, texto: c.nombre_completo }));
  const principal = familiares.find((f) => f.principal) || familiares[0];

  return (
    <Pantalla>
      <Titulo>{esNuevo ? 'Pacientes' : 'Paciente'}</Titulo>
      <Tarjeta>
        <Campo etiqueta="Nombre Completo:" valor={p.nombre_completo} alCambiar={cambiar('nombre_completo')} editable={editando} autoCapitalize="words" />
        <Fila>
          <Campo etiqueta="Edad:" valor={p.edad} alCambiar={cambiar('edad')} teclado="number-pad" maximo={3} editable={editando} estilo={{ flex: 1 }} />
          <Campo etiqueta="Altura:" valor={p.altura} alCambiar={cambiar('altura')} teclado="decimal-pad" placeholder="1,60" editable={editando} estilo={{ flex: 1 }} />
        </Fila>

        {editando ? (
          <View>
            <Text style={{ fontSize: letra(14), color: colores.texto, marginBottom: 4 }}>Familiar de:</Text>
            {familiares.map((f, i) => (
              <View key={f.id} style={{ borderTopWidth: 2, borderTopColor: colores.oscuro, paddingTop: 8, marginBottom: 6 }}>
                <Campo etiqueta="Nombre Completo Familiar:" valor={f.nombre_completo} alCambiar={cambiarFamiliar(f.id, 'nombre_completo')} autoCapitalize="words" />
                <Campo etiqueta="Num telefono:" valor={f.telefono} alCambiar={cambiarFamiliar(f.id, 'telefono')} teclado="phone-pad" />
                {verOtroNumero[f.id] || f.telefono_alt ? (
                  <Campo etiqueta="Otro num:" valor={f.telefono_alt} alCambiar={cambiarFamiliar(f.id, 'telefono_alt')} teclado="phone-pad" />
                ) : (
                  <Boton texto="Agregar otro num" chico alTocar={() => setVerOtroNumero({ ...verOtroNumero, [f.id]: true })} estilo={{ alignSelf: 'center', marginBottom: 8 }} />
                )}
                <Fila>
                  <Selector etiqueta="Localidad:" valor={f.localidad} opciones={localidades} alCambiar={cambiarFamiliar(f.id, 'localidad')} permitirNuevo estilo={{ flex: 1 }} />
                  <Selector etiqueta="Rol familiar:" valor={f.rol_familiar} opciones={ROLES_FAMILIARES} alCambiar={cambiarFamiliar(f.id, 'rol_familiar')} estilo={{ flex: 1 }} />
                </Fila>
                <Fila>
                  <Text onPress={() => marcarPrincipal(f.id)} style={{ color: colores.acento, fontWeight: f.principal ? '700' : '400' }}>
                    {f.principal ? '★ Familiar principal' : '☆ Marcar como principal'}
                  </Text>
                  {familiares.length > 1 || !f.nuevo ? (
                    <Text onPress={() => { setFamiliares(familiares.filter((x) => x.id !== f.id)); if (!f.nuevo) setQuitados([...quitados, f.id]); }} style={{ color: colores.rojo }}>Quitar</Text>
                  ) : null}
                </Fila>
              </View>
            ))}
            <Boton texto="Agregar otro Familiar" chico alTocar={() => setFamiliares([...familiares, familiarVacio()])} estilo={{ alignSelf: 'center', marginVertical: 8 }} />
            <View style={{ height: 2, backgroundColor: colores.oscuro, marginBottom: 8 }} />
          </View>
        ) : (
          <View>
            <Selector etiqueta="Familiar principal:" valor={principal?.id} editable={false}
              opciones={familiares.map((f) => ({ valor: f.id, texto: `${f.nombre_completo}${f.rol_familiar ? ` (${f.rol_familiar.toLowerCase()})` : ''}` }))} alCambiar={() => {}} />
            {familiares.length > 1 ? <Texto chico estilo={{ marginTop: -6, marginBottom: 6 }}>y {familiares.length - 1} familiar(es) más</Texto> : null}
            <Fila separar={false} estilo={{ justifyContent: 'center', marginBottom: 10 }}>
              <Boton texto="Agregar otro Familiar" chico alTocar={() => setEditando(true)} />
              <Boton texto="Llamar" chico variante="rojo" alTocar={() => navigation.navigate('Llamada', { id: existente.id })} />
            </Fila>
          </View>
        )}

        <Fila>
          <Selector etiqueta="Localidad:" valor={p.localidad} opciones={localidades} alCambiar={cambiar('localidad')} permitirNuevo editable={editando} estilo={{ flex: 1 }} />
          <Selector etiqueta="Genero:" valor={p.genero} opciones={GENEROS} alCambiar={cambiar('genero')} editable={editando} estilo={{ flex: 1 }} />
        </Fila>
        <Campo etiqueta="Dirección:" valor={p.direccion} alCambiar={cambiar('direccion')} editable={editando} />
        <Campo etiqueta="Condicion y tratamiento:" valor={p.condicion_tratamiento} alCambiar={cambiar('condicion_tratamiento')} multilinea editable={editando} />
        <Campo etiqueta="Descripción:" valor={p.descripcion} alCambiar={cambiar('descripcion')} multilinea editable={editando}
          placeholder="Personalidad, gustos, actitud, afección médica…" />
        <Selector etiqueta="Cuidador/a:" valor={p.id_cuidador} opciones={cuidadores} alCambiar={cambiar('id_cuidador')} editable={editando} />
        <Selector etiqueta="Jurisdicción (para saber qué feriados locales le tocan):" valor={p.jurisdiccion} opciones={JURISDICCIONES} alCambiar={cambiar('jurisdiccion')} editable={editando} />

        <View style={{ height: 2, backgroundColor: colores.oscuro, marginVertical: 8 }} />
        <Text style={{ fontSize: letra(16), color: colores.texto, fontWeight: '700', marginBottom: 6 }}>Obra social y emergencias</Text>
        <Fila>
          <Campo etiqueta="Obra social:" valor={p.obra_social} alCambiar={cambiar('obra_social')} editable={editando} estilo={{ flex: 1 }} />
          <Campo etiqueta="N° de afiliado:" valor={p.nro_afiliado} alCambiar={cambiar('nro_afiliado')} editable={editando} estilo={{ flex: 1 }} />
        </Fila>
        <Fila>
          <Campo etiqueta="Servicio de emergencias (ambulancia):" valor={p.emergencia_servicio} alCambiar={cambiar('emergencia_servicio')} editable={editando} placeholder="Ej: el de su obra social" estilo={{ flex: 1 }} />
          <Campo etiqueta="Teléfono de emergencias:" valor={p.emergencia_telefono} alCambiar={cambiar('emergencia_telefono')} teclado="phone-pad" editable={editando} estilo={{ flex: 1 }} />
        </Fila>
        {!editando && p.emergencia_telefono ? (
          <Boton texto={`LLAMAR A EMERGENCIAS${p.emergencia_servicio ? ` (${p.emergencia_servicio})` : ''}`} variante="rojo"
            alTocar={() => Linking.openURL(`tel:${String(p.emergencia_telefono).replace(/[^\d+*#]/g, '')}`)} estilo={{ marginBottom: 10 }} />
        ) : null}

        {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
        {editando ? (
          <Fila estilo={{ marginTop: 6 }}>
            <Boton texto="Cancelar" variante="rojo" grande alTocar={() => (esNuevo ? navigation.goBack() : (setEditando(false), setFamiliares(familiaresDe(existente.id).map((f) => ({ ...f }))), setQuitados([])))} />
            <Boton texto={esNuevo ? 'Agregar' : 'Guardar'} grande alTocar={guardarTodo} />
          </Fila>
        ) : (
          <Fila estilo={{ marginTop: 6 }}>
            <Boton texto="Eliminar" variante="rojo" grande alTocar={() => setConfirmar(true)} />
            <Boton texto="Editar" grande alTocar={() => setEditando(true)} />
          </Fila>
        )}
      </Tarjeta>

      {!esNuevo ? (
        <Tarjeta>
          <TarifasPaciente idPaciente={existente.id} />
        </Tarjeta>
      ) : null}

      {!esNuevo ? (
        <Boton texto="+ Nueva guardia para este paciente" variante="claro" alTocar={() => navigation.navigate('Guardia', { id_paciente: existente.id })} />
      ) : null}

      <ModalConfirmar visible={confirmar} titulo="Eliminar paciente" mensaje="Se borran también sus familiares. Las guardias ya hechas se conservan en los informes."
        textoSi="Eliminar" alCerrar={() => setConfirmar(false)}
        alConfirmar={async () => { setConfirmar(false); await eliminar('pacientes', existente.id); navigation.goBack(); }} />
    </Pantalla>
  );
}
