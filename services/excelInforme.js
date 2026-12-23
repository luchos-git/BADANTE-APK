// explicación del archivo: arma el informe en Excel (.xlsx) con la MISMA forma y las MISMAS cuentas que la planilla
// que se usaba antes (INGRESO / CUIDADORA / SALIDA / HORAS, el resumen por cuidadora y la tabla PAGOS).
// Las celdas llevan FÓRMULAS de Excel, no números sueltos: si después de descargarlo se corrige una hora,
// se cambia el valor de la hora o se agrega un pago, la planilla vuelve a calcular todo sola, igual que antes.
//
// Cuentas (las mismas que la planilla y que la app):
//   HORAS de cada guardia  = (fecha y hora de SALIDA - fecha y hora de INGRESO) × 24, con 2 decimales
//   VALOR HORA             = 100000/24 (o el valor propio de la guardia)
//   VALOR DE HORAS         = horas × valor hora, sumado por cuidadora
//   GUARDIAS DE 12 HORAS   = guardias completas × 12 × valor hora   ·   HORAS EXTRAS = horas que sobran × valor hora
//   TOTAL ABONADO          = suma de la tabla PAGOS   ·   DIFERENCIA = total a pagar - total abonado
//
// Se arma "a mano" (XML dentro de un zip) para no depender de librerías pesadas: funciona igual en el celular y en la web.
import { zipSync } from 'fflate';

const VALOR_HORA_PLANILLA = 100000 / 24;

// ---------- utilidades ----------
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const columna = (n) => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const ref = (col, fila) => `${col}${fila}`;
const bytes = (texto) => new TextEncoder().encode(texto);

