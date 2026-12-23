// Pruebas de lo que ven las directoras de cada llegada y salida.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guardiasDelDia, mapaDelPunto, mapaHastaElDomicilio, renglonDe, renglonesDe } from '../services/llegadas.js';

const g = { id: 'g1', id_cuidador: 'c1', ingreso: '2026-12-22 20:00', salida: '2026-12-23 08:00' };
const ms = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const f = (x = {}) => ({ id_guardia: 'g1', id_cuidador: 'c1', tipo: 'entrada', momento: ms(22, 20, 2), recibido: ms(22, 20, 2), ubicacion: 'ok', latitud: -34.5, longitud: -58.4, precision_m: 12, simulada: false, ...x });

describe('Llegadas', () => {
  it('dice la hora, si fue a horario y si hay ubicación', () => {
    const r = renglonDe('entrada', g, f());
    assert.equal(r.texto, 'Llegada: 20:02, a horario');
    assert.equal(r.lugar, 'Con ubicación (margen de 12 m).');
    assert.deepEqual([r.tono, r.avisos, r.punto], ['bien', [], { latitud: -34.5, longitud: -58.4 }]);
    assert.match(renglonDe('entrada', g, f({ momento: ms(22, 21, 10), recibido: ms(22, 21, 10) })).texto, /1 h 10 min después de lo previsto/);
    assert.match(renglonDe('entrada', g, f({ momento: ms(22, 19, 40), recibido: ms(22, 19, 40) })).texto, /20 min antes de lo previsto/);
  });

  it('en rojo si llegó tarde o se fue antes; quedarse de más o llegar temprano no', () => {
    const tono = (tipo, d, h, m) => renglonDe(tipo, g, f({ tipo, momento: ms(d, h, m), recibido: ms(d, h, m) })).tono;
    assert.deepEqual([tono('entrada', 22, 20, 30), tono('salida', 23, 7, 30)], ['mal', 'mal']);
    assert.deepEqual([tono('entrada', 22, 19, 30), tono('salida', 23, 8, 40), tono('entrada', 22, 20, 8)], ['bien', 'bien', 'bien']);
  });

  it('avisa si llegó tarde el aviso, si la hora está adelantada o si la ubicación es falsa', () => {
    assert.match(renglonDe('entrada', g, f({ recibido: ms(23, 9) })).avisos[0], /09:00 \(23\/12\)/);
    assert.match(renglonDe('entrada', g, f({ recibido: ms(22, 19, 30) })).avisos[0], /adelantada/);
    const falsa = renglonDe('entrada', g, f({ simulada: true }));
    assert.equal(falsa.tono, 'mal');
    assert.match(falsa.avisos[0], /puede ser falsa/);
  });

  it('sin ubicación explica por qué y no ofrece el mapa', () => {
    const r = renglonDe('entrada', g, f({ ubicacion: 'sin-permiso', latitud: null, longitud: null }));
    assert.match(r.lugar, /no le dio permiso/);
    assert.equal(r.punto, null);
  });

  it('sin fichaje distingue: no usa la app, todavía no es la hora, no marcó', () => {
    const con = { fichajes: [], con_app: ['c1'] };
    const textos = (resp, h) => renglonesDe(g, resp, new Date(h)).map((r) => r.texto);
    assert.deepEqual(textos({ fichajes: [], con_app: [] }, ms(22, 21)), ['Llegada: todavía no usa la app', 'Salida: todavía no usa la app']);
    assert.deepEqual(textos(con, ms(22, 19)), ['Llegada: todavía no', 'Salida: todavía no']);
    assert.deepEqual(textos(con, ms(22, 21)), ['Llegada: sin marcar', 'Salida: todavía no']);
    // Lo que marcó otra cuidadora no se le cuenta a la que está ahora en la guardia.
    assert.deepEqual(textos({ ...con, fichajes: [f({ id_cuidador: 'otra' })] }, ms(22, 21))[0], 'Llegada: sin marcar');
  });

  it('el día incluye la guardia de la noche anterior, y no la que terminó a las 00:00', () => {
    const lista = [{ ...g, id: 'manana', ingreso: '2026-12-23 08:00', salida: '2026-12-23 20:00' }, g, { ...g, id: 'medianoche', ingreso: '2026-12-22 12:00', salida: '2026-12-23 00:00' }, { ...g, id: 'cortada', estado: 'inconclusa' }];
    assert.deepEqual(guardiasDelDia(lista, '2026-12-23').map((x) => x.id), ['g1', 'manana']);
    assert.deepEqual(guardiasDelDia(lista, '2026-12-24'), []);
  });

  it('enlaces del mapa', () => {
    const p = { latitud: -34.5, longitud: -58.4 };
    assert.match(mapaDelPunto(p), /query=-34\.5,-58\.4$/);
    assert.match(mapaHastaElDomicilio(p, { direccion: 'Calle 1 & 2', localidad: 'Olivos' }), /destination=Calle%201%20%26%202%2C%20Olivos/);
    assert.equal(mapaHastaElDomicilio(p, {}), null);
  });
});
