// explicación del archivo: HTML del RECIBO de un pago a una cuidadora (se convierte en PDF con expo-print).
// Lo firma la cuidadora: en efectivo, al recibir la plata; en transferencia, como constancia.
// Muestra: quién cobra, cuánto, por qué guardias (fechas, horas, horas x2 de feriado), medio y cuenta de origen.
// Está separado de pdf.js para poder probarlo en la compu sin Expo.
import { dinero, fechaLarga, horasDeGuardia, horasDobles, importeDeGuardia, numeroCorto, rangoGuardia } from './calculos.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function htmlRecibo(pago, { cuidador = null, guardias = [], nombrePaciente = () => '', agencia = '' } = {}) {
  const quien = cuidador?.nombre_completo || pago.titular_cuenta || '';
  const periodo = pago.periodo_desde
    ? (pago.periodo_desde === pago.periodo_hasta ? `del ${fechaLarga(pago.periodo_desde)}` : `del ${fechaLarga(pago.periodo_desde)} al ${fechaLarga(pago.periodo_hasta)}`)
    : '';
  const efectivo = /efectivo/i.test(pago.medio || '');
  const filas = guardias.map((g) => `
    <tr>
      <td class="izq">${esc(rangoGuardia(g))}</td>
      <td class="izq">${esc(nombrePaciente(g.id_paciente) || '—')}</td>
      <td>${numeroCorto(horasDeGuardia(g))}</td>
      <td>${horasDobles(g) ? numeroCorto(horasDobles(g)) : ''}</td>
      <td>${dinero(g.valor_hora)}</td>
      <td class="der">${dinero(importeDeGuardia(g))}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8" />
<title>Recibo ${esc(quien)} ${esc(fechaLarga(pago.fecha))}</title>
<style>
  @page { size: A4 portrait; margin: 18mm 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #102a12; font-size: 12px; }
  .cabecera { background: #14561A; color: #fff; padding: 12px 16px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
  .cabecera h1 { margin: 0; font-size: 22px; letter-spacing: 1px; }
  .monto { font-size: 26px; font-weight: bold; }
  .texto { font-size: 14px; line-height: 1.6; margin: 18px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #222; padding: 4px 6px; text-align: center; }
  th { background: #E3FBE6; font-size: 11px; text-transform: uppercase; }
  td.izq { text-align: left; } td.der { text-align: right; }
  .datos { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-top: 14px; font-size: 12px; }
  .datos b { display: block; font-size: 10px; text-transform: uppercase; color: #2F5D35; }
  .firmas { display: flex; justify-content: space-between; margin-top: 70px; gap: 40px; }
  .firma { flex: 1; border-top: 1px solid #000; padding-top: 4px; text-align: center; font-size: 11px; }
</style></head>
<body>
  <div class="cabecera">
    <h1>RECIBO</h1>
    <div class="monto">${dinero(pago.monto)}</div>
  </div>
  <p class="texto">
    Recibí${agencia ? ` de <b>${esc(agencia)}</b>` : ''} la suma de <b>${dinero(pago.monto)}</b>
    ${efectivo ? 'en efectivo' : `por ${esc(pago.medio || 'transferencia')}`}
    en concepto de <b>${esc((pago.concepto || 'honorarios').toLowerCase())}</b>${pago.horas ? ` por ${numeroCorto(pago.horas)} horas de cuidado` : ''}${periodo ? ` ${periodo}` : ''}.
  </p>
  ${guardias.length ? `
  <table>
    <tr><th>Guardia</th><th>Paciente</th><th>Horas</th><th>Horas x2 (feriado)</th><th>Valor hora</th><th>Importe</th></tr>
    ${filas}
  </table>` : ''}
  <div class="datos">
    <div><b>Fecha de pago</b>${esc(fechaLarga(pago.fecha))}</div>
    <div><b>Medio</b>${esc(pago.medio || '')}</div>
    ${pago.pagado_por ? `<div><b>Pagó</b>${esc(pago.pagado_por)}</div>` : ''}
    ${pago.cuenta ? `<div><b>Desde la cuenta</b>${esc(pago.cuenta)}</div>` : ''}
    <div><b>Titular de la cuenta que recibe</b>${esc(pago.titular_cuenta || '')}</div>
    ${pago.cuenta_banco ? `<div><b>Cuenta y banco</b>${esc(pago.cuenta_banco)}</div>` : ''}
    ${pago.notas ? `<div><b>Notas</b>${esc(pago.notas)}</div>` : ''}
  </div>
  <div class="firmas">
    <div class="firma">Firma de ${esc(quien)}</div>
    <div class="firma">Aclaración y DNI</div>
  </div>
</body></html>`;
}
