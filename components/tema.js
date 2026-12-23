// explicación del archivo: colores y tamaño de letra de toda la app.
// Hay dos modos (claro y oscuro) y cuatro tamaños de letra. Se eligen en Configuración y quedan
// guardados en el celular; al cambiarlos la app se vuelve a abrir sola para aplicarlos en todas las pantallas.
import { Platform } from 'react-native';

// Modo claro: verdes suaves (pálidos), para no cansar la vista.
const CLARO = {
  encabezado: '#2F5D35',   // barra superior
  fondo: '#BCD5BE',        // fondo de las pantallas (verde pálido)
  tarjeta: '#DDECDD',      // tarjetas y formularios (verde muy suave)
  oscuro: '#2F5D35',       // botones principales, líneas y chips
  acento: '#2A5530',       // letras verdes sobre tarjetas o casillas
  texto: '#18291A',        // letra común
  blanco: '#FFFFFF',       // casillas para escribir y recuadros
  sobreOscuro: '#FFFFFF',  // letra sobre los botones y la barra superior
  rojo: '#C0392B',
  azul: '#2F63C4',
  gris: '#56635A',
  borde: '#2F5D35',
  linea: '#8DB592',        // separadores de listas
  aviso: '#FFF4C2',
  rojoSuave: '#F6D5D1',    // fondo de lo que se pasó del tope (Finanzas)
  placeholder: '#7A867B',  // texto de ayuda dentro de una casilla vacía
  soloLectura: '#EEF3EC',
  estadoActiva: '#1E7A2A'
};

// Modo oscuro: fondo casi negro verdoso y letra clara.
const OSCURO = {
  encabezado: '#16241A',
  fondo: '#111A14',
  tarjeta: '#1D2A21',
  oscuro: '#3E6B45',
  acento: '#9ED0A5',
  texto: '#E3ECE3',
  blanco: '#28362C',
  sobreOscuro: '#F2F7F2',
  rojo: '#C9544A',
  azul: '#4A78C9',
  gris: '#A6B3A7',
  borde: '#3E6B45',
  linea: '#3A5340',
  aviso: '#3B3519',
  rojoSuave: '#4A2622',
  placeholder: '#8C998D',
  soloLectura: '#2C3B30',
  estadoActiva: '#86D290'
};

// Tamaños de letra: el número multiplica todos los tamaños de la app.
export const TAMANIOS = [
  { valor: 'normal', texto: 'Normal (como antes)', escala: 1 },
  { valor: 'grande', texto: 'Grande (recomendado)', escala: 1.2 },
  { valor: 'muy-grande', texto: 'Muy grande', escala: 1.4 },
  { valor: 'enorme', texto: 'Enorme', escala: 1.6 }
];
export const MODOS = [
  { valor: 'claro', texto: 'Claro (fondo verde pálido)' },
  { valor: 'oscuro', texto: 'Oscuro (fondo negro, cansa menos de noche)' }
];
const POR_DEFECTO = { tamanio: 'grande', modo: 'claro' };
const CLAVE = 'badante.vista';

// Guardado en el celular (en la web, en el navegador). Se lee al abrir la app, antes de dibujar nada.
function almacen() {
  try {
    if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage;
    // eslint-disable-next-line global-require
    const Storage = require('expo-sqlite/kv-store').default;
    return { getItem: (c) => Storage.getItemSync(c), setItem: (c, v) => Storage.setItemSync(c, v) };
  } catch {
    return null;
  }
}

function leerPreferencias() {
  try {
    const guardado = almacen()?.getItem(CLAVE);
    const p = guardado ? JSON.parse(guardado) : {};
    return {
      tamanio: TAMANIOS.some((t) => t.valor === p.tamanio) ? p.tamanio : POR_DEFECTO.tamanio,
      modo: MODOS.some((m) => m.valor === p.modo) ? p.modo : POR_DEFECTO.modo
    };
  } catch {
    return { ...POR_DEFECTO };
  }
}

export const preferencias = leerPreferencias();
export const escala = TAMANIOS.find((t) => t.valor === preferencias.tamanio).escala;
export const modoOscuro = preferencias.modo === 'oscuro';
export const colores = modoOscuro ? OSCURO : CLARO;

// letra(15) = tamaño de letra 15 agrandado según lo elegido. Los títulos grandes crecen un poco menos,
// para que entren en la pantalla.
export function letra(n, s = escala) {
  return Math.round(n * (n >= 20 ? 1 + (s - 1) * 0.6 : s));
}

// espacio(10) = separación entre cosas, que crece un poco con la letra para que nada quede pegado.
export function espacio(n, s = escala) {
  return Math.round(n * (1 + (s - 1) * 0.6));
}

// Guarda la elección y vuelve a abrir la app para que se vea en todas las pantallas.
export async function guardarPreferencias(cambios) {
  const nuevas = { ...preferencias, ...cambios };
  try { almacen()?.setItem(CLAVE, JSON.stringify(nuevas)); } catch { /* si no se puede guardar, queda como estaba */ }
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  try {
    // eslint-disable-next-line global-require
    const Updates = require('expo-updates');
    await Updates.reloadAsync();
  } catch {
    try {
      // eslint-disable-next-line global-require
      require('react-native').DevSettings.reload();
    } catch { /* se aplica la próxima vez que se abra la app */ }
  }
}

export const fuenteTitulo = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

// Colores de cada estado de guardia, igual que en el diseño.
export const estilosEstado = {
  activa: { fondo: colores.blanco, texto: colores.estadoActiva, etiqueta: 'Activa' },
  finalizada: { fondo: colores.oscuro, texto: colores.sobreOscuro, etiqueta: 'Finalizada' },
  inconclusa: { fondo: colores.blanco, texto: colores.rojo, etiqueta: 'Inconclusa' },
  disponible: { fondo: colores.blanco, texto: colores.texto, etiqueta: 'Disponible' }
};
