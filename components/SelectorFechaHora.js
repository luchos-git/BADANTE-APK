// explicación del archivo: elige fecha y hora de una guardia de forma clara:
//   [<]  Jueves 11 de diciembre de 2026  [>]      (tocando la fecha se abre un calendario del mes)
//   Hora: [07] : [00]     07:00   19:00            (atajos con los cambios de turno más comunes)
// Para el "Hasta" se puede pasar "desde": muestra la duración y atajos "+12 hs" y "+24 hs".
// Campos propios (no el calendario del sistema) para que funcione igual en Android, iPhone y la web.
import React, { useState } from 'react';
import { Modal, Platform, Pressable, TextInput, TouchableOpacity, View } from 'react-native';
import { Text } from './TextoBase';
import { estilos } from './ui';
import { colores, espacio, letra } from './tema';
import { MESES, aDia, aFecha, aTexto, capitalizar, horasEntre, numeroCorto } from '../services/calculos.js';

// Reloj del sistema (el mismo del despertador). En la web no existe: ahí se usan casillas.
// eslint-disable-next-line global-require
const relojSistema = Platform.OS === 'web' ? {} : require('@react-native-community/datetimepicker');
const RelojNativo = relojSistema.default;

const dos = (n) =>String(n).padStart(2, '0');
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const fechaEscrita = (d) => `${capitalizar(DIAS[d.getDay()])} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;

function Chip({ texto, alTocar, activo = false }) {
  return (
    <TouchableOpacity onPress={alTocar} accessibilityRole="button" accessibilityLabel={texto}
      style={{ paddingVertical: espacio(8), paddingHorizontal: espacio(12), borderRadius: 16, borderWidth: 1, borderColor: colores.oscuro, backgroundColor: activo ? colores.oscuro : colores.blanco }}>
      <Text style={{ color: activo ? colores.sobreOscuro : colores.acento, fontSize: letra(14) }}>{texto}</Text>
    </TouchableOpacity>
  );
}

// Calendario de un mes: se elige el día con un toque.
function Calendario({ visible, fecha, alElegir, alCerrar }) {
  const [mes, setMes] = useState(new Date(fecha.getFullYear(), fecha.getMonth(), 1));
  React.useEffect(() => { if (visible) setMes(new Date(fecha.getFullYear(), fecha.getMonth(), 1)); }, [visible]);
  const hoy = new Date();
  const primero = (mes.getDay() + 6) % 7;   // lunes = 0
  const dias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const celdas = [...Array(primero).fill(null), ...Array.from({ length: dias }, (_, i) => i + 1)];
  const mover = (n) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={alCerrar}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }} onPress={alCerrar}>
        <Pressable style={{ backgroundColor: colores.blanco, borderRadius: 14, padding: 14 }} onPress={() => {}}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <TouchableOpacity onPress={() => mover(-1)} accessibilityLabel="Mes anterior" style={{ padding: 8 }}><Text style={{ fontSize: letra(24), color: colores.acento }}>{'<'}</Text></TouchableOpacity>
            <Text style={{ fontSize: letra(18), fontWeight: '700', color: colores.texto }}>{capitalizar(MESES[mes.getMonth()])} {mes.getFullYear()}</Text>
            <TouchableOpacity onPress={() => mover(1)} accessibilityLabel="Mes siguiente" style={{ padding: 8 }}><Text style={{ fontSize: letra(24), color: colores.acento }}>{'>'}</Text></TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {DIAS_CORTOS.map((d, i) => <Text key={`c${i}`} style={{ width: '14.28%', textAlign: 'center', color: colores.gris, marginBottom: 4 }}>{d}</Text>)}
            {celdas.map((d, i) => {
              if (!d) return <View key={`v${i}`} style={{ width: '14.28%', height: 40 }} />;
              const este = new Date(mes.getFullYear(), mes.getMonth(), d);
              const elegido = mismoDia(este, fecha);
              const esHoy = mismoDia(este, hoy);
              return (
                <TouchableOpacity key={d} onPress={() => alElegir(este)} accessibilityLabel={fechaEscrita(este)}
                  style={{ width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: elegido ? colores.oscuro : 'transparent', borderWidth: esHoy && !elegido ? 1 : 0, borderColor: colores.oscuro }}>
                    <Text style={{ color: elegido ? colores.sobreOscuro : colores.texto, fontSize: letra(15) }}>{d}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
            <Chip texto="Hoy" alTocar={() => alElegir(hoy)} />
            <Chip texto="Cerrar" alTocar={alCerrar} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// soloFecha: sin la hora (para tarifas y feriados); devuelve 'AAAA-MM-DD'.
export default function SelectorFechaHora({ etiqueta, valor, alCambiar, permitirVacio = false, desde = null, soloFecha = false }) {
  const f = aFecha(valor);
  const [calendario, setCalendario] = useState(false);
  const [relojIos, setRelojIos] = useState(false);
  const ahora = new Date();
  const inicio = aFecha(desde);
  const base = f || (inicio ? new Date(inicio.getTime() + 12 * 3_600_000) : new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours(), 0));
  const poner = (d) => alCambiar(soloFecha ? aDia(d) : aTexto(d));
  const cambiarDia = (d) => poner(new Date(d.getFullYear(), d.getMonth(), d.getDate(), base.getHours(), base.getMinutes()));
  const moverDias = (n) => cambiarDia(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));
  const cambiarHora = (hora, minuto = base.getMinutes()) => poner(new Date(base.getFullYear(), base.getMonth(), base.getDate(), Math.min(Math.max(0, hora), 23), Math.min(Math.max(0, minuto), 59)));
  // Android: se abre el reloj del sistema como un diálogo; al tocar "Aceptar" queda guardada la hora.
  const abrirReloj = () => {
    if (Platform.OS === 'android') {
      relojSistema.DateTimePickerAndroid.open({
        value: base, mode: 'time', is24Hour: true,
        onChange: (evento, d) => { if (evento.type === 'set' && d) cambiarHora(d.getHours(), d.getMinutes()); }
      });
    } else {
      setRelojIos(true);
    }
  };
  const numero = (texto) => Number(String(texto).replace(/\D/g, '') || 0);
  const vacio = !f && permitirVacio;
  const duracion = f && inicio ? horasEntre(desde, valor) : null;

  return (
    <View style={{ marginBottom: espacio(16) }}>
      {etiqueta ? <Text style={[estilos.etiquetaCampo, { fontSize: letra(15) }]}>{etiqueta}</Text> : null}
      {vacio ? (
        <Text onPress={() => poner(base)} style={{ color: colores.acento, textDecorationLine: 'underline', marginBottom: 6 }}>
          Sin cargar (tocar para ponerla)
        </Text>
      ) : null}
      <View style={{ opacity: vacio ? 0.5 : 1 }}>
        {/* Fecha */}
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colores.blanco, borderRadius: 10, marginBottom: espacio(10) }}>
          <TouchableOpacity onPress={() => moverDias(-1)} accessibilityLabel="Día anterior" style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
            <Text style={{ fontSize: letra(24), color: colores.acento }}>{'<'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCalendario(true)} accessibilityLabel={`Fecha: ${fechaEscrita(base)}. Tocar para elegir en el calendario`} style={{ flex: 1, paddingVertical: 10 }}>
            <Text style={{ textAlign: 'center', fontSize: letra(16), color: colores.texto, fontWeight: '600' }}>{fechaEscrita(base)}</Text>
            <Text style={{ textAlign: 'center', fontSize: letra(14), color: colores.gris }}>
              {mismoDia(base, ahora) ? 'hoy · ' : ''}tocá para ver el calendario
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => moverDias(1)} accessibilityLabel="Día siguiente" style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
            <Text style={{ fontSize: letra(24), color: colores.acento }}>{'>'}</Text>
          </TouchableOpacity>
        </View>
        {/* Hora: se toca y se abre el reloj del celular (como el despertador). En la web, casillas. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio(8), flexWrap: 'wrap', display: soloFecha ? 'none' : 'flex' }}>
          <Text style={{ fontSize: letra(15), color: colores.texto }}>Hora:</Text>
          {Platform.OS === 'web' ? (
            <>
              <TextInput accessibilityLabel="Hora (0 a 23)" keyboardType="number-pad" maxLength={2} value={dos(base.getHours())}
                onChangeText={(t) => cambiarHora(numero(t))} selectTextOnFocus style={[estilos.campo, { width: espacio(56), paddingHorizontal: 4, textAlign: 'center' }]} />
              <Text style={{ fontSize: letra(15) }}>:</Text>
              <TextInput accessibilityLabel="Minutos" keyboardType="number-pad" maxLength={2} value={dos(base.getMinutes())}
                onChangeText={(t) => cambiarHora(base.getHours(), numero(t))} selectTextOnFocus style={[estilos.campo, { width: espacio(56), paddingHorizontal: 4, textAlign: 'center' }]} />
            </>
          ) : (
            <TouchableOpacity onPress={abrirReloj} accessibilityRole="button" accessibilityLabel={`Hora: ${dos(base.getHours())}:${dos(base.getMinutes())}. Tocar para cambiarla`}
              style={{ backgroundColor: colores.blanco, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: letra(20), fontWeight: '700', color: colores.texto }}>{dos(base.getHours())}:{dos(base.getMinutes())}</Text>
              <Text style={{ fontSize: letra(14), color: colores.gris }}>hs  🕒</Text>
            </TouchableOpacity>
          )}
          <Chip texto="07:00" activo={base.getHours() === 7 && base.getMinutes() === 0} alTocar={() => cambiarHora(7, 0)} />
          <Chip texto="19:00" activo={base.getHours() === 19 && base.getMinutes() === 0} alTocar={() => cambiarHora(19, 0)} />
          {permitirVacio && f ? <Text onPress={() => alCambiar(null)} style={{ color: colores.rojo, marginLeft: 4 }}>Quitar</Text> : null}
        </View>
        {relojIos ? (
          <Modal visible transparent animationType="fade" onRequestClose={() => setRelojIos(false)}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }} onPress={() => setRelojIos(false)}>
              <Pressable style={{ backgroundColor: colores.blanco, borderRadius: 14, padding: 14 }} onPress={() => {}}>
                <RelojNativo value={base} mode="time" is24Hour display="spinner" locale="es-AR"
                  onChange={(_, d) => { if (d) cambiarHora(d.getHours(), d.getMinutes()); }} />
                <Chip texto="Listo" alTocar={() => setRelojIos(false)} />
              </Pressable>
            </Pressable>
          </Modal>
        ) : null}
        {/* Duración (solo en el "Hasta") */}
        {inicio ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio(8), marginTop: espacio(10), flexWrap: 'wrap' }}>
            <Text style={{ fontSize: letra(14), color: duracion !== null && (duracion <= 0 || duracion > 48) ? colores.rojo : colores.texto, fontWeight: '600' }}>
              {duracion === null ? 'Sin salida' : duracion <= 0 ? 'La salida es antes del ingreso' : `Dura ${numeroCorto(duracion)} hs`}
            </Text>
            <Chip texto="+12 hs" activo={duracion === 12} alTocar={() => poner(new Date(inicio.getTime() + 12 * 3_600_000))} />
            <Chip texto="+24 hs" activo={duracion === 24} alTocar={() => poner(new Date(inicio.getTime() + 24 * 3_600_000))} />
          </View>
        ) : null}
      </View>
      <Calendario visible={calendario} fecha={base} alCerrar={() => setCalendario(false)} alElegir={(d) => { setCalendario(false); cambiarDia(d); }} />
    </View>
  );
}
