// explicación del archivo: informe diario de movimientos en PDF y su envío por mail.
// Todos los días, a partir de la hora INFORME_HORA (por defecto las 7, hora de Argentina), se arma un PDF con todo
// lo que se cargó, cambió o borró el día anterior y se manda a INFORME_PARA. Si ese día no hubo movimientos no se manda nada.
// Render gratis se duerme, así que el control no depende de un reloj: se revisa cada 10 minutos y en cada visita a
// /api/salud (UptimeRobot la visita cada 5 minutos). La tabla informes_diarios evita mandar el mismo día dos veces.
import PDFDocument from 'pdfkit';
import pool from '../config/conexion.js';
import { correoConfigurado, enviarCorreo } from './correo.js';
import { borrarViejos, movimientosDelDia, nombresParaInforme, prepararTablas } from './movimientos.js';

// ---------- formatos ----------
const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const dinero = (v) => (v === null || v === undefined || v === '' ? '' : pesos.format(Number(v)).replace(/\u00a0/g, ' '));
const numero = (v) => (v === null || v === undefined || v === '' ? '' : String(Math.round(Number(v) * 100) / 100).replace('.', ','));
const fechaHora = (v) => {
  if (!v) return '';
  const [d, h = ''] = String(v).split(/[ T]/);
  const [a, m, dia] = d.split('-');
  return `${dia}/${m}/${a}${h ? ` ${h.slice(0, 5)}` : ''}`;
};
const fechaSola = (v) => (v ? fechaHora(String(v).slice(0, 10)) : '');
export const diaEscrito = (dia) => new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const horaArgentina = (ms) => (ms ? fechaHora(new Date(Number(ms) - 3 * 3_600_000).toISOString()) : '');
const siNo = (v) => (Number(v) ? 'Sí' : 'No');

export const NOMBRE_TABLA = {
  cuidadores: 'Cuidador/a', pacientes: 'Paciente', familiares: 'Familiar', guardias: 'Guardia', pagos: 'Pago',
  notas_informe: 'Notas de informe', archivos: 'Documento', comprobantes: 'Comprobante de pago', configuracion: 'Configuración', tarifas: 'Tarifa', feriados: 'Feriado',
  categorias_gasto: 'Categoría de gasto', gastos: 'Gasto', gastos_fijos: 'Gasto fijo', cuotas: 'Compra en cuotas', ingresos: 'Otro ingreso'
};
export const NOMBRE_ACCION = { alta: 'Nuevo', cambio: 'Modificado', baja: 'Borrado', restaurado: 'Recuperado' };
const COLOR_ACCION = { alta: '#2F6B37', cambio: '#2F63C4', baja: '#B03A2E', restaurado: '#8A6D1E' };
const TIPO_ARCHIVO = { cv: 'CV', foto: 'Foto', antecedentes: 'Antecedentes penales', recomendacion: 'Recomendación' };

