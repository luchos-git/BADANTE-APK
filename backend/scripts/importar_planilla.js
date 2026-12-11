// explicación del archivo: pasa la planilla de Excel que se usaba antes (INGRESO / CUIDADORA / SALIDA / HORAS y PAGOS)
// a la base de datos, para no cargar todo de nuevo a mano.
//
//   npm run importar-planilla -- "planilla.xlsx" --paciente "Nombre del paciente" [--hoja "Hoja1"] [--probar]
//
// - Cada fila con CUIDADORA se convierte en una guardia (ingreso = FECHA + HORA de INGRESO, salida = FECHA + HORA de SALIDA).
// - Si la cuidadora no existe, se crea con ese nombre (después se completan sus datos en la app).
// - La tabla PAGOS (TITULAR CUENTA, n° cuenta y banco, FECHA, $, horas, MEDIO, Concepto, CUENTA) se convierte en pagos.
// - Se puede repetir: cada guardia y cada pago tienen un identificador fijo, así que no se duplican.
// - Con --probar muestra lo que haría, sin guardar nada.
import 'dotenv/config';
import crypto from 'node:crypto';
import ExcelJS from 'exceljs';

process.env.SIN_COMPROBAR_BD = '1';
const { default: pool, transaccion } = await import('../config/conexion.js');
const { sincronizar } = await import('../services/sincronizacion.js');

const argumentos = process.argv.slice(2);
const opcion = (nombre) => { const i = argumentos.indexOf(nombre); return i >= 0 ? argumentos[i + 1] : undefined; };
const archivo = argumentos.find((a, i) => !a.startsWith('--') && !argumentos[i - 1]?.startsWith('--'));
const nombrePaciente = opcion('--paciente');
const soloHoja = opcion('--hoja');
const probar = argumentos.includes('--probar');
if (!archivo) {
  console.log('Uso: npm run importar-planilla -- "planilla.xlsx" --paciente "Nombre" [--hoja "Hoja1"] [--probar]');
  process.exit(1);
}

