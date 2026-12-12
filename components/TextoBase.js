// explicación del archivo: reemplaza al <Text> de React Native en toda la app.
// Le pone a cada texto el tamaño de letra elegido en Configuración y el color del modo (claro u oscuro),
// aunque la pantalla no le haya puesto tamaño. Un texto dentro de otro texto hereda el tamaño del de afuera.
import React, { createContext, forwardRef, useContext } from 'react';
import { StyleSheet, Text as TextRN } from 'react-native';
import { colores, letra } from './tema';

const DentroDeTexto = createContext(false);
const BASE = { fontSize: letra(15), color: colores.texto };
// Interlineado cómodo (35% más que la letra) para que los renglones no queden pegados.
const conInterlineado = (style) => {
  const plano = StyleSheet.flatten([BASE, style]);
  return plano.lineHeight ? [BASE, style] : [BASE, style, { lineHeight: Math.round(plano.fontSize * 1.35) }];
};

export const Text = forwardRef(function Text({ style, ...resto }, ref) {
  const dentro = useContext(DentroDeTexto);
  const texto = <TextRN ref={ref} {...resto} style={dentro ? style : conInterlineado(style)} />;
  return dentro ? texto : <DentroDeTexto.Provider value>{texto}</DentroDeTexto.Provider>;
});
