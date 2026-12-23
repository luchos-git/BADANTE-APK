// explicación del archivo: ventanas para cargar y corregir lo de Finanzas (gasto, ingreso, gasto fijo, compra en cuotas y categoría).
// Todas siguen la misma idea: pocos campos, explicados entre paréntesis, y la categoría se elige con un toque.
import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import SelectorFechaHora from './SelectorFechaHora';
import { Boton, Campo, Fila, ModalConfirmar, Selector, Texto, estilos } from './ui';
import { colores, espacio, letra } from './tema';
import { useDatos } from '../context/DatosContext';
import { MEDIOS_PAGO, dinero, hoy, leerNumero, numeroCorto } from '../services/calculos.js';
import { CATEGORIAS_SUGERIDAS, ICONOS, cambiarFijoDesde, claveMes, nombreMes, sumarMeses, terminarFijo, ultimoMesDeCuotas } from '../services/finanzas.js';

// ---------- piezas comunes ----------
function Ventana({ visible, titulo, children, alCerrar }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={alCerrar}>
      <View style={estilos.fondoModal}>
        <View style={estilos.cajaModal}>
          <Text style={[estilos.titulo, { fontSize: letra(20), marginBottom: espacio(10) }]}>{titulo}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Botones({ error, alCerrar, alGuardar, alBorrar, textoBorrar = 'Borrar' }) {
  return (
    <View>
      {error ? <Text style={{ color: colores.rojo, fontSize: letra(14), marginBottom: 8 }}>{error}</Text> : null}
      <Fila>
        <Boton texto="Cancelar" variante="claro" alTocar={alCerrar} estilo={{ borderWidth: 1, borderColor: colores.oscuro }} />
        {alBorrar ? <Boton texto={textoBorrar} variante="rojo" alTocar={alBorrar} /> : null}
        <Boton texto="Guardar" alTocar={alGuardar} />
      </Fila>
    </View>
  );
}

// Categorías como botones grandes: se elige con un toque.
export function ElegirCategoria({ valor, alCambiar }) {
  const { datos } = useDatos();
  if (!datos.categorias_gasto.length) {
    return <Texto chico estilo={{ marginBottom: 10 }}>Todavía no hay categorías. Cargalas en Finanzas → Resumen → "Categorías y topes".</Texto>;
  }
  return (
    <View style={{ marginBottom: espacio(14) }}>
      <Text style={estilos.etiquetaCampo}>Categoría (tocá una)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {datos.categorias_gasto.map((c) => {
          const elegida = c.id === valor;
          return (
            <TouchableOpacity key={c.id} onPress={() => alCambiar(c.id)} accessibilityRole="button" accessibilityState={{ selected: elegida }}
              style={{ paddingVertical: espacio(8), paddingHorizontal: espacio(10), borderRadius: 10, backgroundColor: elegida ? colores.oscuro : colores.blanco, borderWidth: 1, borderColor: colores.oscuro }}>
              <Text style={{ fontSize: letra(15), color: elegida ? colores.sobreOscuro : colores.texto }}>{c.icono ? `${c.icono} ` : ''}{c.nombre}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// Elegir un mes ("Enero 2027"), desde un año atrás hasta dos años adelante.
export function ElegirMes({ etiqueta, valor, alCambiar, ahora = new Date(), conVacio = false }) {
  const actual = claveMes(ahora.getFullYear(), ahora.getMonth() + 1);
  const opciones = Array.from({ length: 37 }, (_, i) => sumarMeses(actual, i - 12)).map((m) => ({ valor: m, texto: nombreMes(m) }));
  return <Selector etiqueta={etiqueta} valor={valor} opciones={opciones} alCambiar={alCambiar} vacio={conVacio} placeholder="Elegir mes" />;
}

const montoValido = (texto) => {
  const n = leerNumero(texto);
  return n !== null && n > 0 ? n : null;
};

// ---------- gasto suelto ----------
export function ModalGasto({ gasto, alCerrar }) {
  const { guardar, eliminar, ahora } = useDatos();
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState(false);
  useEffect(() => {
    setError('');
    setF(gasto ? { medio: MEDIOS_PAGO[0], ...gasto, fecha: gasto.fecha || hoy(ahora), montoTexto: gasto.monto ? numeroCorto(gasto.monto) : '' } : null);
  }, [gasto]);
  if (!f) return null;
  const cambiar = (c) => setF({ ...f, ...c });
  const aceptar = async () => {
    const monto = montoValido(f.montoTexto);
    if (!f.concepto?.trim()) { setError('Escribí qué se pagó (por ejemplo: "Luz de la oficina").'); return; }
    if (!monto) { setError('Escribí el monto.'); return; }
    if (!f.id_categoria) { setError('Tocá una categoría.'); return; }
    const { montoTexto, ...resto } = f;
    await guardar('gastos', { ...resto, concepto: f.concepto.trim(), monto });
    alCerrar();
  };
  return (
    <Ventana visible titulo={f.id ? 'Corregir gasto' : 'Nuevo gasto'} alCerrar={alCerrar}>
      <SelectorFechaHora etiqueta="Fecha (día en que se pagó)" valor={f.fecha} alCambiar={(fecha) => cambiar({ fecha })} soloFecha />
      <Campo etiqueta="Qué se pagó" valor={f.concepto} alCambiar={(concepto) => cambiar({ concepto })} placeholder="Ej.: Cargas de celular" />
      <Campo etiqueta="Monto ($)" valor={f.montoTexto} alCambiar={(montoTexto) => cambiar({ montoTexto })} teclado="numeric" placeholder="Ej.: 15000" />
      <ElegirCategoria valor={f.id_categoria} alCambiar={(id_categoria) => cambiar({ id_categoria })} />
      <Selector etiqueta="Cómo se pagó" valor={f.medio} opciones={MEDIOS_PAGO} alCambiar={(medio) => cambiar({ medio })} />
      <Campo etiqueta="Notas (opcional)" valor={f.notas} alCambiar={(notas) => cambiar({ notas })} multilinea />
      <Botones error={error} alCerrar={alCerrar} alGuardar={aceptar} alBorrar={f.id ? () => setBorrar(true) : null} />
      <ModalConfirmar visible={borrar} titulo="¿Borrar este gasto?" textoSi="Borrar" alCerrar={() => setBorrar(false)}
        alConfirmar={async () => { await eliminar('gastos', f.id); setBorrar(false); alCerrar(); }} />
    </Ventana>
  );
}

// ---------- otro ingreso (lo que no sale de las guardias) ----------
export function ModalIngreso({ ingreso, alCerrar }) {
  const { guardar, eliminar, ahora } = useDatos();
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState(false);
  useEffect(() => {
    setError('');
    setF(ingreso ? { ...ingreso, fecha: ingreso.fecha || hoy(ahora), montoTexto: ingreso.monto ? numeroCorto(ingreso.monto) : '' } : null);
  }, [ingreso]);
  if (!f) return null;
  const cambiar = (c) => setF({ ...f, ...c });
  const aceptar = async () => {
    const monto = montoValido(f.montoTexto);
    if (!f.concepto?.trim()) { setError('Escribí de qué es la plata (por ejemplo: "Inscripción de una familia").'); return; }
    if (!monto) { setError('Escribí el monto.'); return; }
    const { montoTexto, ...resto } = f;
    await guardar('ingresos', { ...resto, concepto: f.concepto.trim(), monto });
    alCerrar();
  };
  return (
    <Ventana visible titulo={f.id ? 'Corregir ingreso' : 'Otro ingreso'} alCerrar={alCerrar}>
      <Texto chico estilo={{ marginBottom: 10 }}>Lo que pagan las familias por las guardias ya se suma solo. Acá va la plata que entra por otra cosa.</Texto>
      <SelectorFechaHora etiqueta="Fecha (día en que entró)" valor={f.fecha} alCambiar={(fecha) => cambiar({ fecha })} soloFecha />
      <Campo etiqueta="De qué es" valor={f.concepto} alCambiar={(concepto) => cambiar({ concepto })} placeholder="Ej.: Inscripción familia Pérez" />
      <Campo etiqueta="Monto ($)" valor={f.montoTexto} alCambiar={(montoTexto) => cambiar({ montoTexto })} teclado="numeric" />
      <Campo etiqueta="Notas (opcional)" valor={f.notas} alCambiar={(notas) => cambiar({ notas })} multilinea />
      <Botones error={error} alCerrar={alCerrar} alGuardar={aceptar} alBorrar={f.id ? () => setBorrar(true) : null} />
      <ModalConfirmar visible={borrar} titulo="¿Borrar este ingreso?" textoSi="Borrar" alCerrar={() => setBorrar(false)}
        alConfirmar={async () => { await eliminar('ingresos', f.id); setBorrar(false); alCerrar(); }} />
    </Ventana>
  );
}

// ---------- gasto fijo (se carga una vez y aparece solo cada mes) ----------
// "mes" es el mes que se está mirando: un cambio de monto vale desde ese mes, los anteriores quedan igual.
export function ModalFijo({ fijo, mes, alCerrar }) {
  const { guardarVarios, guardar, ahora } = useDatos();
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const [terminar, setTerminar] = useState(false);
  useEffect(() => {
    setError('');
    setF(fijo ? { desde_mes: mes, ...fijo, montoTexto: fijo.monto ? numeroCorto(fijo.monto) : '' } : null);
  }, [fijo, mes]);
  if (!f) return null;
  const cambiar = (c) => setF({ ...f, ...c });
  const viejo = Boolean(f.id) && f.desde_mes < mes;
  const aceptar = async () => {
    const monto = montoValido(f.montoTexto);
    if (!f.concepto?.trim()) { setError('Escribí qué es (por ejemplo: "Alquiler de la oficina").'); return; }
    if (!monto) { setError('Escribí el monto de cada mes.'); return; }
    if (!f.id_categoria) { setError('Tocá una categoría.'); return; }
    const { montoTexto, ...resto } = f;
    const datos = { ...resto, concepto: f.concepto.trim(), monto };
    if (!f.id) {
      await guardar('gastos_fijos', datos);
    } else {
      const filas = cambiarFijoDesde(fijo, mes, { concepto: datos.concepto, monto, id_categoria: datos.id_categoria, notas: datos.notas });
      await guardarVarios(filas.map((d) => ({ tabla: 'gastos_fijos', datos: d })));
    }
    alCerrar();
  };
  return (
    <Ventana visible titulo={f.id ? 'Cambiar gasto fijo' : 'Nuevo gasto fijo'} alCerrar={alCerrar}>
      <Texto chico estilo={{ marginBottom: 10 }}>
        {f.id
          ? `El cambio vale desde ${nombreMes(mes)} en adelante.${viejo ? ' Los meses anteriores quedan con el monto que tenían.' : ''}`
          : 'Se carga una sola vez y aparece solo todos los meses.'}
      </Texto>
      <Campo etiqueta="Qué es" valor={f.concepto} alCambiar={(concepto) => cambiar({ concepto })} placeholder="Ej.: Alquiler de la oficina" />
      <Campo etiqueta="Monto de cada mes ($)" valor={f.montoTexto} alCambiar={(montoTexto) => cambiar({ montoTexto })} teclado="numeric" />
      <ElegirCategoria valor={f.id_categoria} alCambiar={(id_categoria) => cambiar({ id_categoria })} />
      {!f.id ? <ElegirMes etiqueta="Desde qué mes" valor={f.desde_mes} alCambiar={(desde_mes) => cambiar({ desde_mes: desde_mes || mes })} ahora={ahora} /> : null}
      <Campo etiqueta="Notas (opcional)" valor={f.notas} alCambiar={(notas) => cambiar({ notas })} multilinea />
      <Botones error={error} alCerrar={alCerrar} alGuardar={aceptar} alBorrar={f.id ? () => setTerminar(true) : null} textoBorrar="Ya no se paga" />
      <ModalConfirmar visible={terminar} titulo="¿Dejar de pagarlo?" textoSi="Sí, ya no se paga"
        mensaje={`Desde ${nombreMes(mes)} deja de aparecer. Los meses anteriores no cambian.`}
        alCerrar={() => setTerminar(false)}
        alConfirmar={async () => { await guardar('gastos_fijos', terminarFijo(fijo, mes)); setTerminar(false); alCerrar(); }} />
    </Ventana>
  );
}

// ---------- compra en cuotas ----------
export function ModalCuota({ compra, mes, alCerrar }) {
  const { guardar, eliminar, ahora } = useDatos();
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState(false);
  useEffect(() => {
    setError('');
    setF(compra ? {
      primer_mes: mes, ...compra,
      valorTexto: compra.valor_cuota ? numeroCorto(compra.valor_cuota) : '',
      cantidadTexto: compra.cantidad_cuotas ? String(compra.cantidad_cuotas) : ''
    } : null);
  }, [compra, mes]);
  if (!f) return null;
  const cambiar = (c) => setF({ ...f, ...c });
  const valor = montoValido(f.valorTexto);
  const cantidad = Number.parseInt(f.cantidadTexto, 10);
  const cantidadOk = Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 120;
  const aceptar = async () => {
    if (!f.concepto?.trim()) { setError('Escribí qué se compró.'); return; }
    if (!valor) { setError('Escribí cuánto es cada cuota.'); return; }
    if (!cantidadOk) { setError('Escribí cuántas cuotas son (de 1 a 120).'); return; }
    if (!f.id_categoria) { setError('Tocá una categoría.'); return; }
    const { valorTexto, cantidadTexto, ...resto } = f;
    await guardar('cuotas', { ...resto, concepto: f.concepto.trim(), valor_cuota: valor, cantidad_cuotas: cantidad });
    alCerrar();
  };
  return (
    <Ventana visible titulo={f.id ? 'Corregir compra en cuotas' : 'Compra en cuotas'} alCerrar={alCerrar}>
      <Texto chico estilo={{ marginBottom: 10 }}>Se carga una vez y cada mes toma la cuota que le toca.</Texto>
      <Campo etiqueta="Qué se compró" valor={f.concepto} alCambiar={(concepto) => cambiar({ concepto })} placeholder="Ej.: Celular para guardias" />
      <Fila>
        <Campo etiqueta="Valor de cada cuota ($)" valor={f.valorTexto} alCambiar={(valorTexto) => cambiar({ valorTexto })} teclado="numeric" estilo={{ flex: 1, minWidth: 140 }} />
        <Campo etiqueta="Cantidad de cuotas" valor={f.cantidadTexto} alCambiar={(cantidadTexto) => cambiar({ cantidadTexto: cantidadTexto.replace(/\D/g, '') })} teclado="numeric" estilo={{ flex: 1, minWidth: 120 }} />
      </Fila>
      <ElegirMes etiqueta="Mes de la primera cuota" valor={f.primer_mes} alCambiar={(primer_mes) => cambiar({ primer_mes: primer_mes || mes })} ahora={ahora} />
      {valor && cantidadOk ? (
        <Texto chico estilo={{ marginBottom: 10 }}>Total: {dinero(valor * cantidad)} · última cuota en {nombreMes(ultimoMesDeCuotas({ primer_mes: f.primer_mes, cantidad_cuotas: cantidad }))}</Texto>
      ) : null}
      <ElegirCategoria valor={f.id_categoria} alCambiar={(id_categoria) => cambiar({ id_categoria })} />
      <Campo etiqueta="Notas (opcional)" valor={f.notas} alCambiar={(notas) => cambiar({ notas })} multilinea />
      <Botones error={error} alCerrar={alCerrar} alGuardar={aceptar} alBorrar={f.id ? () => setBorrar(true) : null} />
      <ModalConfirmar visible={borrar} titulo="¿Borrar esta compra?" mensaje="Se borra de todos los meses (también de los que ya pasaron)." textoSi="Borrar"
        alCerrar={() => setBorrar(false)} alConfirmar={async () => { await eliminar('cuotas', f.id); setBorrar(false); alCerrar(); }} />
    </Ventana>
  );
}

// ---------- categorías y topes ----------
export function ModalCategorias({ visible, alCerrar }) {
  const { datos, guardar, guardarVarios, eliminar } = useDatos();
  const [editando, setEditando] = useState(null);
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState(null);
  const enUso = (id) => [...datos.gastos, ...datos.gastos_fijos, ...datos.cuotas].some((x) => x.id_categoria === id);

  const cargarSugeridas = () => guardarVarios(CATEGORIAS_SUGERIDAS.map((c, i) => ({ tabla: 'categorias_gasto', datos: { ...c, orden: i + 1, tope_mensual: null } })));
  const aceptar = async () => {
    const tope = editando.topeTexto?.trim() ? leerNumero(editando.topeTexto) : null;
    if (!editando.nombre?.trim()) { setError('Escribí el nombre de la categoría.'); return; }
    if (editando.topeTexto?.trim() && (tope === null || tope < 0)) { setError('El tope tiene que ser un número (o dejalo vacío para no poner tope).'); return; }
    const { topeTexto, ...resto } = editando;
    await guardar('categorias_gasto', { ...resto, nombre: editando.nombre.trim(), tope_mensual: tope, orden: editando.orden ?? datos.categorias_gasto.length + 1 });
    setEditando(null);
  };

  return (
    <Ventana visible={visible} titulo="Categorías y topes" alCerrar={alCerrar}>
      {editando ? (
        <View>
          <Campo etiqueta="Nombre" valor={editando.nombre} alCambiar={(nombre) => setEditando({ ...editando, nombre })} />
          <Text style={estilos.etiquetaCampo}>Dibujito (opcional)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: espacio(14) }}>
            {ICONOS.map((i) => (
              <TouchableOpacity key={i} onPress={() => setEditando({ ...editando, icono: editando.icono === i ? null : i })}
                style={{ padding: 6, borderRadius: 8, backgroundColor: editando.icono === i ? colores.oscuro : colores.blanco }}>
                <Text style={{ fontSize: letra(20) }}>{i}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Campo etiqueta="Tope por mes ($, opcional: si se pasa, se pone en rojo)" valor={editando.topeTexto} alCambiar={(topeTexto) => setEditando({ ...editando, topeTexto })} teclado="numeric" placeholder="Sin tope" />
          <Botones error={error} alCerrar={() => setEditando(null)} alGuardar={aceptar} />
        </View>
      ) : (
        <View>
          {datos.categorias_gasto.length === 0 ? (
            <View style={{ marginBottom: 12 }}>
              <Texto chico estilo={{ marginBottom: 8 }}>No hay categorías todavía. Podés usar las sugeridas (después se cambian) o crear las suyas.</Texto>
              <Boton texto="Usar las categorías sugeridas" alTocar={cargarSugeridas} />
            </View>
          ) : null}
          {datos.categorias_gasto.map((c) => (
            <View key={c.id} style={{ backgroundColor: colores.blanco, borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <Text style={{ fontSize: letra(16), color: colores.texto }}>{c.icono ? `${c.icono} ` : ''}{c.nombre}</Text>
              <Texto chico>{c.tope_mensual !== null && c.tope_mensual !== undefined ? `Tope: ${dinero(c.tope_mensual)} por mes` : 'Sin tope'}</Texto>
              <Fila estilo={{ marginTop: 6 }} separar={false}>
                <Boton texto="Cambiar" chico alTocar={() => { setError(''); setEditando({ ...c, topeTexto: c.tope_mensual !== null && c.tope_mensual !== undefined ? numeroCorto(c.tope_mensual) : '' }); }} />
                <Boton texto="Borrar" chico variante="rojo" alTocar={() => setBorrar(c)} />
              </Fila>
            </View>
          ))}
          <Fila estilo={{ marginTop: 6 }}>
            <Boton texto="Cerrar" variante="claro" alTocar={alCerrar} estilo={{ borderWidth: 1, borderColor: colores.oscuro }} />
            <Boton texto="+ Nueva categoría" alTocar={() => { setError(''); setEditando({ nombre: '', icono: null, topeTexto: '' }); }} />
          </Fila>
        </View>
      )}
      <ModalConfirmar visible={Boolean(borrar)} titulo="¿Borrar esta categoría?" textoSi="Borrar"
        mensaje={borrar && enUso(borrar.id) ? 'Tiene gastos cargados: esos gastos van a aparecer como "Sin categoría".' : null}
        alCerrar={() => setBorrar(null)} alConfirmar={async () => { await eliminar('categorias_gasto', borrar.id); setBorrar(null); }} />
    </Ventana>
  );
}
