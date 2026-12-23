// Pruebas de las cuentas de Finanzas (no necesitan servidor): npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../services/finanzas.js';

const cat = (id, nombre, tope = null) => ({ id, nombre, tope_mensual: tope });

describe('Meses', () => {
  it('suma y resta meses pasando de año', () => {
    assert.equal(f.sumarMeses('2026-12', 1), '2027-01');
    assert.equal(f.sumarMeses('2027-01', -1), '2026-12');
    assert.equal(f.mesesEntre('2026-11', '2027-02'), 3);
    assert.equal(f.nombreMes('2027-01'), 'Enero 2027');
  });
});

describe('Gastos fijos', () => {
  const alquiler = { id: 'a', concepto: 'Alquiler', id_categoria: 'casa', monto: 480000, desde_mes: '2027-01', hasta_mes: null };
  it('aparecen solos todos los meses desde que empiezan', () => {
    assert.equal(f.fijosDelMes([alquiler], '2026-12').length, 0);
    assert.equal(f.fijosDelMes([alquiler], '2027-01').length, 1);
    assert.equal(f.fijosDelMes([alquiler], '2028-06').length, 1);
  });
  it('un cambio de monto vale desde ese mes y no toca los anteriores', () => {
    const [viejo, nuevo] = f.cambiarFijoDesde(alquiler, '2027-04', { monto: 520000 });
    assert.equal(viejo.id, 'a');
    assert.equal(viejo.hasta_mes, '2027-03');
    assert.equal(nuevo.id, undefined);   // fila nueva
    assert.equal(nuevo.desde_mes, '2027-04');
    assert.equal(nuevo.monto, 520000);
    const filas = [viejo, { ...nuevo, id: 'b' }];
    assert.equal(f.fijosDelMes(filas, '2027-03')[0].monto, 480000);
    assert.equal(f.fijosDelMes(filas, '2027-04')[0].monto, 520000);
  });
  it('si se cambia en el mismo mes que empezó, se corrige la misma fila', () => {
    const filas = f.cambiarFijoDesde(alquiler, '2027-01', { monto: 500000 });
    assert.equal(filas.length, 1);
    assert.equal(filas[0].monto, 500000);
  });
  it('"ya no se paga" lo corta desde ese mes', () => {
    assert.deepEqual(f.terminarFijo(alquiler, '2027-05'), { id: 'a', hasta_mes: '2027-04' });
    assert.deepEqual(f.terminarFijo(alquiler, '2027-01'), { id: 'a', eliminado: 1 });
  });
});

describe('Cuotas', () => {
  const celular = { id: 'c', concepto: 'Celular', valor_cuota: 58000, cantidad_cuotas: 12, primer_mes: '2026-12' };
  it('cada mes toma la cuota que le toca', () => {
    assert.equal(f.cuotaDelMes(celular, '2026-11'), null);
    assert.equal(f.cuotaDelMes(celular, '2026-12'), 1);
    assert.equal(f.cuotaDelMes(celular, '2027-11'), 12);
    assert.equal(f.cuotaDelMes(celular, '2027-12'), null);
    assert.equal(f.ultimoMesDeCuotas(celular), '2027-11');
  });
  it('calcula lo comprometido y los próximos 12 meses', () => {
    assert.equal(f.comprometidoEnCuotas([celular], '2026-12'), 58000 * 12);
    assert.equal(f.comprometidoEnCuotas([celular], '2027-11'), 58000);
    assert.equal(f.comprometidoEnCuotas([celular], '2027-12'), 0);
    const prox = f.proximasCuotas([celular], '2027-10', 4);
    assert.deepEqual(prox.map((x) => x.total), [58000, 58000, 0, 0]);
  });
});

describe('Resumen del mes', () => {
  const datos = {
    categorias: [cat('casa', 'Oficina', 500000), cat('serv', 'Servicios', 100000)],
    guardias: [
      // 12 h a $6.000 la hora que paga la familia = $72.000
      { id: 'g1', ingreso: '2027-01-10 08:00', salida: '2027-01-10 20:00', valor_hora_familia: 6000, horas_dobles: 0 },
      // sin tarifa (guardia vieja): no suma y se avisa
      { id: 'g2', ingreso: '2027-01-11 08:00', salida: '2027-01-11 20:00', valor_hora_familia: null },
      // de otro mes
      { id: 'g3', ingreso: '2027-02-01 08:00', salida: '2027-02-01 20:00', valor_hora_familia: 6000 }
    ],
    ingresos: [{ id: 'i1', fecha: '2027-01-05', concepto: 'Inscripción', monto: 28000 }],
    pagos: [{ id: 'p1', fecha: '2027-01-15', monto: 40000 }],
    gastos: [
      { id: 'x1', fecha: '2027-01-03', concepto: 'Luz', id_categoria: 'serv', monto: 95000 },
      { id: 'x2', fecha: '2027-01-20', concepto: 'Gas', id_categoria: 'serv', monto: 10000 },
      { id: 'x3', fecha: '2027-01-21', concepto: 'Algo', id_categoria: 'borrada', monto: 1000 }
    ],
    fijos: [{ id: 'a', concepto: 'Alquiler', id_categoria: 'casa', monto: 480000, desde_mes: '2026-06' }],
    cuotas: [{ id: 'c', concepto: 'Silla', id_categoria: 'casa', valor_cuota: 30000, cantidad_cuotas: 3, primer_mes: '2026-12' }]
  };
  const r = f.resumenMes(datos, '2027-01');

  it('lo que entró: guardias (con la tarifa de la familia) + otros ingresos', () => {
    assert.equal(r.deGuardias, 72000);
    assert.equal(r.guardiasSinTarifa, 1);
    assert.equal(r.deOtros, 28000);
    assert.equal(r.cobrado, 100000);
  });
  it('lo que salió: gastos, fijos, cuotas y pagos a cuidadoras, cada uno en su categoría', () => {
    const por = Object.fromEntries(r.porCategoria.map((c) => [c.id, c.gastado]));
    assert.equal(por.casa, 480000 + 30000);
    assert.equal(por.serv, 105000);
    assert.equal(por[f.CATEGORIA_CUIDADORAS.id], 40000);
    assert.equal(por[f.SIN_CATEGORIA.id], 1000);
    assert.equal(r.gastado, 510000 + 105000 + 40000 + 1000);
    assert.equal(r.queda, 100000 - r.gastado);
  });
  it('pone en rojo las categorías que se pasaron del tope', () => {
    assert.deepEqual(r.pasadas.map((c) => c.id).sort(), ['casa', 'serv']);
  });
  it('dice de cada $100 cuánto se fue', () => {
    assert.equal(r.deCadaCien, Math.round((r.gastado / r.cobrado) * 100));
    assert.equal(f.resumenMes({ categorias: [] }, '2027-01').deCadaCien, null);
  });
});
