// explicación del archivo: registrar (o corregir) un pago. Con un cuidador elegido, suma solo las guardias que faltan pagar:
// horas y monto salen calculados y los datos de la cuenta se completan desde su perfil. Pocos pasos: elegir, revisar, Guardar.
import React, { useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '../components/TextoBase';
import Pantalla from '../components/Pantalla';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Tarjeta, Texto, Titulo } from '../components/ui';
import Comprobantes, { ElegirComprobante } from '../components/Comprobantes';
import { colores, letra } from '../components/tema';
import { useDatos } from '../context/DatosContext';
import { MEDIOS_CUIDADORA, MEDIOS_PAGO, deFechaTexto, dinero, fechaLarga, guardiaParaPagar, horasDeGuardia, horasDobles, hoy, importeDeGuardia, leerNumero, numeroCorto, rangoGuardia, redondear } from '../services/calculos.js';
import { nuevoId } from '../services/ids.js';
import { compartirRecibo } from '../services/pdf.js';

const OTRO = '__otro__';
const aFechaTexto = (iso) => (iso ? fechaLarga(iso) : '');

export default function PagoScreen({ navigation, route }) {
  const { datos, config, guardarVarios, guardarComprobante, eliminar, nombrePaciente, ahora } = useDatos();
  const existente = route.params?.id ? datos.pagos.find((p) => p.id === route.params.id) : null;
  const idInicial = existente ? (existente.id_cuidador || OTRO) : (route.params?.id_cuidador || null);
  const [quien, setQuien] = useState(idInicial);
  const cuidador = datos.cuidadores.find((c) => c.id === quien) || datos.todosCuidadores.find((c) => c.id === quien);

  // Guardias que se pueden incluir: las pendientes del cuidador + las que ya estaban en este pago.
  const candidatas = useMemo(() => (quien && quien !== OTRO
    ? datos.guardias.filter((g) => g.id_cuidador === quien && (guardiaParaPagar(g, ahora) || (existente && g.id_pago === existente.id)))
      .sort((a, b) => (a.ingreso < b.ingreso ? -1 : 1))
    : []), [quien, datos.guardias, existente, ahora]);
  const [elegidas, setElegidas] = useState(() => new Set(existente ? datos.guardias.filter((g) => g.id_pago === existente.id).map((g) => g.id) : candidatas.filter((g) => !route.params?.id_guardia || g.id === route.params.id_guardia).map((g) => g.id)));
  const [montoManual, setMontoManual] = useState(existente ? numeroCorto(existente.monto) : '');
  const [p, setP] = useState(() => ({
    titular_cuenta: existente?.titular_cuenta ?? cuidador?.titular_cuenta ?? cuidador?.nombre_completo ?? '',
    cuenta_banco: existente?.cuenta_banco ?? cuidador?.cuenta_banco ?? cuidador?.alias_pago ?? '',
    fecha: aFechaTexto(existente?.fecha || hoy(ahora)),
    // A una cuidadora hay que elegir siempre transferencia o efectivo: ella lo ve en su app.
    medio: existente?.medio ?? '',
    pagado_por: existente?.pagado_por ?? '',
    concepto: existente?.concepto ?? config.concepto_pago ?? 'Honorarios',
    cuenta: existente?.cuenta ?? config.cuenta_agencia ?? '',
    notas: existente?.notas ?? '',
    horas: existente?.horas ? numeroCorto(existente.horas) : ''
  }));
  const [comprobante, setComprobante] = useState(null); // el que se sube junto con un pago nuevo
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [armandoRecibo, setArmandoRecibo] = useState(false);
  if (route.params?.id && !existente) return <Pantalla><Titulo>Pago</Titulo><Texto>Este pago ya no existe.</Texto></Pantalla>;

  const cambiar = (campo) => (valor) => { setError(''); setP((x) => ({ ...x, [campo]: valor })); };
  const elegirQuien = (id) => {
    setQuien(id);
    const c = datos.cuidadores.find((x) => x.id === id);
    const nuevas = id && id !== OTRO ? datos.guardias.filter((g) => g.id_cuidador === id && guardiaParaPagar(g, ahora)) : [];
    setElegidas(new Set(nuevas.map((g) => g.id)));
    setMontoManual('');
    setP((x) => ({ ...x, titular_cuenta: c ? (c.titular_cuenta || c.nombre_completo) : '', cuenta_banco: c ? (c.cuenta_banco || c.alias_pago || '') : '' }));
  };
  const alternar = (id) => { const s = new Set(elegidas); if (s.has(id)) s.delete(id); else s.add(id); setElegidas(s); setMontoManual(''); };

  const seleccion = candidatas.filter((g) => elegidas.has(g.id));
  const horasCalc = redondear(seleccion.reduce((s, g) => s + horasDeGuardia(g), 0));
  const montoCalc = redondear(seleccion.reduce((s, g) => s + importeDeGuardia(g), 0));
  const doblesCalc = redondear(seleccion.reduce((s, g) => s + horasDobles(g), 0));
  const monto = montoManual !== '' ? leerNumero(montoManual) : (quien && quien !== OTRO ? montoCalc : null);
  const [idNuevo] = useState(nuevoId);
  const aCuidadora = Boolean(quien && quien !== OTRO);
  const aQuien = String(cuidador?.nombre_completo || p.titular_cuenta || '').trim().slice(0, 120);
  const quienesPagan = [...new Set(datos.pagos.map((x) => x.pagado_por).filter(Boolean))].sort();
  // Un pago viejo puede tener otro medio (Mercado Pago, por ejemplo): se sigue mostrando.
  const medios = aCuidadora ? [...MEDIOS_CUIDADORA, ...(existente?.medio && !MEDIOS_CUIDADORA.some((m) => m.valor === existente.medio) ? [existente.medio] : [])] : MEDIOS_PAGO;
  const conComprobante = Boolean(existente) && datos.comprobantes.some((c) => c.id_pago === existente.id && !c.anulado_en);
  const cuentas = [...new Set([config.cuenta_agencia, ...datos.pagos.map((x) => x.cuenta)].filter(Boolean))];
  const conceptos = [...new Set(['Honorarios', 'Viáticos', 'Adelanto', 'Aguinaldo', ...datos.pagos.map((x) => x.concepto)].filter(Boolean))];

  const guardarPago = async () => {
    setError('');
    const fecha = deFechaTexto(p.fecha);
    if (!quien) { setError('Elegí a quién se le paga.'); return; }
    if (!String(p.titular_cuenta).trim()) { setError('Falta el titular de la cuenta.'); return; }
    if (!fecha) { setError('La fecha va como dd/mm/aaaa.'); return; }
    if (monto === null || monto <= 0) { setError('El monto no es válido.'); return; }
    if (!p.medio) { setError('Elegí si se pagó por transferencia o en efectivo.'); return; }
    if (aCuidadora && !String(p.pagado_por || '').trim()) { setError('Elegí quién hizo el pago (la cuidadora lo ve en su app).'); return; }
    setGuardando(true);
    try {
      const id = existente?.id || idNuevo;
      const desde = seleccion[0]?.ingreso?.slice(0, 10) || null;
      const hasta = seleccion.length ? seleccion[seleccion.length - 1].ingreso.slice(0, 10) : null;
      const horas = seleccion.length ? horasCalc : leerNumero(p.horas);
      const liberar = existente ? datos.guardias.filter((g) => g.id_pago === id && !elegidas.has(g.id)) : [];
      await guardarVarios([
        {
          tabla: 'pagos',
          datos: {
            id, id_cuidador: quien === OTRO ? null : quien, titular_cuenta: p.titular_cuenta.trim(), cuenta_banco: p.cuenta_banco, fecha,
            monto: redondear(monto), horas, medio: p.medio, pagado_por: String(p.pagado_por || '').trim().slice(0, 80) || null, concepto: p.concepto, cuenta: p.cuenta, notas: p.notas, periodo_desde: desde, periodo_hasta: hasta
          }
        },
        ...seleccion.filter((g) => g.id_pago !== id).map((g) => ({ tabla: 'guardias', datos: { ...g, id_pago: id } })),
        ...liberar.map((g) => ({ tabla: 'guardias', datos: { ...g, id_pago: null } }))
      ]);
      if (comprobante) await guardarComprobante({ ...comprobante, id_pago: id, a_quien: aQuien });
      navigation.goBack();
    } catch (e) { setError(`No se pudo guardar: ${e.message}`); setGuardando(false); }
  };

  const opcionesQuien = [...datos.cuidadores.map((c) => ({ valor: c.id, texto: c.nombre_completo })), { valor: OTRO, texto: 'Otro (no es un cuidador)' }];
  if (cuidador && !datos.cuidadores.some((c) => c.id === cuidador.id)) opcionesQuien.unshift({ valor: cuidador.id, texto: `${cuidador.nombre_completo} (de baja)` });

  return (
    <Pantalla>
      <Titulo>{existente ? 'Pago' : 'Registrar pago'}</Titulo>
      <Tarjeta>
        <Selector etiqueta="A quién se le paga:" valor={quien} opciones={opcionesQuien} alCambiar={elegirQuien} />
        {quien && quien !== OTRO ? (
          <View style={{ marginBottom: 10 }}>
            <Texto chico negrita>Guardias que incluye este pago:</Texto>
            {candidatas.length === 0 ? <Texto chico>No tiene guardias terminadas sin pagar.</Texto> : null}
            {candidatas.map((g) => (
              <TouchableOpacity key={g.id} onPress={() => alternar(g.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colores.blanco, borderRadius: 8, padding: 8, marginTop: 4 }}>
                <View style={{ width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: colores.oscuro, backgroundColor: elegidas.has(g.id) ? colores.oscuro : colores.blanco, alignItems: 'center', justifyContent: 'center' }}>
                  {elegidas.has(g.id) ? <Text style={{ color: colores.sobreOscuro, fontSize: letra(14), lineHeight: letra(16) }}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: letra(14) }}>{rangoGuardia(g)} · {numeroCorto(horasDeGuardia(g))} hs</Text>
                  <Text style={{ fontSize: letra(14), color: colores.gris }}>{nombrePaciente(g.id_paciente) || 'Sin paciente'} · {dinero(importeDeGuardia(g))}{horasDobles(g) ? ` (incluye ${numeroCorto(horasDobles(g))} h de feriado x2)` : ''}</Text>
                </View>
              </TouchableOpacity>
            ))}
            {candidatas.length ? <Texto estilo={{ marginTop: 6 }}>Suma: {numeroCorto(horasCalc)} hs{doblesCalc ? ` + ${numeroCorto(doblesCalc)} hs de feriado x2` : ''} = <Text style={{ fontWeight: '700' }}>{dinero(montoCalc)}</Text></Texto> : null}
          </View>
        ) : null}
        <Campo etiqueta="Titular cuenta:" valor={p.titular_cuenta} alCambiar={cambiar('titular_cuenta')} />
        <Campo etiqueta="N° cuenta y banco:" valor={p.cuenta_banco} alCambiar={cambiar('cuenta_banco')} />
        <Fila>
          <Campo etiqueta="Fecha (dd/mm/aaaa):" valor={p.fecha} alCambiar={cambiar('fecha')} teclado="numbers-and-punctuation" estilo={{ flex: 1 }} />
          <Campo etiqueta="$ Monto:" valor={montoManual !== '' ? montoManual : (monto !== null ? numeroCorto(monto) : '')} alCambiar={setMontoManual} teclado="decimal-pad" estilo={{ flex: 1 }} />
        </Fila>
        {quien === OTRO || !candidatas.length ? <Campo etiqueta="Horas (opcional):" valor={p.horas} alCambiar={cambiar('horas')} teclado="decimal-pad" /> : null}
        <Fila>
          <Selector etiqueta="Cómo se pagó:" valor={p.medio} opciones={medios} alCambiar={cambiar('medio')} permitirNuevo={!aCuidadora} vacio={false} estilo={{ flex: 1 }} />
          <Selector etiqueta="Concepto:" valor={p.concepto} opciones={conceptos} alCambiar={cambiar('concepto')} permitirNuevo estilo={{ flex: 1 }} />
        </Fila>
        <Selector etiqueta="Quién hizo el pago:" valor={p.pagado_por} opciones={quienesPagan} alCambiar={cambiar('pagado_por')} permitirNuevo vacio={!aCuidadora} placeholder="Elegir o escribir el nombre" />
        {aCuidadora ? <Texto chico estilo={{ marginBottom: 10 }}>La cuidadora ve en su app la fecha, el monto, cómo se pagó y quién pagó.</Texto> : null}
        <Selector etiqueta="Cuenta (desde dónde se paga):" valor={p.cuenta} opciones={cuentas} alCambiar={cambiar('cuenta')} permitirNuevo />
        <Campo etiqueta="Notas:" valor={p.notas} alCambiar={cambiar('notas')} multilinea />
        {existente ? null : (
          <View style={{ marginBottom: 12 }}>
            <Texto negrita>Comprobante de pago (opcional)</Texto>
            <Texto chico estilo={{ marginBottom: 6 }}>Solo se ve en esta app. La foto se convierte en PDF. Después de guardar no se puede cambiar.</Texto>
            {comprobante ? (
              <Fila><Texto chico estilo={{ flexShrink: 1 }}>{comprobante.nombre}, para {aQuien || '…'}</Texto><Boton texto="Quitar" chico variante="claro" alTocar={() => setComprobante(null)} /></Fila>
            ) : <ElegirComprobante texto="+ Agregar foto o PDF" alElegir={setComprobante} />}
          </View>
        )}
        {error ? <Text style={{ color: colores.rojo, backgroundColor: colores.blanco, padding: 6, borderRadius: 6, marginBottom: 8 }}>{error}</Text> : null}
        <Fila>
          {existente ? <Boton texto="Eliminar" variante="rojo" grande alTocar={() => (conComprobante ? setError('Este pago tiene un comprobante. Para eliminarlo, primero anulá el comprobante (más abajo).') : setConfirmar(true))} /> : <Boton texto="Cancelar" variante="rojo" grande alTocar={() => navigation.goBack()} />}
          <Boton texto={guardando ? 'Guardando…' : 'Guardar'} grande desactivado={guardando} alTocar={guardarPago} />
        </Fila>
      </Tarjeta>
      {existente ? <Tarjeta><Comprobantes pago={existente} aQuien={aQuien} /></Tarjeta> : null}
      {existente ? (
        <Boton texto={armandoRecibo ? 'Armando el recibo…' : 'Recibo para firmar (PDF)'} variante="claro" desactivado={armandoRecibo}
          alTocar={async () => {
            setArmandoRecibo(true);
            try {
              await compartirRecibo(existente, {
                cuidador, nombrePaciente, agencia: config.nombre_agencia || '',
                guardias: datos.guardias.filter((g) => g.id_pago === existente.id).sort((a, b) => (a.ingreso < b.ingreso ? -1 : 1))
              });
            } catch (e) {
              setError(`No se pudo armar el recibo: ${e.message}`);
            } finally {
              setArmandoRecibo(false);
            }
          }} />
      ) : null}
      <ModalConfirmar visible={confirmar} titulo="Eliminar pago" mensaje="Las guardias de este pago vuelven a quedar para pagar." textoSi="Eliminar"
        alCerrar={() => setConfirmar(false)} alConfirmar={async () => { setConfirmar(false); await eliminar('pagos', existente.id); navigation.goBack(); }} />
    </Pantalla>
  );
}