// Columnas de cada tipo, como en la planilla: [título, ancho relativo, cómo se muestra]
const FICHAS = (n) => ({
  guardias: [
    ['Cuidador/a', 3, (f) => n.cuidador(f.id_cuidador)],
    ['Paciente', 3, (f) => n.paciente(f.id_paciente)],
    ['Ingreso', 2.2, (f) => fechaHora(f.ingreso)],
    ['Salida', 2.2, (f) => fechaHora(f.salida)],
    ['Horas', 1.2, (f) => numero(f.horas)],
    ['Valor hora', 1.8, (f) => dinero(f.valor_hora)],
    ['Horas x2', 1.2, (f) => (Number(f.horas_dobles) ? numero(f.horas_dobles) : '')],
    ['Total', 2, (f) => (f.horas !== null && f.horas !== undefined && f.valor_hora !== null ? dinero((Number(f.horas) + Number(f.horas_dobles || 0)) * Number(f.valor_hora)) : '')],
    ['Paga la familia', 2, (f) => (f.valor_hora_familia !== null && f.valor_hora_familia !== undefined ? dinero(f.valor_hora_familia) : '')],
    ['Tipo', 1.8, (f) => f.tipo_guardia || ''],
    ['Estado', 1.5, (f) => f.estado || ''],
    ['Localidad', 2, (f) => f.localidad || ''],
    ['Pago', 1.3, (f) => (f.id_pago ? 'Pagada' : 'Sin pagar')]
  ],
  pagos: [
    ['Cuidador/a', 3, (f) => n.cuidador(f.id_cuidador)],
    ['Fecha', 1.6, (f) => fechaSola(f.fecha)],
    ['Monto', 2, (f) => dinero(f.monto)],
    ['Horas', 1.1, (f) => numero(f.horas)],
    ['Medio', 1.6, (f) => f.medio || ''],
    ['Concepto', 1.8, (f) => f.concepto || ''],
    ['Titular de la cuenta', 2.6, (f) => f.titular_cuenta || ''],
    ['Cuenta y banco', 2.4, (f) => f.cuenta_banco || ''],
    ['Período', 2.4, (f) => (f.periodo_desde ? `${fechaSola(f.periodo_desde)} al ${fechaSola(f.periodo_hasta)}` : '')],
    ['Notas', 2.4, (f) => f.notas || '']
  ],
  cuidadores: [
    ['Nombre', 3, (f) => f.nombre_completo || ''],
    ['Teléfono', 1.8, (f) => f.telefono || ''],
    ['Localidad', 1.8, (f) => f.localidad || ''],
    ['Edad', 0.9, (f) => f.edad ?? ''],
    ['Experiencia', 1.6, (f) => f.experiencia || ''],
    ['Alias de pago', 1.9, (f) => f.alias_pago || ''],
    ['Titular de la cuenta', 2.4, (f) => f.titular_cuenta || ''],
    ['Cuenta y banco', 2.2, (f) => f.cuenta_banco || ''],
    ['Forma de pago', 1.6, (f) => (f.forma_pago === 'al_terminar' ? 'Al terminar' : 'Semanal')],
    ['Activo', 1, (f) => siNo(f.activo)]
  ],
  pacientes: [
    ['Nombre', 3, (f) => f.nombre_completo || ''],
    ['Edad', 0.9, (f) => f.edad ?? ''],
    ['Localidad', 1.8, (f) => f.localidad || ''],
    ['Dirección', 2.6, (f) => f.direccion || ''],
    ['Cuidador/a', 2.6, (f) => n.cuidador(f.id_cuidador)],
    ['Obra social', 2, (f) => f.obra_social || ''],
    ['Emergencias', 2.4, (f) => [f.emergencia_servicio, f.emergencia_telefono].filter(Boolean).join(' · ')],
    ['Condición o tratamiento', 4, (f) => f.condicion_tratamiento || '']
  ],
  tarifas: [
    ['Paciente', 3, (f) => n.paciente(f.id_paciente)],
    ['Cuidador/a', 3, (f) => (f.id_cuidador ? n.cuidador(f.id_cuidador) : 'Todas')],
    ['Tipo de guardia', 1.8, (f) => f.tipo_guardia || 'Todas'],
    ['Paga la familia (hora)', 2, (f) => dinero(f.valor_hora_familia)],
    ['% cuidadora', 1.2, (f) => (f.porcentaje_cuidadora !== null && f.porcentaje_cuidadora !== undefined ? `${numero(f.porcentaje_cuidadora)} %` : '')],
    ['Desde', 1.6, (f) => fechaSola(f.vigente_desde)]
  ],
  feriados: [
    ['Fecha', 1.6, (f) => fechaSola(f.fecha)],
    ['Nombre', 4, (f) => f.nombre || ''],
    ['Alcance', 1.6, (f) => f.alcance || ''],
    ['Tipo', 1.4, (f) => f.tipo || '']
  ],
  familiares: [
    ['Nombre', 3, (f) => f.nombre_completo || ''],
    ['Familiar de', 2.8, (f) => n.paciente(f.id_paciente)],
    ['Parentesco', 1.6, (f) => f.rol_familiar || ''],
    ['Teléfono', 1.8, (f) => f.telefono || ''],
    ['Otro teléfono', 1.8, (f) => f.telefono_alt || ''],
    ['Localidad', 1.8, (f) => f.localidad || ''],
    ['Principal', 1, (f) => siNo(f.principal)]
  ],
  notas_informe: [
    ['Quincena', 1.5, (f) => (f.id ? `${f.id.slice(5, 7)}/${f.id.slice(0, 4)} · ${f.id.endsWith('1') ? '1ra' : '2da'} quincena` : '')],
    ['Notas', 8, (f) => f.notas || '']
  ],
  archivos: [
    ['Cuidador/a', 3, (f) => n.cuidador(f.id_cuidador)],
    ['Tipo', 2, (f) => TIPO_ARCHIVO[f.tipo] || f.tipo || ''],
    ['Archivo', 3, (f) => f.nombre || ''],
    ['Descripción', 3, (f) => f.descripcion || ''],
    ['Fecha', 1.5, (f) => fechaSola(f.fecha)],
    ['Tamaño', 1.2, (f) => (f.tamanio ? `${Math.max(1, Math.round(f.tamanio / 1024))} KB` : '')]
  ],
  comprobantes: [
    ['A quién', 3, (f) => f.a_quien || ''],
    ['Archivo', 3, (f) => f.nombre || ''],
    ['Subido', 2, (f) => horaArgentina(f.subido_en)],
    ['Anulado', 2, (f) => horaArgentina(f.anulado_en)]
  ],
  // Finanzas de la agencia
  categorias_gasto: [
    ['Nombre', 4, (f) => [f.icono, f.nombre].filter(Boolean).join(' ')],
    ['Tope por mes', 2, (f) => (f.tope_mensual !== null && f.tope_mensual !== undefined ? dinero(f.tope_mensual) : 'Sin tope')]
  ],
  gastos: [
    ['Fecha', 1.6, (f) => fechaSola(f.fecha)],
    ['Qué se pagó', 4, (f) => f.concepto || ''],
    ['Monto', 2, (f) => dinero(f.monto)],
    ['Medio', 1.6, (f) => f.medio || '']
  ],
  gastos_fijos: [
    ['Qué es', 4, (f) => f.concepto || ''],
    ['Monto por mes', 2, (f) => dinero(f.monto)],
    ['Desde', 1.4, (f) => f.desde_mes || ''],
    ['Hasta', 1.4, (f) => f.hasta_mes || 'Sin fin']
  ],
  cuotas: [
    ['Qué se compró', 4, (f) => f.concepto || ''],
    ['Cuota', 2, (f) => dinero(f.valor_cuota)],
    ['Cuotas', 1, (f) => f.cantidad_cuotas ?? ''],
    ['Primera', 1.4, (f) => f.primer_mes || '']
  ],
  ingresos: [
    ['Fecha', 1.6, (f) => fechaSola(f.fecha)],
    ['De qué es', 4, (f) => f.concepto || ''],
    ['Monto', 2, (f) => dinero(f.monto)]
  ],
  configuracion: [
    ['Dato', 3, (f) => ({ valor_hora: 'Valor de la hora', dia_corte: 'Día de corte' }[f.id] || f.id || '')],
    ['Valor', 6, (f) => (f.id === 'valor_hora' ? dinero(f.valor) : f.valor ?? '')]
  ]
});

