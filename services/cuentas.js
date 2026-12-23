// explicación del archivo: cuentas de la app de cuidadoras (crear, dar un código, bloquear, desbloquear) y alertas de seguridad.
// A diferencia del resto de la app, esto necesita internet: los permisos los decide siempre el servidor.
import { api } from './api.js';

const post = (ruta, cuerpo = {}) => api(ruta, { metodo: 'POST', cuerpo });

export const leerCuentas = () => api('/conector/cuentas');
export const pedirCodigo = (idCuidador) => post('/conector/codigos', { id_cuidador: idCuidador });
export const bloquearCuenta = (idCuidador) => post(`/conector/cuentas/${idCuidador}/bloquear`);
export const desbloquearCuenta = (idCuidador) => post(`/conector/cuentas/${idCuidador}/desbloquear`);
export const liberarCelular = (idCuidador) => post(`/conector/cuentas/${idCuidador}/liberar`);
export const marcarAlertaVista = (idAlerta) => post(`/conector/alertas/${idAlerta}/vista`);

// Lo que se le muestra a la directora según el estado de la cuenta.
export const textoEstado = (cuenta) => {
  switch (cuenta?.estado) {
    case 'activa': return 'Usando la app';
    case 'codigo': return 'Falta que entre con el código';
    case 'sin-sesion': return 'Tiene que volver a entrar con su PIN';
    case 'sin-codigo': return 'Necesita un código para entrar';
    case 'bloqueada': return 'Bloqueada';
    default: return 'Sin cuenta';
  }
};

// '2026-12-22 21:05' -> '22/12/2026 a las 21:05'
export const cuando = (t) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(t || '');
  return m ? `${m[3]}/${m[2]}/${m[1]} a las ${m[4]}` : '';
};

export const mensajeCodigo = (nombre, { codigo, horas }) =>
  `Hola ${String(nombre || '').split(' ')[0]}, este es tu código para entrar a la app de cuidadoras: ${codigo}\n` +
  `Sirve una sola vez y vence en ${horas} horas. No se lo pases a nadie.`;
