// explicación del archivo: HTML del informe que después se convierte en PDF.
// Muestra lo pedido: cuándo (ingreso/salida), dónde (localidad), con quién (cuidador/a y paciente), cuánto la hora,
// el total sumando las horas, la forma de guardia, y la tabla PAGOS con el mismo formato de la planilla.
// Está separado de pdf.js para poder probarlo en la compu sin Expo.
import { aFecha, dinero, estadoGuardia, fechaLarga, horasDeGuardia, horasDobles, importeDeGuardia, numeroCorto } from './calculos.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = (texto) => { const f = aFecha(texto); return f ? `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}` : ''; };
const ESTADOS = { activa: 'Activa', finalizada: 'Finalizada', inconclusa: 'Inconclusa', disponible: 'Disponible' };

export function htmlInforme(resumen, { nombreCuidador = () => '', nombrePaciente = () => '', notas = '', generadoPor = '', ahora = new Date() } = {}) {
  const { periodo, filas, guardias, pagos, totales } = resumen;
  const filasResumen = filas.map((f) => `
    <tr>
      <td class="izq">${esc(f.cuidador)}</td><td>${f.guardias}</td><td>${numeroCorto(f.horas)}</td>
      <td>${f.valor_hora !== null ? dinero(f.valor_hora) : 'varios'}</td><td>${dinero(f.importe)}</td>
      <td>${dinero(f.pagado)}</td><td class="${f.saldo > 0 ? 'rojo' : ''}">${dinero(f.saldo)}</td>
    </tr>`).join('');

  const filasGuardias = guardias.map((g) => `
    <tr>
      <td>${fechaLarga(g.ingreso)}</td><td>${hora(g.ingreso)}</td>
      <td class="izq">${esc(nombreCuidador(g.id_cuidador))}</td>
      <td>${g.salida ? fechaLarga(g.salida) : '—'}</td><td>${g.salida ? hora(g.salida) : '—'}</td>
      <td>${numeroCorto(horasDeGuardia(g))}${horasDobles(g) ? `<br><small>+${numeroCorto(horasDobles(g))} x2 feriado</small>` : ''}</td>
      <td class="izq">${esc(nombrePaciente(g.id_paciente) || '—')}</td>
      <td class="izq">${esc(g.localidad || '—')}</td>
      <td>${esc(g.tipo_guardia || '')}</td>
      <td>${ESTADOS[estadoGuardia(g, ahora)]}${g.id_pago ? ' · pagada' : ''}</td>
      <td>${dinero(g.valor_hora)}</td><td>${dinero(importeDeGuardia(g))}</td>
      <td class="izq notas">${esc(g.notas || '')}</td>
    </tr>`).join('');

  const filasPagos = pagos.map((p) => `
    <tr>
      <td class="izq">${esc(p.titular_cuenta)}</td><td>${esc(p.cuenta_banco || '')}</td><td>${fechaLarga(p.fecha)}</td>
      <td class="der">${dinero(p.monto)}</td><td>${p.horas ? numeroCorto(p.horas) : ''}</td>
      <td>${esc(p.medio || '')}</td><td>${esc(p.concepto || '')}</td><td>${esc(p.cuenta || '')}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8" />
<title>Informe ${esc(periodo.titulo)}</title>
<style>
  @page { size: A4 landscape; margin: 14mm 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #102a12; font-size: 10.5px; }
  .cabecera { background: #14561A; color: #fff; padding: 10px 14px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
  .cabecera h1 { margin: 0; font-size: 20px; letter-spacing: .5px; }
  .cabecera .periodo { font-family: Georgia, serif; font-size: 16px; }
  h2 { font-family: Georgia, serif; font-size: 15px; margin: 16px 0 6px; border-bottom: 2px solid #14561A; display: inline-block; padding-right: 30px; }
  .totales { display: flex; gap: 10px; margin-top: 10px; }
  .total { flex: 1; background: #E3FBE6; border: 1px solid #9BD8A2; border-radius: 6px; padding: 6px 8px; }
  .total b { display: block; font-size: 15px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { border: 1px solid #222; padding: 3px 5px; text-align: center; }
  th { background: #E3FBE6; font-size: 10px; text-transform: uppercase; }
  td.izq { text-align: left; } td.der { text-align: right; } td.rojo { color: #c00; font-weight: bold; }
  td.notas { font-size: 9px; max-width: 160px; }
  table.pagos { border: 3px solid #000; }
  table.pagos caption { font-weight: bold; border: 3px solid #000; border-bottom: none; padding: 3px; }
  table.pagos th { background: #fff; text-decoration: underline; }
  .vacio { color: #666; font-style: italic; }
  .notasInforme { white-space: pre-wrap; border: 1px solid #9BD8A2; border-radius: 6px; padding: 8px; background: #F6FFF7; }
  .pie { margin-top: 14px; font-size: 9px; color: #555; }
  tr { page-break-inside: avoid; }
</style></head>
<body>
  <div class="cabecera"><h1>BADANTE ADMIN</h1><div class="periodo">Informe ${esc(periodo.titulo)}</div></div>
  <div class="totales">
    <div class="total">Guardias<b>${totales.guardias}</b></div>
    <div class="total">Horas realizadas<b>${numeroCorto(totales.horas)}</b></div>
    <div class="total">Total por horas<b>${dinero(totales.importe)}</b></div>
    <div class="total">Ya pagado<b>${dinero(totales.pagado)}</b></div>
    <div class="total">Falta pagar<b>${dinero(totales.saldo)}</b></div>
  </div>

  <h2>Resumen por cuidador/a</h2>
  ${filas.length ? `<table><thead><tr><th>Cuidador/a</th><th>Guardias</th><th>Horas</th><th>Valor hora</th><th>Total</th><th>Pagado</th><th>Saldo</th></tr></thead>
  <tbody>${filasResumen}</tbody>
  <tfoot><tr><th class="izq">TOTAL</th><th>${totales.guardias}</th><th>${numeroCorto(totales.horas)}</th><th></th><th>${dinero(totales.importe)}</th><th>${dinero(totales.pagado)}</th><th>${dinero(totales.saldo)}</th></tr></tfoot></table>`
    : '<p class="vacio">No hay guardias en este período.</p>'}

  <h2>Detalle de guardias</h2>
  ${guardias.length ? `<table><thead>
    <tr><th colspan="2">Ingreso</th><th rowspan="2">Cuidador/a</th><th colspan="2">Salida</th><th rowspan="2">Horas</th><th rowspan="2">Paciente</th><th rowspan="2">Localidad</th><th rowspan="2">Forma de guardia</th><th rowspan="2">Estado</th><th rowspan="2">$ hora</th><th rowspan="2">Importe</th><th rowspan="2">Notas</th></tr>
    <tr><th>Fecha</th><th>Hora</th><th>Fecha</th><th>Hora</th></tr></thead>
    <tbody>${filasGuardias}</tbody>
    <tfoot><tr><th colspan="5" class="izq">TOTAL</th><th>${numeroCorto(totales.horas)}</th><th colspan="5"></th><th>${dinero(totales.importe)}</th><th></th></tr></tfoot></table>`
    : '<p class="vacio">Sin guardias.</p>'}

  <h2>Pagos</h2>
  ${pagos.length ? `<table class="pagos"><caption>PAGOS</caption><thead><tr><th>Titular cuenta</th><th>n° cuenta y banco</th><th>Fecha</th><th>$</th><th>horas</th><th>Medio</th><th>Concepto</th><th>Cuenta</th></tr></thead>
  <tbody>${filasPagos}</tbody>
  <tfoot><tr><th colspan="3" class="izq">TOTAL PAGADO</th><th class="der">${dinero(totales.pagos)}</th><th colspan="4"></th></tr></tfoot></table>`
    : '<p class="vacio">No se registraron pagos en este período.</p>'}

  ${notas ? `<h2>Notas</h2><div class="notasInforme">${esc(notas)}</div>` : ''}
  <p class="pie">Período ${fechaLarga(periodo.desde)} al ${fechaLarga(periodo.hasta)} · Generado el ${fechaLarga(`${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`)}${generadoPor ? ` por ${esc(generadoPor)}` : ''} · Badante Admin</p>
</body></html>`;
}