// Datos que no entran en las columnas: van en un renglón "Otros datos" debajo de la ficha.
const EXTRAS = {
  guardias: [['Notas', 'notas']],
  cuidadores: [['Altura', 'altura'], ['Género', 'genero'], ['Descripción', 'descripcion'], ['Enlace del CV', 'cv_url']],
  pacientes: [['Altura', 'altura'], ['Género', 'genero'], ['Descripción', 'descripcion'], ['N° de afiliado', 'nro_afiliado'], ['Jurisdicción', 'jurisdiccion']],
  tarifas: [['Notas', 'notas']],
  gastos: [['Notas', 'notas']],
  gastos_fijos: [['Notas', 'notas']],
  cuotas: [['Notas', 'notas']],
  ingresos: [['Notas', 'notas']],
  pagos: [['Quién pagó', 'pagado_por'], ['Cuenta desde la que se pagó', 'cuenta']],
  archivos: [['Tipo de archivo', 'mime']]
};
const extrasDe = (tabla) => (EXTRAS[tabla] || []).map(([titulo, col]) => [titulo, 0, (f) => f?.[col] ?? '']);

// Qué cambió en una modificación: [["Valor hora", "$ 4.166,67", "$ 5.000,00"], ...]
export const cambiosDe = (ficha, antes, despues) => ficha
  .map(([titulo, , mostrar]) => [titulo, String(mostrar(antes) ?? ''), String(mostrar(despues) ?? '')])
  .filter(([, a, d]) => a !== d);

// ---------- PDF ----------
const MARGEN = 32;
const VERDE = '#2F5D35';

