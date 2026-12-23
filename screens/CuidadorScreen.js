// explicación del archivo: perfil del cuidador/a ("Más info"): datos, CV, contador de horas, editar y eliminar; abajo, "Asignar guardia" y sus guardias
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import FormCuidador from '../components/FormCuidador';
import CuentaCuidadora from '../components/CuentaCuidadora';
import CvCuidador, { FotoCuidador } from '../components/CvCuidador';
import { Boton, Campo, EtiquetaEstado, Fila, ModalConfirmar, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores, espacio } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import {
  dinero, estadoDePersona, estadoGuardia, guardiaActual, guardiaParaPagar, horasDeGuardia, importeDeGuardia,
  numeroCorto, periodoMes, enPeriodo, rangoGuardia
} from '../services/calculos.js';
import { leerCuentas } from '../services/cuentas.js';

const Dato = ({ etiqueta, valor, ancho = 1 }) => (
  <Campo etiqueta={etiqueta} valor={valor ?? ''} editable={false} estilo={{ flex: ancho }} />
);

export default function CuidadorScreen({ navigation, route }) {
  const { datos, guardiasDeCuidador, nombrePaciente, localidades, guardar, eliminar, ahora, guardarCv, conCuentas } = useDatos();
  const c = datos.cuidadores.find((x) => x.id === route.params?.id);
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  // Cuenta para la app de cuidadoras (se lee del servidor): undefined = buscando, null = no tiene, false = no se pudo leer.
  const [cuenta, setCuenta] = useState(undefined);
  const cargarCuenta = useCallback(async () => {
    if (!conCuentas || !c?.id) return;
    try { setCuenta((await leerCuentas()).cuentas.find((x) => x.id_cuidador === c.id) || null); } catch { setCuenta(false); }
  }, [conCuentas, c?.id]);
  useEffect(() => { cargarCuenta(); }, [cargarCuenta]);
  const guardias = c ? guardiasDeCuidador(c.id) : [];
  const actual = guardiaActual(guardias, ahora);

  const contador = useMemo(() => {
    const mes = periodoMes(ahora.getFullYear(), ahora.getMonth() + 1);
    const horasMes = guardias.filter((g) => enPeriodo(g.ingreso, mes)).reduce((s, g) => s + horasDeGuardia(g), 0);
    const total = guardias.reduce((s, g) => s + horasDeGuardia(g), 0);
    const aPagar = guardias.filter((g) => guardiaParaPagar(g, ahora));
    const importe = aPagar.reduce((s, g) => s + importeDeGuardia(g), 0);
    return { horasMes, total, aPagar: aPagar.length, importe };
  }, [guardias, ahora]);

  if (!c) {
    return <Pantalla><Titulo>Cuidadores</Titulo><Texto>Este cuidador ya no existe.</Texto></Pantalla>;
  }

  if (editando) {
    return (
      <Pantalla>
        <Titulo>Cuidadores</Titulo>
        <Tarjeta>
          <FormCuidador inicial={c} localidades={localidades} textoGuardar="Guardar" alCancelar={() => setEditando(false)}
            alGuardar={async (cambios, elegido) => {
              await guardar('cuidadores', { ...cambios, id: c.id });
              if (elegido) await guardarCv(c.id, elegido);
              setEditando(false);
            }} />
        </Tarjeta>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Titulo>Cuidadores</Titulo>
      <Tarjeta>
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <FotoCuidador id={c.id} nombre={c.nombre_completo} />
          <View style={{ marginTop: 6 }}><EtiquetaEstado estado={estadoDePersona(guardias, ahora)} /></View>
        </View>
        <Dato etiqueta="Nombre Completo:" valor={c.nombre_completo} />
        <Fila><Dato etiqueta="Edad:" valor={c.edad} /><Dato etiqueta="Altura:" valor={c.altura ? `${Number(c.altura).toFixed(2).replace('.', ',')} m` : ''} /></Fila>
        <Fila>
          <View style={{ flex: 1 }}>
            <Dato etiqueta="Num telefono:" valor={c.telefono} />
            {c.telefono ? <Text style={{ color: colores.azul, marginTop: -6, marginBottom: 6 }} onPress={() => Linking.openURL(`tel:${c.telefono.replace(/[^\d+]/g, '')}`)}>Llamar</Text> : null}
          </View>
          <Dato etiqueta="Alias de pago:" valor={c.alias_pago} />
        </Fila>
        <Dato etiqueta="Experiencia:" valor={c.experiencia} />
        <Fila><Dato etiqueta="Localidad:" valor={c.localidad} /><Dato etiqueta="Genero:" valor={c.genero} /></Fila>
        <Campo etiqueta="Descripción:" valor={c.descripcion || ''} editable={false} multilinea />
        <CvCuidador cuidador={c} />
        <Texto chico negrita>Horas:</Texto>
        <Texto chico>Este mes: {numeroCorto(contador.horasMes)} hs · Total: {numeroCorto(contador.total)} hs</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>Para pagar: {contador.aPagar} guardia(s) · {dinero(contador.importe)}</Texto>
        {c.titular_cuenta || c.cuenta_banco ? <Texto chico estilo={{ marginBottom: 8 }}>Cuenta: {c.titular_cuenta} {c.cuenta_banco ? `· ${c.cuenta_banco}` : ''}</Texto> : null}

        <Fila estilo={{ marginTop: espacio(20) }}>
          <Boton texto="Eliminar" variante="rojo" grande alTocar={() => setConfirmar(true)} />
          <Boton texto="Editar" grande alTocar={() => setEditando(true)} />
        </Fila>
      </Tarjeta>

      {conCuentas ? (
        <>
          <Titulo>Cuenta para su app</Titulo>
          <Tarjeta>
            {cuenta === undefined ? <Texto chico>Buscando su cuenta…</Texto> : null}
            {cuenta === false ? <Texto chico>Para ver su cuenta hace falta internet.</Texto> : null}
            {cuenta === null || cuenta ? <CuentaCuidadora cuidador={c} cuenta={cuenta} alCambiar={cargarCuenta} /> : null}
          </Tarjeta>
        </>
      ) : null}

      {/* Asignar guardia va aparte, abajo del perfil, para no mezclarlo con los datos del cuidador/a. */}
      <Titulo>Guardias</Titulo>
      <Tarjeta>
        {actual && estadoGuardia(actual, ahora) !== 'finalizada' ? (
          <Texto estilo={{ marginBottom: espacio(10) }}>
            {estadoGuardia(actual, ahora) === 'activa' ? 'Ahora está de guardia' : 'Próxima guardia'}: {rangoGuardia(actual)}
            {actual.id_paciente ? ` con ${nombrePaciente(actual.id_paciente)}` : ''}
          </Texto>
        ) : (
          <Texto estilo={{ marginBottom: espacio(10) }}>No tiene una guardia en curso.</Texto>
        )}
        <Boton texto="Asignar guardia" grande alTocar={() => navigation.navigate('Guardia', { id_cuidador: c.id })} />
        <Texto chico estilo={{ marginTop: espacio(8), textAlign: 'center' }}>
          (se abre una pantalla para elegir el paciente, el día y el horario)
        </Texto>
      </Tarjeta>
      {guardias.length ? <Texto negrita estilo={{ marginTop: espacio(6), marginBottom: espacio(10) }}>Guardias cargadas ({guardias.length}):</Texto> : null}
      {guardias.slice(0, 30).map((g) => (
        <TouchableOpacity key={g.id} onPress={() => navigation.navigate('Guardia', { id: g.id })}>
          <Tarjeta>
            <Texto>{rangoGuardia(g)}</Texto>
            <Texto chico>{nombrePaciente(g.id_paciente) || 'Sin paciente'} · {g.localidad || ''} · {g.tipo_guardia}</Texto>
            <Fila>
              <EtiquetaEstado estado={estadoGuardia(g, ahora)} />
              <Texto chico>{numeroCorto(horasDeGuardia(g))} hs · {g.id_pago ? 'pagada' : 'sin pagar'}</Texto>
            </Fila>
          </Tarjeta>
        </TouchableOpacity>
      ))}

      <ModalConfirmar
        visible={confirmar}
        titulo="Eliminar cuidador/a"
        mensaje={guardias.length ? 'Tiene guardias cargadas: se da de baja pero se conserva su historial y sus pagos.' : '¿Seguro? Se borra de todos los celulares.'}
        textoSi="Eliminar"
        alCerrar={() => setConfirmar(false)}
        alConfirmar={async () => { setConfirmar(false); await eliminar('cuidadores', c.id); navigation.goBack(); }}
      />
    </Pantalla>
  );
}
