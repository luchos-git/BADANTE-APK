// explicación del archivo: configuración: tamaño de letra y modo claro/oscuro, sincronización (estado y errores), valor de la hora, día de corte y datos por defecto de los pagos
import React, { useEffect, useState } from 'react';
import { Text } from '../components/TextoBase';
import Pantalla, { textoSync } from '../components/Pantalla';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import { colores, letra } from '../components/tema';
import AjustesVista from '../components/AjustesVista';
import { useDatos } from '../context/DatosContext';
import * as baseLocal from '../services/baseLocal.js';
import { pedirPermiso } from '../services/avisos.js';
import { aplicarActualizacion, buscarActualizacion, infoVersion, useActualizacion } from '../services/actualizaciones.js';
import { MEDIOS_PAGO, dinero, leerNumero, numeroCorto } from '../services/calculos.js';

const NOMBRES_TABLA = { cuidadores: 'Cuidador', pacientes: 'Paciente', familiares: 'Familiar', guardias: 'Guardia', pagos: 'Pago', notas_informe: 'Notas', configuracion: 'Configuración' };

export default function ConfiguracionScreen({ navigation }) {
  const { config, guardarConfig, servidor, conServidor, sync, sincronizar, vaciarCelular, valorHora, diaCorte } = useDatos();
  const actualizacion = useActualizacion();
  const version = infoVersion();
  const [valores, setValores] = useState({});
  const [aviso, setAviso] = useState('');
  const [errores, setErrores] = useState([]);
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);

  useEffect(() => {
    setValores({
      valor_hora: numeroCorto(valorHora), dia_corte: String(diaCorte), medio_pago: config.medio_pago,
      concepto_pago: config.concepto_pago, cuenta_agencia: config.cuenta_agencia
    });
  }, [config]);
  useEffect(() => { baseLocal.erroresPendientes().then(setErrores).catch(() => {}); }, [sync]);

  // Si no se tocó el campo, se conserva el valor exacto (100000/24) y no el redondeado que se muestra.
  const vh = valores.valor_hora === numeroCorto(valorHora) ? valorHora : leerNumero(valores.valor_hora);
  const guardarValores = async () => {
    setAviso('');
    const dia = Number(valores.dia_corte);
    if (vh === null || vh <= 0) { setAviso('El valor de la hora no es válido. Podés escribir 100000/24.'); return; }
    if (!Number.isInteger(dia) || dia < 1 || dia > 27) { setAviso('El día de corte va de 1 a 27.'); return; }
    await guardarConfig({ ...valores, valor_hora: vh, dia_corte: dia });
    setAviso('Guardado. Se aplica a las guardias nuevas (las cargadas conservan su valor).');
  };

  return (
    <Pantalla>
      <Titulo>Configuración</Titulo>

      <AjustesVista />

      <Tarjeta>
        <Texto negrita>Sincronización</Texto>
        <Texto chico>{textoSync(sync) || 'Sin datos todavía'}</Texto>
        <Texto chico>App compartida, sin cuentas. Servidor: {conServidor ? servidor : 'sin configurar (los datos quedan solo en este celular)'}</Texto>
        {sync.ultimaSync ? <Texto chico>Última vez: {new Date(sync.ultimaSync).toLocaleString('es-AR')}</Texto> : null}
        {sync.mensaje && !['al-dia'].includes(sync.fase) ? <Texto chico estilo={{ marginTop: 4 }}>{sync.mensaje}</Texto> : null}
        {errores.map((e) => (
          <Text key={`${e.tabla}${e.id}`} style={{ color: colores.rojo, fontSize: letra(14), marginTop: 4 }}>• {NOMBRES_TABLA[e.tabla] || e.tabla}: {e.error}</Text>
        ))}
        <Boton texto="Sincronizar ahora" chico alTocar={() => sincronizar('manual')} estilo={{ alignSelf: 'flex-start', marginTop: 8 }} />
        <Texto chico estilo={{ marginTop: 6 }}>
          La app guarda todo en el celular y se sincroniza sola al abrirla, al volver internet, después de cada cambio y cada 5 minutos.
          Si el servidor estaba dormido, el primer intento puede tardar hasta un minuto; mientras tanto se puede seguir trabajando.
        </Texto>
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Versión de la app</Texto>
        <Texto chico estilo={{ marginTop: 4 }}>{version.texto}</Texto>
        {actualizacion.mensaje ? <Texto chico estilo={{ marginTop: 4 }}>{actualizacion.mensaje}</Texto> : null}
        {version.activa ? (
          actualizacion.fase === 'lista'
            ? <Boton texto="Aplicar actualización" chico alTocar={aplicarActualizacion} estilo={{ alignSelf: 'flex-start', marginTop: 8 }} />
            : <Boton texto="Buscar actualización" chico alTocar={buscarActualizacion} estilo={{ alignSelf: 'flex-start', marginTop: 8 }} />
        ) : null}
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Valores de pago</Texto>
        <Campo etiqueta="Valor de la hora ($):" valor={valores.valor_hora} alCambiar={(v) => setValores({ ...valores, valor_hora: v })} teclado="decimal-pad" placeholder="100000/24" />
        {vh ? <Texto chico estilo={{ marginTop: -6, marginBottom: 8 }}>{dinero(vh)} la hora · guardia de 12 hs = {dinero(vh * 12)} · 24 hs = {dinero(vh * 24)}</Texto> : null}
        <Campo etiqueta="Día de corte de la quincena:" valor={valores.dia_corte} alCambiar={(v) => setValores({ ...valores, dia_corte: v })} teclado="number-pad" maximo={2} />
        <Texto chico estilo={{ marginTop: -6, marginBottom: 8 }}>Quincenas del 1 al {valores.dia_corte || '?'} y del {Number(valores.dia_corte) + 1 || '?'} a fin de mes. El aviso de pagos llega esos días a las 9.</Texto>
        <Fila>
          <Selector etiqueta="Medio por defecto:" valor={valores.medio_pago} opciones={MEDIOS_PAGO} permitirNuevo alCambiar={(v) => setValores({ ...valores, medio_pago: v })} estilo={{ flex: 1 }} />
          <Campo etiqueta="Concepto por defecto:" valor={valores.concepto_pago} alCambiar={(v) => setValores({ ...valores, concepto_pago: v })} estilo={{ flex: 1 }} />
        </Fila>
        <Campo etiqueta="Cuenta de la agencia (desde dónde se paga):" valor={valores.cuenta_agencia} alCambiar={(v) => setValores({ ...valores, cuenta_agencia: v })} placeholder="Banco y n° de cuenta" />
        {aviso ? <Texto chico estilo={{ marginBottom: 6 }}>{aviso}</Texto> : null}
        <Boton texto="Guardar valores" alTocar={guardarValores} />
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Avisos</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>La app avisa al cierre de cada quincena y una vez por día si hay guardias terminadas sin pagar.</Texto>
        <Boton texto="Permitir avisos" chico alTocar={async () => setAviso((await pedirPermiso()) ? 'Avisos activados.' : 'El celular no dio permiso. Activalos en los ajustes de la app.')} estilo={{ alignSelf: 'flex-start' }} />
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Este celular</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>Borra la copia de los datos de este celular y la vuelve a bajar del servidor. Lo que no se sincronizó se pierde.</Texto>
        <Boton texto="Borrar datos del celular" chico variante="rojo" desactivado={!conServidor} alTocar={() => setConfirmarVaciar(true)} estilo={{ alignSelf: 'flex-start' }} />
      </Tarjeta>

      <ModalConfirmar visible={confirmarVaciar} titulo="Borrar datos del celular"
        mensaje={sync.pendientes ? `Hay ${sync.pendientes} cambio(s) sin enviar que se van a perder.` : 'Se vuelve a bajar todo del servidor.'}
        textoSi="Borrar" alCerrar={() => setConfirmarVaciar(false)} alConfirmar={async () => { setConfirmarVaciar(false); await vaciarCelular(); }} />
    </Pantalla>
  );
}