// Fecha y hora de la app ('AAAA-MM-DD HH:MM') a número de Excel (días desde 30/12/1899 + fracción del día).
const serialFecha = (texto) => {
  const [a, m, d] = String(texto).slice(0, 10).split('-').map(Number);
  return (Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
};
const serialHora = (texto) => {
  const [h, mi] = String(texto).slice(11, 16).split(':').map(Number);
  return ((h || 0) * 60 + (mi || 0)) / 1440;
};
const redondear2 = (n) => Math.round(n * 100) / 100;

// Escribe la fórmula de un valor hora: si es el de la planilla queda "=100000/24", como en el Excel original.
const formulaValorHora = (v) => (Math.abs(Number(v) - VALOR_HORA_PLANILLA) < 0.000_01 ? '100000/24' : null);

// ---------- estilos ----------
// Índices de cellXfs (ver ESTILOS más abajo)
const E = { normal: 0, titulo: 1, fecha: 2, hora: 3, texto: 4, horas: 5, dinero: 6, totalTexto: 7, totalDinero: 8, totalHoras: 9, tituloGrande: 10, nota: 11 };
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3">
<numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>
<numFmt numFmtId="165" formatCode="hh:mm"/>
<numFmt numFmtId="166" formatCode="&quot;$&quot;\\ #,##0.00"/>
</numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="14"/><color rgb="FF14561A"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF14561A"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE3FBE6"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FF9BD8A2"/></left><right style="thin"><color rgb="FF9BD8A2"/></right><top style="thin"><color rgb="FF9BD8A2"/></top><bottom style="thin"><color rgb="FF9BD8A2"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="2" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="166" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="2" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---------- hoja ----------
// Guarda las celdas por fila: { fila: { col: xml } }
function crearHoja() {
  const filas = new Map();
  const unidas = [];
  const poner = (col, fila, xml) => {
    if (!filas.has(fila)) filas.set(fila, new Map());
    filas.get(fila).set(col, xml);
  };
  return {
    unidas,
    texto: (col, fila, valor, estilo = E.texto) => poner(col, fila, `<c r="${ref(col, fila)}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`),
    numero: (col, fila, valor, estilo = E.normal) => poner(col, fila, `<c r="${ref(col, fila)}" s="${estilo}"><v>${Number(valor) || 0}</v></c>`),
    // "calculado" es el resultado que ya calculó la app: Excel lo muestra al abrir y lo vuelve a calcular solo.
    formula: (col, fila, f, calculado, estilo = E.normal) => poner(col, fila, `<c r="${ref(col, fila)}" s="${estilo}"><f>${esc(f)}</f><v>${Number.isFinite(calculado) ? calculado : 0}</v></c>`),
    vacia: (col, fila, estilo) => poner(col, fila, `<c r="${ref(col, fila)}" s="${estilo}"/>`),
    unir: (desde, hasta) => unidas.push(`${desde}:${hasta}`),
    xml: (anchos) => {
      const orden = (a, b) => (a.length - b.length) || (a < b ? -1 : 1);
      const cuerpo = [...filas.keys()].sort((a, b) => a - b).map((f) => {
        const celdas = [...filas.get(f).entries()].sort(([a], [b]) => orden(a, b)).map(([, x]) => x).join('');
        return `<row r="${f}">${celdas}</row>`;
      }).join('');
      const cols = anchos.map(([c, w]) => `<col min="${c}" max="${c}" width="${w}" customWidth="1"/>`).join('');
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${cuerpo}</sheetData>
${unidas.length ? `<mergeCells count="${unidas.length}">${unidas.map((u) => `<mergeCell ref="${u}"/>`).join('')}</mergeCells>` : ''}
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>
</worksheet>`;
    }
  };
}

// ---------- informe ----------
// resumen: lo que devuelve resumenPeriodo() de services/calculos.js
export function armarExcelInforme(resumenOriginal, { nombreCuidador = () => '', nombrePaciente = () => '', titulo = '' } = {}) {
  const h = crearHoja();
  // En la hoja, la columna HORAS lleva las horas que se pagan: las trabajadas + otra vez las de feriado (x2).
  const masDobles = (x) => ({ ...x, horas: redondear2(Number(x.horas || 0) + Number(x.horas_dobles || 0)) });
  const resumen = { ...resumenOriginal, filas: resumenOriginal.filas.map(masDobles), totales: masDobles(resumenOriginal.totales) };

  // Encabezados (filas 1 y 2), igual que la planilla
  h.texto('A', 1, 'INGRESO', E.titulo); h.vacia('B', 1, E.titulo); h.vacia('C', 1, E.titulo); h.unir('A1', 'C1');
  h.texto('D', 1, 'CUIDADORA', E.titulo); h.vacia('D', 2, E.titulo); h.unir('D1', 'D2');
  h.texto('E', 1, 'SALIDA', E.titulo); h.vacia('F', 1, E.titulo); h.vacia('G', 1, E.titulo); h.unir('E1', 'G1');
  h.texto('H', 1, 'HORAS', E.titulo); h.vacia('H', 2, E.titulo); h.unir('H1', 'H2');
  h.texto('I', 1, 'VALOR HORA', E.titulo); h.vacia('I', 2, E.titulo); h.unir('I1', 'I2');
  h.texto('J', 1, 'NOTAS', E.titulo); h.vacia('J', 2, E.titulo); h.unir('J1', 'J2');
  h.texto('A', 2, 'FECHA', E.titulo); h.vacia('B', 2, E.titulo); h.unir('A2', 'B2');
  h.texto('C', 2, 'HORA', E.titulo);
  h.texto('E', 2, 'FECHA', E.titulo); h.vacia('F', 2, E.titulo); h.unir('E2', 'F2');
  h.texto('G', 2, 'HORA', E.titulo);

  // Guardias
  const guardias = resumen.guardias;
  const primera = 3;
  const ultima = Math.max(primera, primera + guardias.length - 1);
  guardias.forEach((g, i) => {
    const f = primera + i;
    h.numero('A', f, serialFecha(g.ingreso), E.fecha); h.vacia('B', f, E.fecha); h.unir(`A${f}`, `B${f}`);
    h.numero('C', f, serialHora(g.ingreso), E.hora);
    h.texto('D', f, (nombreCuidador(g.id_cuidador) || '').toUpperCase());
    if (g.salida) {
      h.numero('E', f, serialFecha(g.salida), E.fecha);
      h.numero('G', f, serialHora(g.salida), E.hora);
    } else {
      h.vacia('E', f, E.fecha); h.vacia('G', f, E.hora);
    }
    h.vacia('F', f, E.fecha); h.unir(`E${f}`, `F${f}`);
    const horas = g.salida ? redondear2((serialFecha(g.salida) + serialHora(g.salida) - serialFecha(g.ingreso) - serialHora(g.ingreso)) * 24) : 0;
    // Horas en feriado: se suman otra vez (x2). Quedan a la vista en la fórmula: "...*24,2)+8".
    const dobles = g.salida ? redondear2(Number(g.horas_dobles || 0)) : 0;
    h.formula('H', f, `IF(OR(E${f}="",G${f}=""),0,ROUND((E${f}+G${f}-A${f}-C${f})*24,2)${dobles ? `+${dobles}` : ''})`, horas + dobles, E.horas);
    const fv = formulaValorHora(g.valor_hora);
    if (fv) h.formula('I', f, fv, Number(g.valor_hora), E.dinero); else h.numero('I', f, Number(g.valor_hora) || 0, E.dinero);
    const nota = [nombrePaciente(g.id_paciente), g.localidad, g.tipo_guardia, dobles ? `incluye ${String(dobles).replace('.', ',')} h de feriado x2` : '', g.estado === 'inconclusa' ? 'INCONCLUSA' : '', g.id_pago ? 'pagada' : '', g.notas]
      .filter(Boolean).join(' · ');
    h.texto('J', f, nota, E.nota);
  });
  if (!guardias.length) { h.texto('A', primera, 'Sin guardias en este período', E.texto); h.unir(`A${primera}`, `J${primera}`); }

  // TOTAL de horas, debajo de las guardias
  const filaTotal = ultima + 1;
  const rangoH = `H${primera}:H${ultima}`;
  h.texto('A', filaTotal, 'TOTAL', E.totalTexto); ['B', 'C', 'D'].forEach((c) => h.vacia(c, filaTotal, E.totalTexto)); h.unir(`A${filaTotal}`, `D${filaTotal}`);
  h.formula('H', filaTotal, `SUM(${rangoH})`, resumen.totales.horas, E.totalHoras);

  // Resumen por cuidadora (K:M), al lado de las guardias, como en la planilla
  h.texto('K', 1, 'CUIDADORA', E.titulo); h.vacia('K', 2, E.titulo); h.unir('K1', 'K2');
  h.texto('L', 1, 'TOTAL HORAS', E.titulo); h.vacia('L', 2, E.titulo); h.unir('L1', 'L2');
  h.texto('M', 1, 'VALOR  DE HORAS', E.titulo); h.vacia('M', 2, E.titulo); h.unir('M1', 'M2');
  const rD = `$D$${primera}:$D$${ultima}`;
  const rH = `$H$${primera}:$H$${ultima}`;
  const rI = `$I$${primera}:$I$${ultima}`;
  let f = primera;
  const filasResumen = [];
  for (const c of resumen.filas) {
    const nombre = c.cuidador.toUpperCase();
    h.texto('K', f, nombre);
    h.formula('L', f, `SUMIF(${rD},K${f},${rH})`, c.horas, E.horas);
    h.formula('M', f, `SUMPRODUCT((${rD}=K${f})*${rH}*${rI})`, c.importe, E.dinero);
    filasResumen.push({ f, c });
    f += 1;
  }
  const filaTotalResumen = f;
  const desdeR = primera;
  const hastaR = Math.max(primera, f - 1);
  h.texto('K', filaTotalResumen, 'total horas', E.totalTexto);
  h.formula('L', filaTotalResumen, `SUM(L${desdeR}:L${hastaR})`, resumen.totales.horas, E.totalHoras);
  h.formula('M', filaTotalResumen, `SUM(M${desdeR}:M${hastaR})`, resumen.totales.importe, E.totalDinero);

  // Guardias de 12 horas + horas extras (la cuenta "ANA 8G + 6,5HS" de la planilla).
  // Va debajo de todo, para no tapar las notas de las guardias.
  f = Math.max(filaTotal, filaTotalResumen) + 2;
  h.texto('J', f, 'TOTAL', E.titulo); h.texto('K', f, 'CUIDADORA', E.titulo); h.texto('L', f, 'GUARDIAS DE 12 HORAS', E.titulo); h.texto('M', f, 'HORAS EXTRAS', E.titulo);
  const inicio12 = f + 1;
  let suma12 = 0;
  let sumaExtras = 0;
  for (const { f: fr, c } of filasResumen) {
    f += 1;
    const completas = Math.floor(c.horas / 12);
    const extras = redondear2(c.horas - completas * 12);
    const promedio = c.horas ? c.importe / c.horas : 0;
    // valor hora de la cuidadora = lo que cobra / horas (si todas sus guardias valen 100000/24, da eso)
    const vh = `IF(L${fr}=0,0,M${fr}/L${fr})`;
    h.texto('K', f, `${c.cuidador.toUpperCase()}   ${completas}G + ${String(extras).replace('.', ',')}HS`);
    suma12 += completas * 12 * promedio;
    sumaExtras += (c.horas - completas * 12) * promedio;
    h.formula('L', f, `INT(L${fr}/12)*12*${vh}`, completas * 12 * promedio, E.dinero);
    h.formula('M', f, `MOD(L${fr},12)*${vh}`, (c.horas - completas * 12) * promedio, E.dinero);
    h.formula('J', f, `L${f}+M${f}`, c.importe, E.dinero);
  }
  const fin12 = Math.max(inicio12, f);
  f += 1;
  h.texto('K', f, 'TOTAL', E.totalTexto);
  h.formula('J', f, `SUM(J${inicio12}:J${fin12})`, resumen.totales.importe, E.totalDinero);
  h.formula('L', f, `SUM(L${inicio12}:L${fin12})`, redondear2(suma12), E.totalDinero);
  h.formula('M', f, `SUM(M${inicio12}:M${fin12})`, redondear2(sumaExtras), E.totalDinero);
  const filaTotal12 = f;

  // Tabla PAGOS (O:V), igual que la foto: TITULAR CUENTA, n° cuenta y banco, FECHA, $, horas, MEDIO, Concepto, CUENTA
  h.texto('O', 1, 'PAGOS', E.titulo); ['P', 'Q', 'R', 'S', 'T', 'U', 'V'].forEach((c) => h.vacia(c, 1, E.titulo)); h.unir('O1', 'V1');
  ['TITULAR CUENTA', 'n° cuenta y banco', 'FECHA', '$', 'horas', 'MEDIO', 'Concepto', 'CUENTA'].forEach((t, i) => h.texto(columna(14 + i), 2, t, E.titulo));
  const pagos = resumen.pagos;
  pagos.forEach((p, i) => {
    const fp = primera + i;
    h.texto('O', fp, p.titular_cuenta || '');
    h.texto('P', fp, p.cuenta_banco || '');
    h.numero('Q', fp, serialFecha(p.fecha), E.fecha);
    h.numero('R', fp, Number(p.monto) || 0, E.dinero);
    if (p.horas !== null && p.horas !== undefined && p.horas !== '') h.numero('S', fp, Number(p.horas), E.horas); else h.vacia('S', fp, E.horas);
    h.texto('T', fp, p.medio || '');
    h.texto('U', fp, p.concepto || '');
    h.texto('V', fp, p.cuenta || '');
  });
  const ultimaPago = Math.max(primera, primera + pagos.length - 1);
  // (si hay muchos pagos, la tabla PAGOS queda al costado y no se cruza con nada: está en O:V)
  const filaTotalPagos = ultimaPago + 1;
  h.texto('O', filaTotalPagos, 'TOTAL ABONADO', E.totalTexto); h.vacia('P', filaTotalPagos, E.totalTexto); h.vacia('Q', filaTotalPagos, E.totalTexto);
  h.formula('R', filaTotalPagos, `SUM(R${primera}:R${ultimaPago})`, resumen.totales.pagos, E.totalDinero);
  const horasPagos = pagos.reduce((s, p) => s + (Number(p.horas) || 0), 0);
  h.formula('S', filaTotalPagos, `SUM(S${primera}:S${ultimaPago})`, horasPagos, E.totalHoras);

  // Cierre: total a pagar, abonado, diferencia y a cuántas horas equivale lo abonado
  f = Math.max(filaTotal12, filaTotalPagos, filaTotal) + 2;
  const filaCierre = f;
  const valorHoraRef = `$I$${primera}`;
  h.texto('K', f, 'TOTAL A PAGAR', E.totalTexto); h.formula('M', f, `M${filaTotalResumen}`, resumen.totales.importe, E.totalDinero);
  h.texto('K', f + 1, 'TOTAL ABONADO', E.totalTexto); h.formula('M', f + 1, `R${filaTotalPagos}`, resumen.totales.pagos, E.totalDinero);
  h.texto('K', f + 2, 'DIFERENCIA', E.totalTexto); h.formula('M', f + 2, `M${f}-M${f + 1}`, redondear2(resumen.totales.importe - resumen.totales.pagos), E.totalDinero);
  h.texto('K', f + 3, 'ABONADO EQUIVALE A HS.', E.totalTexto);
  const valorPrimera = guardias[0] ? Number(guardias[0].valor_hora) : VALOR_HORA_PLANILLA;
  h.formula('M', f + 3, guardias.length ? `IF(${valorHoraRef}=0,0,M${f + 1}/${valorHoraRef})` : `M${f + 1}/(100000/24)`,
    valorPrimera ? redondear2(resumen.totales.pagos / valorPrimera) : 0, E.totalHoras);
  if (titulo) h.texto('A', filaCierre, titulo, E.tituloGrande);

  const anchos = [[1, 6.5], [2, 6.5], [3, 9.8], [4, 20], [5, 6.5], [6, 6.5], [7, 9.8], [8, 8], [9, 13], [10, 34], [11, 26], [12, 22], [13, 22], [14, 2],
    [15, 22], [16, 22], [17, 11.5], [18, 14], [19, 8], [20, 15], [21, 12], [22, 16]];
  const nombreHoja = (titulo || 'Informe').replace(/[\\/?*[\]:]/g, '-').slice(0, 31);

  const archivos = {
    '[Content_Types].xml': bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`),
    '_rels/.rels': bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`),
    'docProps/core.xml': bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(titulo || 'Informe')}</dc:title><dc:creator>Badante Admin</dc:creator>
</cp:coreProperties>`),
    'xl/workbook.xml': bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView/></bookViews>
<sheets><sheet name="${esc(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`),
    'xl/_rels/workbook.xml.rels': bytes(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    'xl/styles.xml': bytes(ESTILOS),
    'xl/worksheets/sheet1.xml': bytes(h.xml(anchos))
  };
  return zipSync(archivos, { level: 6 });
}

export const MIME_EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