function tabla(doc, columnas, filas, { tamanio = 8 } = {}) {
  const ancho = doc.page.width - MARGEN * 2;
  const total = columnas.reduce((s, c) => s + c[1], 0);
  const anchos = columnas.map((c) => (c[1] / total) * ancho);
  const dibujarFila = (celdas, { encabezado = false } = {}) => {
    doc.font(encabezado ? 'Helvetica-Bold' : 'Helvetica').fontSize(tamanio);
    const alto = Math.max(...celdas.map((t, i) => doc.heightOfString(String(t ?? ''), { width: anchos[i] - 6 }))) + 6;
    if (doc.y + alto > doc.page.height - MARGEN) doc.addPage();
    const y = doc.y;
    let x = MARGEN;
    celdas.forEach((t, i) => {
      if (encabezado) doc.rect(x, y, anchos[i], alto).fill('#DDECDD');
      doc.rect(x, y, anchos[i], alto).lineWidth(0.5).stroke('#8DB592');
      doc.fillColor('#18291A').text(String(t ?? ''), x + 3, y + 3, { width: anchos[i] - 6 });
      x += anchos[i];
    });
    doc.x = MARGEN;
    doc.y = y + alto;
  };
  dibujarFila(columnas.map((c) => c[0]), { encabezado: true });
  filas.forEach((f) => dibujarFila(f));
}

export async function armarPdf(dia, movimientos, nombres) {
  const n = {
    cuidador: (id) => (id ? nombres.cuidadores.get(id) || '(no encontrado)' : ''),
    paciente: (id) => (id ? nombres.pacientes.get(id) || '(no encontrado)' : '')
  };
  const fichas = FICHAS(n);
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: MARGEN, info: { Title: `Movimientos del ${dia}`, Author: 'Badante Admin' } });
  const partes = [];
  doc.on('data', (p) => partes.push(p));
  const listo = new Promise((ok) => doc.on('end', ok));

  // Encabezado y resumen
  doc.font('Helvetica-Bold').fontSize(18).fillColor(VERDE).text('Badante Admin · Registro de movimientos');
  doc.font('Helvetica').fontSize(11).fillColor('#18291A').text(`Día: ${diaEscrito(dia)} (de 00:00 a 23:59, hora de Argentina)`);
  doc.fontSize(9).fillColor('#56635A').text(`${movimientos.length} movimiento(s). "Borrado" muestra todos los datos que tenía, para poder cargarlo de nuevo si fue un error.`);
  doc.moveDown(0.6);

  const conteo = {};
  for (const m of movimientos) {
    conteo[m.tabla] ??= { alta: 0, cambio: 0, baja: 0, restaurado: 0 };
    conteo[m.tabla][m.accion] += 1;
  }
  tabla(doc, [['Qué', 3], ['Nuevos', 1], ['Modificados', 1], ['Borrados', 1], ['Recuperados', 1]],
    Object.entries(conteo).map(([t, c]) => [NOMBRE_TABLA[t] || t, c.alta, c.cambio, c.baja, c.restaurado]), { tamanio: 9 });
  const guardiasNuevas = movimientos.filter((m) => m.tabla === 'guardias' && m.accion === 'alta').map((m) => m.despues);
  if (guardiasNuevas.length) {
    const horas = guardiasNuevas.reduce((s, g) => s + (Number(g.horas) || 0), 0);
    const plata = guardiasNuevas.reduce((s, g) => s + (Number(g.horas) || 0) * (Number(g.valor_hora) || 0), 0);
    doc.moveDown(0.3).font('Helvetica').fontSize(9).fillColor('#18291A')
      .text(`Guardias nuevas: ${guardiasNuevas.length} · ${numero(horas)} horas · ${dinero(plata)} en total.`);
  }

  // Cada movimiento, del más viejo al más nuevo
  for (const m of movimientos) {
    const ficha = fichas[m.tabla];
    if (!ficha) continue;
    if (doc.y > doc.page.height - MARGEN - 90) doc.addPage();
    doc.moveDown(0.8);
    const y = doc.y;
    doc.rect(MARGEN, y, doc.page.width - MARGEN * 2, 18).fill(COLOR_ACCION[m.accion] || VERDE);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF')
      .text(`${m.fecha.slice(11, 16)} hs  ·  ${NOMBRE_TABLA[m.tabla] || m.tabla}  ·  ${NOMBRE_ACCION[m.accion] || m.accion}`, MARGEN + 6, y + 4);
    doc.x = MARGEN;
    doc.y = y + 22;
    const datos = m.accion === 'baja' ? m.antes || m.despues : m.despues;
    if (m.accion === 'baja') doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#B03A2E').text('Datos que tenía antes de borrarse:').moveDown(0.2);
    tabla(doc, ficha, [ficha.map(([, , mostrar]) => mostrar(datos))]);
    const otros = extrasDe(m.tabla).map(([titulo, , mostrar]) => [titulo, String(mostrar(datos))]).filter(([, v]) => v);
    if (otros.length) {
      doc.moveDown(0.2).font('Helvetica').fontSize(8).fillColor('#18291A')
        .text(`Otros datos: ${otros.map(([t, v]) => `${t}: ${v}`).join('  ·  ')}`, { width: doc.page.width - MARGEN * 2 });
    }
    if (m.accion === 'cambio' && m.antes) {
      const cambios = cambiosDe([...ficha, ...extrasDe(m.tabla)], m.antes, m.despues);
      if (cambios.length) {
        doc.moveDown(0.3);
        tabla(doc, [['Qué cambió', 2], ['Antes', 3], ['Ahora', 3]], cambios);
      }
    }
  }

  doc.end();
  await listo;
  return Buffer.concat(partes);
}

