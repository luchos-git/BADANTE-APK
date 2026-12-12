// Prueba que los avisos automáticos que llegan juntos al abrir la app (internet, volver a la app, cada 5 minutos)
// no disparen varias sincronizaciones seguidas. No necesita servidor: usa una base y una API simuladas.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crearSincronizador } from '../services/sincronizacion.js';

function simulados({ demoraMs = 30 } = {}) {
  const meta = new Map();
  const viajes = [];
  class ErrorApi extends Error {}
  const baseLocal = {
    contarPendientes: async () => ({ cantidad: 0, conError: 0 }),
    leerMeta: async (clave, porDefecto) => meta.get(clave) ?? porDefecto,
    escribirMeta: async (clave, valor) => { meta.set(clave, String(valor)); },
    lotePendiente: async () => ({ pendientes: [], cambios: {}, hayMas: false }),
    confirmarEnvio: async () => {},
    aplicarCambiosRemotos: async () => 0,
    archivosSinContenido: async () => []
  };
  const api = {
    ErrorApi,
    hayClave: () => true,
    api: async (ruta) => {
      viajes.push(ruta);
      await new Promise((r) => setTimeout(r, demoraMs));
      return { version: viajes.length, cambios: {}, aplicados: [], rechazados: [] };
    }
  };
  return { modulos: { baseLocal, api }, viajes };
}

describe('Avisos automáticos de sincronización', () => {
  it('al abrir la app, los avisos que llegan juntos hacen un solo viaje', async () => {
    const { modulos, viajes } = simulados();
    const motor = crearSincronizador({ modulos });
    const enCurso = motor.sincronizar('inicio');
    motor.sincronizar('red');
    motor.sincronizar('volver');
    await enCurso;
    // Recién terminó bien: otro aviso automático no hace falta.
    await motor.sincronizar('red');
    assert.equal(viajes.length, 1);
    assert.equal(motor.estado().fase, 'al-dia');
  });

  it('un cambio o "Sincronizar ahora" durante un viaje sí se repite al terminar', async () => {
    const { modulos, viajes } = simulados();
    const motor = crearSincronizador({ modulos });
    const enCurso = motor.sincronizar('inicio');
    motor.sincronizar('cambio');
    await enCurso;
    assert.equal(viajes.length, 2);
    await motor.sincronizar('manual');
    assert.equal(viajes.length, 3);
  });
});
