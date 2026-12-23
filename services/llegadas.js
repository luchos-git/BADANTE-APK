// explicación del archivo: quién llegó, a qué hora y dónde (los "Llegué" y "Me voy" de la app de cuidadoras).
// Se leen del servidor al entrar a la pantalla. No van en la sincronización: así no cargan ni el celular ni la base.
import { api } from './api.js';
import { aDia, aFecha } from './calculos.js';

export const leerLlegadas = (dia) => api(`/conector/fichajes?desde=${dia}&hasta=${dia}`);
export const leerLlegadasDeGuardia = (idGuardia) => api(`/conector/fichajes?id_guardia=${idGuardia}`);

const MINUTO = 60_000;
const A_HORARIO = 5;       // hasta 5 minutos de diferencia es "a horario"
const ESPERA = 10;         // minutos de tolerancia antes de decir que no marcó, llegó tarde o se fue antes
const dos = (n) => String(n).padStart(2, '0');
const horaDe = (f) => `${dos(f.getHours())}:${dos(f.getMinutes())}`;
// Con el día adelante si no es el mismo de la guardia (turnos de noche o avisos que llegaron al otro día).
const horaYDia = (ms, dia) => { const f = new Date(ms); return aDia(f) === dia ? horaDe(f) : `${horaDe(f)} (${f.getDate()}/${f.getMonth() + 1})`; };

const duracion = (min) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
};
const comparar = (ms, previsto) => {
  const min = Math.round((ms - previsto) / MINUTO);
  if (Math.abs(min) <= A_HORARIO) return 'a horario';
  return min > 0 ? `${duracion(min)} después de lo previsto` : `${duracion(-min)} antes de lo previsto`;
};

const LUGAR = {
  'sin-permiso': 'Sin ubicación: no le dio permiso a la app.',
  apagada: 'Sin ubicación: la tenía apagada.',
  'sin-senial': 'Sin ubicación: no hubo señal.',
  borrada: 'La ubicación ya se borró (se guarda 90 días).'
};

// Renglón de la llegada o de la salida: { texto, tono: 'bien'|'mal'|'neutro', lugar, avisos, punto }
export function renglonDe(tipo, guardia, fichaje, { usaApp = true, ahora = new Date() } = {}) {
  const nombre = tipo === 'entrada' ? 'Llegada' : 'Salida';
  const textoPrevisto = tipo === 'entrada' ? guardia.ingreso : guardia.salida;
  const previsto = aFecha(textoPrevisto);
  if (!fichaje) {
    if (!usaApp) return { texto: `${nombre}: todavía no usa la app`, tono: 'neutro', avisos: [] };
    if (!previsto || ahora - previsto < ESPERA * MINUTO) return { texto: `${nombre}: todavía no`, tono: 'neutro', avisos: [] };
    return { texto: `${nombre}: sin marcar`, tono: 'mal', avisos: ['No lo marcó, o el celular está sin internet y todavía no lo pudo mandar.'] };
  }
  const avisos = [];
  const demora = Math.round((fichaje.recibido - fichaje.momento) / MINUTO);
  const dia = String(textoPrevisto || guardia.ingreso).slice(0, 10);
  if (demora > 15) avisos.push(`El aviso llegó recién a las ${horaYDia(fichaje.recibido, dia)}: estaba sin internet, o el celular tiene mal la hora.`);
  if (demora < -2) avisos.push(`El celular tiene la hora adelantada: el aviso llegó a las ${horaYDia(fichaje.recibido, dia)}.`);
  if (fichaje.simulada) avisos.push('La ubicación puede ser falsa: el celular usa una app que la inventa.');
  // En rojo lo que conviene mirar: llegó tarde, se fue antes, hora adelantada o ubicación falsa.
  const minutos = previsto ? Math.round((fichaje.momento - previsto) / MINUTO) : 0;
  const fueraDeHora = tipo === 'entrada' ? minutos > ESPERA : minutos < -ESPERA;
  const conPunto = fichaje.ubicacion === 'ok' && fichaje.latitud !== null && fichaje.longitud !== null;
  return {
    texto: `${nombre}: ${horaYDia(fichaje.momento, dia)}${previsto ? `, ${comparar(fichaje.momento, previsto)}` : ''}`,
    tono: fueraDeHora || fichaje.simulada || demora < -2 ? 'mal' : 'bien',
    lugar: conPunto ? `Con ubicación${fichaje.precision_m ? ` (margen de ${fichaje.precision_m} m)` : ''}.` : LUGAR[fichaje.ubicacion] || 'Sin ubicación.',
    avisos,
    punto: conPunto ? { latitud: fichaje.latitud, longitud: fichaje.longitud } : null
  };
}

const fichajeDe = (respuesta, g, tipo) => respuesta?.fichajes.find((f) => f.id_guardia === g.id && f.id_cuidador === g.id_cuidador && f.tipo === tipo);
export const renglonesDe = (guardia, respuesta, ahora = new Date()) => {
  const opciones = { usaApp: Boolean(respuesta?.con_app.includes(guardia.id_cuidador)), ahora };
  return ['entrada', 'salida'].map((t) => renglonDe(t, guardia, fichajeDe(respuesta, guardia, t), opciones));
};

// Guardias que tocan ese día: las que empiezan y las de la noche anterior que terminan ahí. Primero la que empieza antes.
export const guardiasDelDia = (guardias, dia) => guardias
  .filter((g) => g.estado !== 'inconclusa' && String(g.ingreso).slice(0, 10) <= dia && String(g.salida || g.ingreso) > `${dia} 00:00`)
  .sort((a, b) => String(a.ingreso).localeCompare(String(b.ingreso)));

// Se abren en la app de mapas del celular, recién cuando la directora toca el enlace.
export const mapaDelPunto = ({ latitud, longitud }) => `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`;
export const mapaHastaElDomicilio = ({ latitud, longitud }, paciente) => {
  if (!paciente?.direccion) return null;
  const destino = [paciente.direccion, paciente.localidad].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&origin=${latitud},${longitud}&destination=${encodeURIComponent(destino)}&travelmode=walking`;
};
