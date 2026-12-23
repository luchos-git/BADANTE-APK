// explicación del archivo: cuentas de la sección Finanzas (la plata de la agencia mes a mes).
// Sigue el mismo sistema que una planilla de presupuesto, pero sin tener que copiar nada a mano:
//   1) Lo que se cobró: sale solo de las guardias del mes (lo que pagan las familias) + otros ingresos que se carguen.
//   2) Gastos fijos: se cargan una sola vez y aparecen solos todos los meses (si cambia el monto, se cambia "desde este mes").
//   3) Cada gasto va a una categoría con un toque.
//   4) Cada categoría puede tener un tope por mes: si se pasa, se pone en rojo.
//   5) Compras en cuotas: se cargan una vez y cada mes toma la cuota que le toca.
//   6) Resumen: cobré, gasté, queda, y "de cada $100 que entraron, se fueron $X".
// Los pagos a cuidadoras también cuentan como gasto (categoría automática "Pagos a cuidadoras").
// Todo son funciones puras (sin base ni pantallas) para poder probarlas con npm test.
import { MESES, capitalizar, importeFamilia, redondear } from './calculos.js';

const dos = (n) => String(n).padStart(2, '0');

// ---------- meses ('AAAA-MM') ----------
export const claveMes = (anio, mes) => `${anio}-${dos(mes)}`;
export const mesDeFecha = (texto) => String(texto || '').slice(0, 7);
export const sumarMeses = (clave, n) => {
  const [a, m] = clave.split('-').map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return claveMes(d.getFullYear(), d.getMonth() + 1);
};
// Cantidad de meses de "desde" a "hasta" (0 si es el mismo mes; negativo si "hasta" es antes).
export const mesesEntre = (desde, hasta) => {
  const [a1, m1] = desde.split('-').map(Number);
  const [a2, m2] = hasta.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
};
export const nombreMes = (clave) => {
  const [a, m] = clave.split('-').map(Number);
  return `${capitalizar(MESES[m - 1])} ${a}`;
};
export const mesValido = (clave) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(clave || ''));

// ---------- categorías ----------
// Categoría que no se carga: la arma la app con los pagos hechos a cuidadoras.
export const CATEGORIA_CUIDADORAS = { id: 'cuidadoras', nombre: 'Pagos a cuidadoras', icono: '🤝', automatica: true };
export const SIN_CATEGORIA = { id: 'sin-categoria', nombre: 'Sin categoría', icono: '❔', automatica: true };

// Sugeridas para una agencia (se cargan con un botón; después se pueden cambiar, borrar o agregar otras).
export const CATEGORIAS_SUGERIDAS = [
  { nombre: 'Oficina y alquiler', icono: '🏢' },
  { nombre: 'Servicios (luz, gas, agua)', icono: '💡' },
  { nombre: 'Celulares e internet', icono: '📱' },
  { nombre: 'Impuestos y monotributo', icono: '🧾' },
  { nombre: 'Contador/a y trámites', icono: '📋' },
  { nombre: 'Seguros', icono: '🛡️' },
  { nombre: 'Transporte y viáticos', icono: '🚌' },
  { nombre: 'Publicidad', icono: '📣' },
  { nombre: 'Insumos (guantes, etc.)', icono: '🧤' },
  { nombre: 'Banco y comisiones', icono: '🏦' },
  { nombre: 'Otros', icono: '📦' }
];
export const ICONOS = ['🏢', '💡', '📱', '🧾', '📋', '🛡️', '🚌', '📣', '🧤', '🏦', '📦', '🛒', '☕', '🍽️', '💊', '🎓', '🧹', '🔧', '🎁', '💳'];

// ---------- gastos fijos ----------
// Un fijo vale desde "desde_mes" hasta "hasta_mes" inclusive (vacío = sigue para siempre).
export const fijoValeEn = (fijo, mes) => !fijo.eliminado && mesValido(fijo.desde_mes) && fijo.desde_mes <= mes && (!fijo.hasta_mes || fijo.hasta_mes >= mes);
export const fijosDelMes = (fijos = [], mes) => fijos.filter((f) => fijoValeEn(f, mes));

// "Si algo cambió, escribí encima": devuelve las filas a guardar para que el monto nuevo valga desde "mes"
// y los meses anteriores sigan mostrando el monto viejo.
export const cambiarFijoDesde = (fijo, mes, cambios) => {
  if (fijo.desde_mes >= mes) return [{ ...fijo, ...cambios }];
  const { id, actualizado_en, version, eliminado, ...resto } = fijo;
  return [
    { ...fijo, hasta_mes: sumarMeses(mes, -1) },
    { ...resto, ...cambios, desde_mes: mes, hasta_mes: fijo.hasta_mes || null }
  ];
};
// Dejar de pagarlo desde "mes" (los meses anteriores no cambian). Si empezaba ese mismo mes, se borra.
export const terminarFijo = (fijo, mes) => (fijo.desde_mes >= mes ? { id: fijo.id, eliminado: 1 } : { id: fijo.id, hasta_mes: sumarMeses(mes, -1) });

