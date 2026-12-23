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
  it('pagos pendientes (semanal): solo guardias terminadas, sin pago y de semanas ya cerradas', () => {
    // Domingo 20/12 al mediodía: la semana del 14 al 20 todavía no cerró, así que la de Caro (16 al 17) no entra.
    const r = c.pagosPendientes({ guardias, cuidadores }, new Date(2026, 11, 20, 12, 0));
    assert.equal(r.cantidad, 1);
    assert.equal(r.total, 50000);
    // Lunes 21/12: ya cerró la semana; entra Caro 24 h + la del 20 (12 h).
    const lunes = c.pagosPendientes({ guardias, cuidadores }, new Date(2026, 11, 21, 9, 0));
    assert.equal(lunes.total, 50000 + 100000 + 50000);
  });
  it('pagos pendientes (al terminar): entra apenas termina la guardia', () => {
    const conHospital = [{ id: 'a', nombre_completo: 'Ana' }, { id: 'b', nombre_completo: 'Caro', forma_pago: 'al_terminar' }];
    const r = c.pagosPendientes({ guardias, cuidadores: conHospital }, new Date(2026, 11, 20, 12, 0));
    assert.equal(r.total, 50000 + 100000);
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

describe('Pedidos de las directoras (fase 1)', () => {
  it('desglosa las horas como ellas: 26 h = 2 guardias de 12 h + 2 h', () => {
    assert.equal(c.desgloseHoras(c.horasEntre('2026-12-17 13:00', '2026-12-18 15:00')), '2 guardias de 12 h + 2 h');
    assert.equal(c.desgloseHoras(c.horasEntre('2026-12-18 15:00', '2026-12-19 14:00')), '1 guardia de 12 h + 11 h');
    assert.equal(c.desgloseHoras(12), '1 guardia de 12 h');
  });
  it('feriado x2: solo las horas que caen dentro del feriado, a la cuidadora y a la familia', () => {
    const feriados = [{ fecha: '2026-12-25', alcance: 'nacional', tipo: 'feriado' }];
    const g = { ingreso: '2026-12-24 20:00', salida: '2026-12-25 08:00', valor_hora: 3000, valor_hora_familia: 5000 };
    g.horas_dobles = c.horasEnFeriado(g, feriados);
    assert.equal(g.horas_dobles, 8);
    assert.equal(c.importeDeGuardia(g), (12 + 8) * 3000);
    assert.equal(c.importeFamilia(g), (12 + 8) * 5000);
  });
  it('feriados de CABA o Provincia solo valen para pacientes de esa jurisdicción', () => {
    const feriados = [{ fecha: '2027-03-10', alcance: 'CABA' }];
    const g = { ingreso: '2027-03-10 08:00', salida: '2027-03-10 20:00' };
    assert.equal(c.horasEnFeriado(g, feriados, 'CABA'), 12);
    assert.equal(c.horasEnFeriado(g, feriados, 'Provincia'), 0);
    assert.equal(c.horasEnFeriado(g, feriados, null), 0);
  });
  it('el valor de la cuidadora es un porcentaje de lo que paga la familia', () => {
    assert.equal(c.valorHoraCuidadora(5000, 70), 3500);
  });
  it('elige la tarifa más específica y vigente', () => {
    const tarifas = [
      { id: '1', id_paciente: 'p', vigente_desde: '2026-01-01', valor_hora_familia: 4000 },
      { id: '2', id_paciente: 'p', vigente_desde: '2026-12-15', valor_hora_familia: 4500 },
      { id: '3', id_paciente: 'p', id_cuidador: 'ana', vigente_desde: '2026-01-01', valor_hora_familia: 5000 },
      { id: '4', id_paciente: 'p', tipo_guardia: '24 horas', vigente_desde: '2026-01-01', valor_hora_familia: 3800 }
    ];
    assert.equal(c.tarifaPara(tarifas, { id_paciente: 'p', id_cuidador: 'bea', tipo_guardia: '12 horas', fecha: '2026-12-01' }).id, '1');
    assert.equal(c.tarifaPara(tarifas, { id_paciente: 'p', id_cuidador: 'bea', tipo_guardia: '12 horas', fecha: '2026-12-20' }).id, '2');
    assert.equal(c.tarifaPara(tarifas, { id_paciente: 'p', id_cuidador: 'ana', tipo_guardia: '12 horas', fecha: '2026-12-20' }).id, '3');
    assert.equal(c.tarifaPara(tarifas, { id_paciente: 'p', id_cuidador: 'bea', tipo_guardia: '24 horas', fecha: '2026-12-20' }).id, '4');
    assert.equal(c.tarifaPara(tarifas, { id_paciente: 'otro', fecha: '2026-12-20' }), null);
  });
  it('semanas de lunes a domingo y avisos lunes y viernes a las 9', () => {
    const s = c.semanaDeFecha('2026-12-17 13:00');
    assert.deepEqual([s.desde, s.hasta], ['2026-12-14', '2026-12-20']);
    assert.equal(c.semanaCerrada('2026-12-20 23:00', new Date(2026, 11, 20, 23, 59)), false);
    assert.equal(c.semanaCerrada('2026-12-20 23:00', new Date(2026, 11, 21, 0, 0)), true);
    const avisos = c.proximosAvisosSemanales(new Date(2026, 11, 17, 10, 0), 2);
    assert.deepEqual(avisos.map((a) => [a.fecha.getDate(), a.tipo]), [[18, 'recordatorio'], [21, 'cierre']]);
  });
});
