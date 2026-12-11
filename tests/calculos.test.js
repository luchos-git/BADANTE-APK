// Pruebas de las cuentas de la app (no necesitan servidor): npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../services/calculos.js';

describe('Horas e importes (como la planilla)', () => {
  it('calcula las horas entre ingreso y salida, aunque pase la medianoche', () => {
    assert.equal(c.horasEntre('2026-10-19 19:00', '2026-10-20 07:00'), 12);
    assert.equal(c.horasEntre('2026-10-20 07:00', '2026-10-20 19:30'), 12.5);
    assert.equal(c.horasEntre('2026-10-22 16:30', '2026-10-23 19:30'), 27);
  });
  it('una guardia de 12 horas vale $50.000 con la hora a 100000/24', () => {
    assert.equal(c.importeDeGuardia({ ingreso: '2026-10-19 19:00', salida: '2026-10-20 07:00', valor_hora: c.VALOR_HORA_INICIAL }), 50000);
  });
  it('lee valores escritos de distintas formas', () => {
    assert.equal(c.leerNumero('100000/24'), 100000 / 24);
    assert.equal(c.leerNumero('$ 4.166,67'), 4166.67);
    assert.equal(c.leerNumero('1,60'), 1.6);
    assert.equal(c.leerNumero('50.000'), 50000);
  });
  it('muestra el dinero en formato argentino', () => {
    assert.equal(c.dinero(839566), '$ 839.566,00');
    assert.equal(c.dinero(52083.333), '$ 52.083,33');
  });
});

describe('Estados de guardia', () => {
  const ahora = new Date(2026, 10, 20, 22, 0);   // 20 nov 22 hs
  it('activa, disponible (todavía no empezó), finalizada e inconclusa', () => {
    assert.equal(c.estadoGuardia({ ingreso: '2026-11-20 20:00', salida: '2026-11-21 10:00' }, ahora), 'activa');
    assert.equal(c.estadoGuardia({ ingreso: '2026-11-23 13:00', salida: '2026-11-23 18:00' }, ahora), 'disponible');
    assert.equal(c.estadoGuardia({ ingreso: '2026-11-19 08:00', salida: '2026-11-19 20:00' }, ahora), 'finalizada');
    assert.equal(c.estadoGuardia({ ingreso: '2026-11-20 20:00', salida: '2026-11-21 10:00', estado: 'inconclusa' }, ahora), 'inconclusa');
  });
  it('arma el texto de la tarjeta como en el diseño', () => {
    assert.equal(c.rangoGuardia({ ingreso: '2026-11-20 20:00', salida: '2026-11-21 10:00' }), '20 a 21 nov, 20hs a 10hs');
  });
});

describe('Quincenas, informes y pagos pendientes', () => {
  const cuidadores = [{ id: 'a', nombre_completo: 'Ana' }, { id: 'b', nombre_completo: 'Caro' }];
  const g = (id, cuid, ingreso, salida, extra = {}) => ({ id, id_cuidador: cuid, ingreso, salida, valor_hora: 100000 / 24, ...extra });
  const guardias = [
    g('1', 'a', '2026-12-01 07:00', '2026-12-01 19:00'),
    g('2', 'a', '2026-12-10 19:00', '2026-12-11 07:00', { id_pago: 'p1' }),
    g('3', 'b', '2026-12-16 07:00', '2026-12-17 07:00'),
    g('4', 'b', '2026-12-20 07:00', '2026-12-20 19:00')
  ];
  const pagos = [{ id: 'p1', fecha: '2026-12-12', monto: 50000, titular_cuenta: 'Ana' }];

  it('quincenas del 1 al 16 y del 17 a fin de mes, con el título del diseño', () => {
    const q = c.periodoQuincena(2026, 12, 1);
    assert.equal(q.titulo, 'DICIEMBRE 1 A 16, 2026');
    assert.equal(c.periodoQuincena(2026, 12, 2).hasta, '2026-12-31');
    assert.equal(c.periodoQuincena(2027, 2, 2).hasta, '2027-02-28');
  });
  it('resume el período por cuidador con pagado y saldo', () => {
    const r = c.resumenPeriodo({ guardias, pagos, cuidadores }, c.periodoQuincena(2026, 12, 1));
    assert.equal(r.guardias.length, 3);
    const ana = r.filas.find((f) => f.cuidador === 'Ana');
    assert.deepEqual([ana.horas, ana.importe, ana.pagado, ana.saldo], [24, 100000, 50000, 50000]);
    assert.equal(r.totales.importe, 200000);
    assert.equal(r.totales.pagos, 50000);
  });
  it('pagos pendientes: solo guardias terminadas y sin pago', () => {
    const r = c.pagosPendientes({ guardias, cuidadores }, new Date(2026, 11, 20, 12, 0));
    assert.equal(r.cantidad, 2);
    assert.equal(r.total, 50000 + 100000);   // Ana 12 h + Caro 24 h (la del 20 todavía está activa)
  });
  it('lista los informes con los más nuevos primero', () => {
    const lista = c.listarInformes(guardias, pagos, { ahora: new Date(2026, 11, 20) });
    assert.deepEqual(lista.map((x) => x.id), ['2026-12-2', '2026-12-1']);
  });
  it('próximos cierres: el 16 y el último día del mes a las 9', () => {
    const [a, b] = c.proximosCierres(new Date(2026, 11, 7, 10, 0));
    assert.equal(a.getDate(), 16);
    assert.equal(b.getDate(), 31);
  });
});

describe('Búsqueda y filtros', () => {
  const personas = [
    { id: 1, nombre_completo: 'Elena Suárez Mendez', edad: 35, localidad: 'Jose C Paz', genero: 'Femenino', altura: 1.6 },
    { id: 2, nombre_completo: 'Ana Gonzales', edad: 28, localidad: 'Olivos', genero: 'Femenino', altura: 1.55 },
    { id: 3, nombre_completo: 'Martin Gomez', edad: 45, localidad: 'Jose C Paz', genero: 'Masculino', altura: 1.8 }
  ];
  it('busca sin importar tildes ni mayúsculas', () => {
    assert.deepEqual(c.filtrarPersonas(personas, { texto: 'elena suarez' }).map((p) => p.id), [1]);
  });
  it('filtra por localidad y edad "+30" (como los chips del diseño)', () => {
    assert.deepEqual(c.filtrarPersonas(personas, { localidad: 'jose c paz', edad: '+30' }).map((p) => p.id), [1, 3]);
    assert.deepEqual(c.filtrarPersonas(personas, { edad: '30-40', genero: 'Femenino' }).map((p) => p.id), [1]);
  });
});
