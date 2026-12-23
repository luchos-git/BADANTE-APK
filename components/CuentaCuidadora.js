// explicación del archivo: cuenta de una cuidadora para SU app: crearla, darle un código, bloquearla o liberar su celular.
// Se usa en la ficha del cuidador/a y en la pantalla "Cuentas de cuidadoras".
import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { Text } from './TextoBase';
import { Boton, Fila, ModalConfirmar, Texto } from './ui';
import { colores, espacio, fuenteTitulo, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { bloquearCuenta, cuando, desbloquearCuenta, liberarCelular, mensajeCodigo, pedirCodigo, textoEstado } from '../services/cuentas.js';

const PREGUNTAS = {
  bloquear: { titulo: 'Bloquear la cuenta', mensaje: 'Se cierra su sesión y no puede ver nada hasta que la desbloquees. Sus guardias y pagos no se borran.', si: 'Bloquear', hacer: bloquearCuenta },
  desbloquear: { titulo: 'Desbloquear la cuenta', mensaje: 'Va a poder entrar otra vez desde su celular, con su PIN.', si: 'Desbloquear', hacer: desbloquearCuenta },
  liberar: { titulo: 'Liberar el celular', mensaje: 'El celular deja de estar a su nombre y se cierra su sesión. Usalo si ese celular lo va a usar otra cuidadora. Para volver a entrar va a necesitar un código nuevo.', si: 'Liberar', hacer: liberarCelular }
};

export default function CuentaCuidadora({ cuidador, cuenta, alCambiar }) {
  const { sync, sincronizar } = useDatos();
  const [codigo, setCodigo] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [pregunta, setPregunta] = useState(null);

  const hacer = async (trabajo) => {
    setError('');
    setOcupado(true);
    try {
      await trabajo();
      await alCambiar?.();
    } catch (e) {
      setError(e.sinConexion ? 'Para esto hace falta internet. Probá de nuevo en un rato.' : e.message);
    } finally {
      setOcupado(false);
    }
  };
  const darCodigo = () => hacer(async () => {
    // Si la cuidadora se acaba de cargar, primero tiene que llegar al servidor.
    if (sync.pendientes) await sincronizar('manual');
    setCodigo(await pedirCodigo(cuidador.id));
  });
  const confirmar = () => {
    const { hacer: accion } = PREGUNTAS[pregunta];
    setPregunta(null);
    setCodigo(null);
    hacer(() => accion(cuidador.id));
  };

  const bloqueada = cuenta?.estado === 'bloqueada';
  const p = PREGUNTAS[pregunta] || {};
  return (
    <View>
      <Texto negrita estilo={bloqueada ? { color: colores.rojo } : null}>{textoEstado(cuenta)}</Texto>
      {bloqueada ? <Texto chico>{cuando(cuenta.bloqueada)}. {cuenta.motivo}</Texto> : null}
      {cuenta?.dispositivo ? <Texto chico>Celular registrado: {cuenta.dispositivo} (desde el {cuando(cuenta.registrado)})</Texto> : null}
      {cuenta?.ultimo_uso ? <Texto chico>Última vez que usó la app: {cuando(cuenta.ultimo_uso)}</Texto> : null}

      {codigo ? (
        <View style={{ backgroundColor: colores.blanco, borderRadius: 12, padding: espacio(12), marginTop: espacio(10) }}>
          <Text style={{ textAlign: 'center', color: colores.texto, fontSize: letra(14) }}>Código para {cuidador.nombre_completo}</Text>
          <Text selectable style={{ textAlign: 'center', color: colores.acento, fontFamily: fuenteTitulo, fontSize: letra(32), letterSpacing: 2, marginVertical: espacio(6) }}>{codigo.codigo}</Text>
          <Text style={{ textAlign: 'center', color: colores.texto, fontSize: letra(14) }}>
            Sirve una sola vez y vence en {codigo.horas} horas. Mandáselo solo a ella: quien lo tenga puede entrar a su cuenta.
          </Text>
          <Boton texto="Mandar por WhatsApp u otra app" alTocar={() => Share.share({ message: mensajeCodigo(cuidador.nombre_completo, codigo) }).catch(() => {})} estilo={{ marginTop: espacio(10) }} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colores.rojo, fontSize: letra(14), marginTop: espacio(8) }}>{error}</Text> : null}

      {cuenta?.dispositivo && !bloqueada ? <Texto chico estilo={{ marginTop: espacio(8) }}>Si cambió de celular o se olvidó el PIN, dale un código nuevo.</Texto> : null}

      <Fila separar={false} estilo={{ marginTop: espacio(12) }}>
        {bloqueada
          ? <Boton texto="Desbloquear" chico desactivado={ocupado} alTocar={() => setPregunta('desbloquear')} />
          : <Boton texto={ocupado ? 'Un momento…' : !cuenta ? 'Crear cuenta' : 'Dar un código nuevo'} chico desactivado={ocupado} alTocar={darCodigo} />}
        {cuenta && !bloqueada ? <Boton texto="Bloquear" chico variante="rojo" desactivado={ocupado} alTocar={() => setPregunta('bloquear')} /> : null}
        {cuenta?.dispositivo ? <Boton texto="Liberar celular" chico variante="claro" desactivado={ocupado} alTocar={() => setPregunta('liberar')} /> : null}
      </Fila>

      <ModalConfirmar visible={Boolean(pregunta)} titulo={p.titulo} mensaje={p.mensaje} textoSi={p.si} peligro={pregunta !== 'desbloquear'}
        alCerrar={() => setPregunta(null)} alConfirmar={confirmar} />
    </View>
  );
}