// ---------- envío ----------
const HORA_ENVIO = () => Math.min(Math.max(Number(process.env.INFORME_HORA ?? 7), 0), 23);

const anotar = (dia, estado, { cantidad = 0, error = null, sumarIntento = false } = {}) => pool.query(
  `INSERT INTO informes_diarios (dia, estado, cantidad, intentos, error) VALUES (?, ?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE estado = VALUES(estado), cantidad = VALUES(cantidad), error = VALUES(error), intentos = intentos + ?`,
  [dia, estado, cantidad, sumarIntento ? 1 : 0, error, sumarIntento ? 1 : 0]
);

// Arma y manda el informe de un día. Devuelve 'enviado' o 'vacio' (sin movimientos: no se manda nada).
export async function enviarInformeDe(dia, { mandarVacio = false } = {}) {
  const movimientos = await movimientosDelDia(dia);
  if (!movimientos.length && !mandarVacio) return { estado: 'vacio', cantidad: 0 };
  const pdf = await armarPdf(dia, movimientos, await nombresParaInforme());
  await enviarCorreo({
    asunto: `Badante Admin · Movimientos del ${fechaSola(dia)} (${movimientos.length})`,
    html: `<p>Hola. Va adjunto el registro de movimientos del <b>${diaEscrito(dia)}</b>: ${movimientos.length} movimiento(s).</p>
<p>En el PDF figura todo lo que se cargó, modificó o borró ese día. Lo borrado aparece con todos los datos que tenía.</p>
<p style="color:#666">Este mail lo manda solo el servidor de Badante Admin todos los días que hubo movimientos.</p>`,
    adjuntos: [{ nombre: `movimientos-${dia}.pdf`, contenido: pdf }]
  });
  return { estado: 'enviado', cantidad: movimientos.length };
}

// Revisa si falta mandar el informe de ayer (o de los 3 días anteriores, si el servidor estuvo apagado).
let revisando = null;
export function revisarInformeDiario() {
  if (!correoConfigurado()) return Promise.resolve({ estado: 'sin-configurar' });
  revisando ??= (async () => {
    try {
      await prepararTablas();
      const [[{ hora }]] = await pool.query('SELECT HOUR(NOW()) AS hora');
      const [dias] = await pool.query(
        "SELECT DATE_FORMAT(CURDATE() - INTERVAL d DAY, '%Y-%m-%d') AS dia FROM (SELECT 3 AS d UNION ALL SELECT 2 UNION ALL SELECT 1) t ORDER BY d DESC"
      );
      const resultados = [];
      for (const { dia } of dias) {
        const esAyer = dia === dias[dias.length - 1].dia;
        if (esAyer && Number(hora) < HORA_ENVIO()) continue;
        const [[previo]] = await pool.query(
          'SELECT estado, intentos, actualizado > NOW() - INTERVAL 30 MINUTE AS reciente FROM informes_diarios WHERE dia = ?', [dia]
        );
        if (previo && ['enviado', 'vacio'].includes(previo.estado)) continue;
        if (previo && previo.estado === 'error' && (previo.intentos >= 5 || Number(previo.reciente))) continue;
        try {
          const r = await enviarInformeDe(dia);
          await anotar(dia, r.estado, { cantidad: r.cantidad });
          resultados.push({ dia, ...r });
        } catch (error) {
          console.error(`No se pudo mandar el informe del ${dia}:`, error.message);
          await anotar(dia, 'error', { error: error.message.slice(0, 250), sumarIntento: true });
          resultados.push({ dia, estado: 'error', error: error.message });
        }
      }
      if (resultados.some((r) => r.estado === 'enviado')) await borrarViejos();
      return { estado: 'revisado', resultados };
    } finally {
      revisando = null;
    }
  })();
  return revisando;
}
