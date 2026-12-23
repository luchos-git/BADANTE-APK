// explicación del archivo: configuración: tamaño de letra y modo claro/oscuro, sincronización (estado y errores), feriados,
// día de corte de las quincenas y datos por defecto de los pagos. El valor de la hora ya no es general: cada paciente tiene su tarifa.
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
import { MEDIOS_PAGO } from '../services/calculos.js';

const NOMBRES_TABLA = { cuidadores: 'Cuidador', pacientes: 'Paciente', familiares: 'Familiar', guardias: 'Guardia', pagos: 'Pago', notas_informe: 'Notas', configuracion: 'Configuración', tarifas: 'Tarifa', feriados: 'Feriado' };

export default function ConfiguracionScreen({ navigation }) {
  const { config, guardarConfig, servidor, conServidor, sync, sincronizar, vaciarCelular, diaCorte, datos } = useDatos();
  const actualizacion = useActualizacion();
  const version = infoVersion();
  const [valores, setValores] = useState({});
  const [aviso, setAviso] = useState('');
  const [errores, setErrores] = useState([]);
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);

  useEffect(() => {
    setValores({
      dia_corte: String(diaCorte), medio_pago: config.medio_pago,
      concepto_pago: config.concepto_pago, cuenta_agencia: config.cuenta_agencia, nombre_agencia: config.nombre_agencia || ''
    });
  }, [config]);
  useEffect(() => { baseLocal.erroresPendientes().then(setErrores).catch(() => {}); }, [sync]);

  const guardarValores = async () => {
    setAviso('');
    const dia = Number(valores.dia_corte);
    if (!Number.isInteger(dia) || dia < 1 || dia > 27) { setAviso('El día de corte va de 1 a 27.'); return; }
    await guardarConfig({ ...valores, dia_corte: dia });
    setAviso('Guardado.');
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
        <Texto chico estilo={{ marginBottom: 8 }}>Ya no hay un valor de hora general: cada paciente tiene su tarifa (lo que paga la familia y el % de la cuidadora) en su ficha.</Texto>
        <Campo etiqueta="Nombre de la agencia (aparece en los recibos):" valor={valores.nombre_agencia} alCambiar={(v) => setValores({ ...valores, nombre_agencia: v })} />
        <Campo etiqueta="Día de corte de la quincena (solo para los informes por quincena):" valor={valores.dia_corte} alCambiar={(v) => setValores({ ...valores, dia_corte: v })} teclado="number-pad" maximo={2} />
        <Texto chico estilo={{ marginTop: -6, marginBottom: 8 }}>Quincenas del 1 al {valores.dia_corte || '?'} y del {Number(valores.dia_corte) + 1 || '?'} a fin de mes. Los pagos a las cuidadoras son semanales (lunes a domingo).</Texto>
        <Fila>
          <Selector etiqueta="Medio por defecto:" valor={valores.medio_pago} opciones={MEDIOS_PAGO} permitirNuevo alCambiar={(v) => setValores({ ...valores, medio_pago: v })} estilo={{ flex: 1 }} />
          <Campo etiqueta="Concepto por defecto:" valor={valores.concepto_pago} alCambiar={(v) => setValores({ ...valores, concepto_pago: v })} estilo={{ flex: 1 }} />
        </Fila>
        <Campo etiqueta="Cuenta de la agencia (desde dónde se paga):" valor={valores.cuenta_agencia} alCambiar={(v) => setValores({ ...valores, cuenta_agencia: v })} placeholder="Banco y n° de cuenta" />
        {aviso ? <Texto chico estilo={{ marginBottom: 6 }}>{aviso}</Texto> : null}
        <Boton texto="Guardar valores" alTocar={guardarValores} />
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Feriados (se pagan doble)</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>{datos.feriados.length} feriados cargados. Las horas trabajadas en un feriado o puente se pagan x2 a la cuidadora y se cobran x2 a la familia.</Texto>
        <Boton texto="Ver y cargar feriados" chico alTocar={() => navigation.navigate('Feriados')} estilo={{ alignSelf: 'flex-start' }} />
      </Tarjeta>

      <Tarjeta>
        <Texto negrita>Avisos</Texto>
        <Texto chico estilo={{ marginBottom: 8 }}>La app avisa los lunes a las 9 (cerró la semana: cuánto hay para pagar), los viernes a las 9 si quedó algo sin pagar, y una vez por día al abrirla si hay pagos pendientes.</Texto>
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