// Identificador fijo a partir de un texto (mismo texto = mismo id): evita duplicados al repetir la importación.
export const idFijo = (textoBase) => {
  const h = crypto.createHash('sha1').update(`badante:${textoBase}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

// En celdas combinadas, Excel guarda el dato solo en la primera; las demás devuelven lo mismo y no hay que contarlo dos veces.
const esCopiaCombinada = (celda) => Boolean(celda?.isMerged && celda.master && celda.master.address !== celda.address);
const valor = (celda) => {
  if (esCopiaCombinada(celda)) return null;
  const v = celda?.value;
  if (v && typeof v === 'object' && 'result' in v) return v.result;   // fórmulas: se usa el resultado
  if (v && typeof v === 'object' && 'richText' in v) return v.richText.map((t) => t.text).join('');
  return v;
};
const dosCifras = (n) => String(n).padStart(2, '0');
const aFecha = (v) => (v instanceof Date ? `${v.getUTCFullYear()}-${dosCifras(v.getUTCMonth() + 1)}-${dosCifras(v.getUTCDate())}` : null);
const aHora = (v) => {
  if (v instanceof Date) return `${dosCifras(v.getUTCHours())}:${dosCifras(v.getUTCMinutes())}`;
  if (typeof v === 'number') { const min = Math.round(v * 24 * 60); return `${dosCifras(Math.floor(min / 60) % 24)}:${dosCifras(min % 60)}`; }
  const m = /^(\d{1,2})[:.](\d{2})/.exec(String(v || ''));
  return m ? `${dosCifras(m[1])}:${m[2]}` : null;
};
const normal = (t) => String(t ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const tituloPropio = (t) => String(t).trim().toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

const libro = new ExcelJS.Workbook();
await libro.xlsx.readFile(archivo);

const [[conf]] = await pool.query("SELECT valor FROM configuracion WHERE id = 'valor_hora'");
const valorHora = Number(conf?.valor) || 100000 / 24;
const [existentes] = await pool.query('SELECT id, nombre_completo FROM cuidadores WHERE eliminado = 0');
const porNombre = new Map(existentes.map((c) => [normal(c.nombre_completo), c.id]));

const ahora = Date.now();
const cuidadores = new Map();
const guardias = new Map();
const pagos = new Map();
let paciente = null;
if (nombrePaciente) {
  const [[p]] = await pool.query('SELECT * FROM pacientes WHERE nombre_completo = ? AND eliminado = 0', [nombrePaciente.trim()]);
  paciente = p ? { ...p } : { id: idFijo(`paciente:${normal(nombrePaciente)}`), nombre_completo: nombrePaciente.trim(), actualizado_en: ahora };
}

const idCuidador = (nombre) => {
  const clave = normal(nombre);
  if (porNombre.has(clave)) return porNombre.get(clave);
  const id = idFijo(`cuidador:${clave}`);
  porNombre.set(clave, id);
  cuidadores.set(id, { id, nombre_completo: tituloPropio(nombre), actualizado_en: ahora });
  return id;
};

for (const hoja of libro.worksheets) {
  if (soloHoja && hoja.name !== soloHoja) continue;
  hoja.eachRow((fila, n) => {
    // Bloques de guardias: debajo de una fila con INGRESO y CUIDADORA.
    const a = normal(valor(fila.getCell(1)));
    const d = normal(valor(fila.getCell(4)));
    if (a === 'ingreso' && d === 'cuidadora') {
      hoja.__bloques = [...(hoja.__bloques || []), n + 2];
    }
    // Tabla PAGOS: fila de encabezados con TITULAR CUENTA.
    fila.eachCell((celda, col) => {
      if (normal(valor(celda)) === 'titular cuenta') {
        const columnas = {};
        fila.eachCell((c, k) => { columnas[normal(valor(c))] = k; });
        hoja.__pagos = [...(hoja.__pagos || []), { desde: n + 1, columnas, inicio: col }];
      }
    });
  });

  for (const inicio of hoja.__bloques || []) {
    for (let n = inicio; n <= hoja.rowCount; n++) {
      const fila = hoja.getRow(n);
      const primera = normal(valor(fila.getCell(1)));
      if (primera === 'total' || primera === 'ingreso') break;
      const nombre = valor(fila.getCell(4));
      const fIn = aFecha(valor(fila.getCell(1)));
      const hIn = aHora(valor(fila.getCell(3)));
      const fOut = aFecha(valor(fila.getCell(5)));
      const hOut = aHora(valor(fila.getCell(7)));
      if (!nombre || !fIn || !hIn) continue;
      const id_cuidador = idCuidador(nombre);
      const ingreso = `${fIn} ${hIn}`;
      const salida = fOut && hOut ? `${fOut} ${hOut}` : null;
      if (salida && salida < ingreso) { console.warn(`  (${hoja.name} fila ${n}) salida anterior al ingreso, se saltea`); continue; }
      const horas = salida ? (Date.parse(salida.replace(' ', 'T')) - Date.parse(ingreso.replace(' ', 'T'))) / 3_600_000 : 0;
      const id = idFijo(`guardia:${id_cuidador}:${ingreso}`);
      guardias.set(id, {
        id, id_cuidador, id_paciente: paciente?.id ?? null, ingreso, salida,
        tipo_guardia: horas >= 23 ? '24 horas' : horas >= 11 ? '12 horas' : 'por horas',
        estado: 'finalizada', localidad: paciente?.localidad ?? null, valor_hora: valorHora,
        notas: `Importada de ${hoja.name}, fila ${n}`, actualizado_en: ahora
      });
    }
  }

  for (const tabla of hoja.__pagos || []) {
    const c = tabla.columnas;
    const col = (...nombres) => nombres.map((x) => c[x]).find(Boolean);
    for (let n = tabla.desde; n <= hoja.rowCount; n++) {
      const fila = hoja.getRow(n);
      const titular = valor(fila.getCell(col('titular cuenta')));
      const monto = Number(valor(fila.getCell(col('$'))));
      const f = aFecha(valor(fila.getCell(col('fecha'))));
      if (!titular || !Number.isFinite(monto) || !f) break;
      const cuentaBanco = col('n° cuenta y banco') ? valor(fila.getCell(col('n° cuenta y banco'))) : null;
      const horas = Number(valor(fila.getCell(col('horas', 'equivalente a hs.')))) || null;
      const id = idFijo(`pago:${normal(titular)}:${f}:${monto}`);
      pagos.set(id, {
        id, id_cuidador: null, titular_cuenta: String(titular).trim(), cuenta_banco: cuentaBanco ? String(cuentaBanco) : null,
        fecha: f, monto, horas,
        medio: valor(fila.getCell(col('medio'))) || null,
        concepto: col('concepto') ? valor(fila.getCell(col('concepto'))) || null : null,
        cuenta: valor(fila.getCell(col('cuenta'))) || null,
        notas: `Importado de ${hoja.name}`, actualizado_en: ahora
      });
    }
  }
}

console.log(`Cuidadores nuevos: ${cuidadores.size} | Guardias: ${guardias.size} | Pagos: ${pagos.size}${paciente ? ` | Paciente: ${paciente.nombre_completo}` : ''}`);
for (const g of guardias.values()) console.log(`  ${g.ingreso} → ${g.salida ?? '¿?'}  ${[...cuidadores.values()].find((c) => c.id === g.id_cuidador)?.nombre_completo ?? g.id_cuidador}`);
if (probar) { console.log('(--probar: no se guardó nada)'); await pool.end(); process.exit(0); }

const cambios = {
  cuidadores: [...cuidadores.values()],
  pacientes: paciente && !paciente.version ? [paciente] : [],
  pagos: [...pagos.values()],
  guardias: [...guardias.values()]
};
const r = await transaccion((conexion) => sincronizar(conexion, { desde: Number.MAX_SAFE_INTEGER, cambios }));
console.log(`✔ Guardados ${r.aplicados.length} registros. Rechazados: ${r.rechazados.length}`);
for (const x of r.rechazados) console.log(`  ✖ ${x.tabla} ${x.id}: ${x.motivo}`);
await pool.end();