// ---------- cuotas ----------
// Número de cuota que toca en "mes" (1..cantidad) o null si ese mes no paga cuota.
export const cuotaDelMes = (compra, mes) => {
  if (compra.eliminado || !mesValido(compra.primer_mes)) return null;
  const n = mesesEntre(compra.primer_mes, mes) + 1;
  return n >= 1 && n <= Number(compra.cantidad_cuotas || 0) ? n : null;
};
export const cuotasDelMes = (compras = [], mes) => compras
  .map((c) => ({ compra: c, numero: cuotaDelMes(c, mes) }))
  .filter((x) => x.numero !== null);
export const ultimoMesDeCuotas = (compra) => sumarMeses(compra.primer_mes, Number(compra.cantidad_cuotas || 1) - 1);

// Lo que falta pagar en cuotas contando desde "mes" (incluido).
export const comprometidoEnCuotas = (compras = [], mes) => redondear(compras.reduce((suma, c) => {
  if (c.eliminado || !mesValido(c.primer_mes)) return suma;
  const total = Number(c.cantidad_cuotas || 0);
  const primera = Math.max(1, mesesEntre(c.primer_mes, mes) + 1);
  const quedan = Math.max(0, total - primera + 1);
  return suma + quedan * Number(c.valor_cuota || 0);
}, 0));

// Lo que toca pagar de cuotas en cada uno de los próximos "cantidad" meses (para las barras).
export const proximasCuotas = (compras = [], desde, cantidad = 12) => Array.from({ length: cantidad }, (_, i) => {
  const mes = sumarMeses(desde, i);
  return { mes, total: redondear(cuotasDelMes(compras, mes).reduce((s, x) => s + Number(x.compra.valor_cuota || 0), 0)) };
});

// ---------- resumen del mes ----------
export function resumenMes({ guardias = [], pagos = [], categorias = [], gastos = [], fijos = [], cuotas = [], ingresos = [] }, mes) {
  // 1) Lo que se cobró
  const guardiasMes = guardias.filter((g) => !g.eliminado && mesDeFecha(g.ingreso) === mes && g.salida);
  const sinTarifa = guardiasMes.filter((g) => importeFamilia(g) === null).length;
  const deGuardias = redondear(guardiasMes.reduce((s, g) => s + (importeFamilia(g) || 0), 0));
  const otrosIngresos = ingresos.filter((i) => !i.eliminado && mesDeFecha(i.fecha) === mes);
  const deOtros = redondear(otrosIngresos.reduce((s, i) => s + Number(i.monto || 0), 0));
  const cobrado = redondear(deGuardias + deOtros);

  // 2) Lo que se gastó, por categoría
  const vivas = categorias.filter((c) => !c.eliminado);
  const filas = new Map(vivas.map((c) => [c.id, { ...c, gastado: 0, tope: c.tope_mensual === null || c.tope_mensual === undefined || c.tope_mensual === '' ? null : Number(c.tope_mensual) }]));
  filas.set(CATEGORIA_CUIDADORAS.id, { ...CATEGORIA_CUIDADORAS, gastado: 0, tope: null });
  const sumar = (idCategoria, monto) => {
    const id = filas.has(idCategoria) ? idCategoria : SIN_CATEGORIA.id;
    if (!filas.has(id)) filas.set(id, { ...SIN_CATEGORIA, gastado: 0, tope: null });
    filas.get(id).gastado += Number(monto || 0);
  };
  const gastosMes = gastos.filter((g) => !g.eliminado && mesDeFecha(g.fecha) === mes);
  const fijosMes = fijosDelMes(fijos, mes);
  const cuotasMes = cuotasDelMes(cuotas, mes);
  const pagosMes = pagos.filter((p) => !p.eliminado && mesDeFecha(p.fecha) === mes);
  for (const g of gastosMes) sumar(g.id_categoria, g.monto);
  for (const f of fijosMes) sumar(f.id_categoria, f.monto);
  for (const { compra } of cuotasMes) sumar(compra.id_categoria, compra.valor_cuota);
  for (const p of pagosMes) sumar(CATEGORIA_CUIDADORAS.id, p.monto);

  const porCategoria = [...filas.values()]
    .map((c) => ({ ...c, gastado: redondear(c.gastado), pasado: c.tope !== null && redondear(c.gastado) > c.tope }))
    .filter((c) => !c.automatica || c.gastado > 0)
    .sort((a, b) => (a.automatica - b.automatica) || (Number(a.orden || 0) - Number(b.orden || 0)) || a.nombre.localeCompare(b.nombre));
  const gastado = redondear(porCategoria.reduce((s, c) => s + c.gastado, 0));

  return {
    mes,
    cobrado, deGuardias, deOtros, guardiasContadas: guardiasMes.length, guardiasSinTarifa: sinTarifa, otrosIngresos,
    gastado,
    queda: redondear(cobrado - gastado),
    // "De cada $100 que entraron, se fueron $X" (null si no entró nada)
    deCadaCien: cobrado > 0 ? Math.round((gastado / cobrado) * 100) : null,
    porCategoria,
    pasadas: porCategoria.filter((c) => c.pasado),
    gastosMes, fijosMes, cuotasMes, pagosMes,
    totalFijos: redondear(fijosMes.reduce((s, f) => s + Number(f.monto || 0), 0)),
    totalCuotas: redondear(cuotasMes.reduce((s, x) => s + Number(x.compra.valor_cuota || 0), 0)),
    totalCuidadoras: redondear(pagosMes.reduce((s, p) => s + Number(p.monto || 0), 0))
  };
}
