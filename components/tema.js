// explicación del archivo: colores y medidas tomados de los diseños de Figma (verde oscuro, verde claro, tarjetas verde vivo)
import { Platform } from 'react-native';

export const colores = {
  encabezado: '#14561A',     // barra superior y botones principales
  fondo: '#56A35A',          // fondo de las pantallas
  tarjeta: '#50F86A',        // tarjetas y formularios
  oscuro: '#14561A',
  texto: '#0B2A0C',
  blanco: '#FFFFFF',
  rojo: '#FF1E1E',
  azul: '#0B5BFF',
  gris: '#6B7A6C',
  borde: '#0F4513',
  aviso: '#FFF4C2'
};

export const fuenteTitulo = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

// Colores de cada estado de guardia, igual que en el diseño.
export const estilosEstado = {
  activa: { fondo: colores.blanco, texto: '#118A1F', etiqueta: 'Activa' },
  finalizada: { fondo: colores.oscuro, texto: colores.blanco, etiqueta: 'Finalizada' },
  inconclusa: { fondo: colores.blanco, texto: colores.rojo, etiqueta: 'Inconclusa' },
  disponible: { fondo: colores.blanco, texto: '#000000', etiqueta: 'Disponible' }
};
