// explicación del archivo: pruebas del Excel del informe. Comprueba que el archivo trae FÓRMULAS (no números fijos)
// iguales a las de la planilla original y que los valores que muestra al abrirlo coinciden con los de la app.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { armarExcelInforme } from '../services/excelInforme.js';
import { resumenPeriodo } from '../services/calculos.js';

const VH = 100000 / 24;
const tramos = [
  ['2026-10-19 09:00', '2026-10-19 19:00', 'a'], ['2026-10-19 19:00', '2026-10-20 07:00', 'a'], ['2026-10-20 07:00', '2026-10-20 19:30', 'b'],
  ['2026-10-20 19:30', '2026-10-21 07:00', 'a'], ['2026-10-21 07:00', '2026-10-21 20:00', 'b'], ['2026-10-21 20:00', null, 'a']
];
const guardias = tramos.map(([ingreso, salida, c], n) => ({ id: `g${n}`, id_cuidador: c, id_paciente: 'p', ingreso, salida, valor_hora: n === 4 ? 5000 : VH, tipo_guardia: '12 horas', estado: 'finalizada', id_pago: n < 2 ? 'x' : null }));
const pagos = [{ id: 'x', titular_cuenta: 'Titular Ejemplo', cuenta_banco: '0000 Banco Ejemplo', fecha: '2026-10-21', monto: 100000, horas: 24, medio: 'Transf bancaria', concepto: 'Honorarios', cuenta: 'Cuenta agencia' }];
const cuidadores = [{ id: 'a', nombre_completo: 'Ana' }, { id: 'b', nombre_completo: 'Bea' }];
const r = resumenPeriodo({ guardias, pagos, cuidadores }, { id: 'x', desde: '2026-10-01', hasta: '2026-10-31' });
const nombres = { a: 'Ana', b: 'Bea' };
const xlsx = armarExcelInforme(r, { nombreCuidador: (id) => nombres[id], nombrePaciente: () => 'Paciente', titulo: 'Informe octubre 2026' });

const archivos = unzipSync(xlsx);
const hoja = strFromU8(archivos['xl/worksheets/sheet1.xml']);
const desarmar = (t) => t.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const celdas = {};
for (const m of hoja.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>(?:<f>([^<]*)<\/f>)?(?:<v>([^<]*)<\/v>)?(?:<is><t[^>]*>([^<]*)<\/t><\/is>)?<\/c>)/g)) {
  celdas[m[1]] = { f: m[2] ? desarmar(m[2]) : null, v: m[3] !== undefined ? Number(m[3]) : (m[4] ? desarmar(m[4]) : null) };
}
const buscarFormula = (re) => Object.entries(celdas).filter(([, c]) => c.f && re.test(c.f));
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);

describe('Excel del informe', () => {
  it('es un .xlsx válido que se recalcula al abrirlo', () => {
    assert.ok(archivos['[Content_Types].xml'] && archivos['xl/workbook.xml']);
    assert.match(strFromU8(archivos['xl/workbook.xml']), /fullCalcOnLoad="1"/);
  });

  it('las horas de cada guardia son una fórmula (salida − ingreso) × 24 y dan lo mismo que la app', () => {
    const h3 = celdas.H3;
    assert.match(h3.f, /\(E3\+G3-A3-C3\)\*24/);
    for (let fila = 3; fila < 3 + tramos.length; fila += 1) {
      const c = (col) => celdas[`${col}${fila}`]?.v;
      if (!celdas[`G${fila}`]?.v && celdas[`G${fila}`]?.v !== 0) { assert.equal(c('H'), 0); continue; }
      cerca(c('H'), Math.round((c('E') + c('G') - c('A') - c('C')) * 24 * 100) / 100);
    }
    assert.equal(celdas.I3.f, '100000/24');
  });

  it('el resumen por cuidadora usa SUMIF / SUMPRODUCT y coincide con la app', () => {
    const sumif = buscarFormula(/^SUMIF\(/);
    const sumprod = buscarFormula(/^SUMPRODUCT\(/);
    assert.equal(sumif.length, r.filas.length);
    assert.equal(sumprod.length, r.filas.length);
    for (const f of r.filas) {
      const [celda] = Object.entries(celdas).find(([k, c]) => k.startsWith('K') && String(c.v).toUpperCase() === f.cuidador.toUpperCase()) || [];
      assert.ok(celda, `falta ${f.cuidador}`);
      const n = celda.slice(1);
      cerca(celdas[`L${n}`].v, f.horas);
      cerca(celdas[`M${n}`].v, f.importe);
    }
  });

  it('trae guardias de 12 h + horas extras, tabla PAGOS, total abonado y diferencia', () => {
    assert.ok(buscarFormula(/INT\(.*\/12\)\*12/).length >= r.filas.length);
    assert.ok(buscarFormula(/MOD\(.*,12\)/).length >= r.filas.length);
    const textos = Object.values(celdas).map((c) => c.v).filter((v) => typeof v === 'string');
    for (const t of ['PAGOS', 'TOTAL ABONADO', 'DIFERENCIA']) assert.ok(textos.some((x) => x.toUpperCase().includes(t)), `falta ${t}`);
    const totalH = buscarFormula(/^SUM\(H3:H/)[0][1];
    cerca(totalH.v, r.totales.horas);
  });
});
