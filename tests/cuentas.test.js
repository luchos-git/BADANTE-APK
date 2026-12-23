// Pruebas de las cuentas de cuidadoras del lado de la app (textos y paso de las alertas por la sincronización).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cuando, mensajeCodigo, textoEstado } from '../services/cuentas.js';
import { crearSincronizador } from '../services/sincronizacion.js';

describe('Cuentas de cuidadoras', () => {
  it('textos para la directora', () => {
    assert.equal(textoEstado(undefined), 'Sin cuenta');
    assert.equal(textoEstado({ estado: 'bloqueada' }), 'Bloqueada');
    assert.equal(cuando('2026-12-22 21:05'), '22/12/2026 a las 21:05');
    assert.match(mensajeCodigo('María López', { codigo: 'K7PM-3QXA', horas: 24 }), /Hola María, .*K7PM-3QXA/);
  });

  it('las alertas llegan con la sincronización; un servidor viejo que no las manda no borra nada', async () => {
    const recibidas = [];
    let respuesta = { version: 1, cambios: {}, seguridad: { activo: true, alertas: [{ id: 7 }] } };
    const baseLocal = {
      contarPendientes: async () => ({ cantidad: 0, conError: 0 }), leerMeta: async () => '0', escribirMeta: async () => {},
      lotePendiente: async () => ({ pendientes: [], cambios: {}, hayMas: false }), confirmarEnvio: async () => {}, aplicarCambiosRemotos: async () => 0,
      archivosSinContenido: async () => []
    };
    const motor = crearSincronizador({
      alRecibirSeguridad: (s) => recibidas.push(s),
      modulos: { baseLocal, api: { api: async () => respuesta, hayClave: () => true, ErrorApi: class extends Error {} } }
    });
    await motor.sincronizar('manual');
    respuesta = { version: 1, cambios: {} };
    await motor.sincronizar('manual');
    assert.deepEqual(recibidas, [{ activo: true, alertas: [{ id: 7 }] }]);
  });
});
