// explicación del archivo: cuentas y formatos que usa toda la app (horas, importes, quincenas, estados, filtros)
// No usa nada de React ni de Expo: por eso se puede probar con "npm test" en la compu.

export const VALOR_HORA_INICIAL = 100000 / 24;   // como en la planilla: una guardia de 12 horas = $50.000
export const DIA_CORTE_INICIAL = 16;             // quincenas del 1 al 16 y del 17 a fin de mes (diseño de Informes)

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTOS = MESES.map((m) => m.slice(0, 3));
export const TIPOS_GUARDIA = ['12 horas', '24 horas', 'por horas', 'reemplazo'];
export const ESTADOS_GUARDIA = ['activa', 'finalizada', 'inconclusa', 'disponible'];
export const GENEROS = ['Femenino', 'Masculino', 'Otro'];
export const EXPERIENCIAS = ['Menos de 1 año', '+ 1 año', '+ 3 años', '+ 5 años', '+ 10 años'];
export const ROLES_FAMILIARES = ['Hija', 'Hijo', 'Esposa', 'Esposo', 'Hermana', 'Hermano', 'Nieta', 'Nieto', 'Sobrina', 'Sobrino', 'Otro'];
export const MEDIOS_PAGO = ['Transf bancaria', 'Efectivo', 'Mercado Pago', 'Otro'];

const dos = (n) => String(n).padStart(2, '0');

// 'AAAA-MM-DD HH:MM' <-> Date (hora del celular, que está en Argentina)
export const aFecha = (texto) => {
  if (!texto) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(texto));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0));
};
export const aTexto = (fecha) => `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())} ${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
export const aDia = (fecha) => `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
export const hoy = (ahora = new Date()) => aDia(ahora);
export const ultimoDiaDelMes = (anio, mes) => new Date(anio, mes, 0).getDate();   // mes 1..12

// Horas entre ingreso y salida, con dos decimales (igual que el trigger de MySQL).
export const horasEntre = (ingreso, salida) => {
  const a = aFecha(ingreso);
  const b = aFecha(salida);
  if (!a || !b || b < a) return 0;
  return Math.round(((b - a) / 3_600_000) * 100) / 100;
};

export const horasDeGuardia = (g) => (g?.salida ? horasEntre(g.ingreso, g.salida) : 0);
export const importeDeGuardia = (g) => redondear(horasDeGuardia(g) * Number(g?.valor_hora || 0));
export const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Estado "real" de una guardia según la hora actual. "Inconclusa" la marca la directora a mano.
export const estadoGuardia = (g, ahora = new Date()) => {
  if (!g) return 'disponible';
  if (g.estado === 'inconclusa') return 'inconclusa';
  if (g.estado === 'finalizada') return 'finalizada';
  const ingreso = aFecha(g.ingreso);
  const salida = aFecha(g.salida);
  if (ingreso && ingreso > ahora) return 'disponible';
  if (!salida || salida > ahora) return 'activa';
  return 'finalizada';
};

// Una guardia se puede pagar cuando ya terminó (o quedó inconclusa) y tiene salida cargada.
export const guardiaParaPagar = (g, ahora = new Date()) =>
  !g.eliminado && !g.id_pago && Boolean(g.salida) && ['finalizada', 'inconclusa'].includes(estadoGuardia(g, ahora));

// La guardia que "representa" a una persona en la lista: la que está en curso; si no hay, la próxima;
// si no, la última. Si no tiene ninguna, está Disponible.
export const guardiaActual = (guardias, ahora = new Date()) => {
  if (!guardias?.length) return null;
  const ordenadas = [...guardias].sort((a, b) => (a.ingreso < b.ingreso ? 1 : -1));
  return ordenadas.find((g) => estadoGuardia(g, ahora) === 'activa')
    || [...ordenadas].reverse().find((g) => estadoGuardia(g, ahora) === 'disponible')
    || ordenadas[0];
};

export const estadoDePersona = (guardias, ahora = new Date()) => {
  const g = guardiaActual(guardias, ahora);
  if (!g) return 'disponible';
  const e = estadoGuardia(g, ahora);
  // Si su última guardia terminó hace más de un día, la persona vuelve a estar disponible.
  if (e === 'finalizada' && aFecha(g.salida) && ahora - aFecha(g.salida) > 24 * 3_600_000) return 'disponible';
  return e;
};

// ---------- formatos ----------
export const dinero = (n) => {
  const valor = redondear(n);
  const [entero, decimales] = Math.abs(valor).toFixed(2).split('.');
  return `${valor < 0 ? '-' : ''}$ ${entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales}`;
};
export const numeroCorto = (n) => {
  const v = redondear(n);
  return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
};
export const fechaCorta = (texto) => {
  const f = aFecha(texto);
  return f ? `${f.getDate()} ${MESES_CORTOS[f.getMonth()]}` : '';
};
export const fechaLarga = (texto) => {
  const f = aFecha(texto);
  return f ? `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}` : '';
};
// "dd/mm/aaaa" → "aaaa-mm-dd" (o null si no es una fecha válida)
export const deFechaTexto = (t) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t ?? '').trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
};
export const horaCorta = (texto) => {
  const f = aFecha(texto);
  if (!f) return '';
  return f.getMinutes() ? `${f.getHours()}:${dos(f.getMinutes())}hs` : `${f.getHours()}hs`;
};
// "20 a 21 nov, 20hs a 10hs" (como en el diseño)
export const rangoGuardia = (g) => {
  if (!g) return '';
  const a = aFecha(g.ingreso);
  const b = aFecha(g.salida);
  if (!a) return '';
  if (!b) return `${a.getDate()} ${MESES_CORTOS[a.getMonth()]}, desde ${horaCorta(g.ingreso)}`;
  const mismoMes = a.getMonth() === b.getMonth();
  const dias = a.getDate() === b.getDate() && mismoMes
    ? `${a.getDate()} ${MESES_CORTOS[a.getMonth()]}`
    : mismoMes ? `${a.getDate()} a ${b.getDate()} ${MESES_CORTOS[b.getMonth()]}` : `${fechaCorta(g.ingreso)} a ${fechaCorta(g.salida)}`;
  return `${dias}, ${horaCorta(g.ingreso)} a ${horaCorta(g.salida)}`;
};

// Interpreta textos como "100000/24", "4166,67" o "$ 4.166,67" y devuelve un número.
export const leerNumero = (texto) => {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  const limpio = String(texto).replace(/[$\s]/g, '');
  if (!limpio) return null;
  const division = /^([\d.,]+)\/([\d.,]+)$/.exec(limpio);
  if (division) {
    const a = leerNumero(division[1]);
    const b = leerNumero(division[2]);
    return a !== null && b ? a / b : null;
  }
  // "4.166,67" -> 4166.67 ; "4166.67" -> 4166.67 ; "1.60" -> 1.6
  let normal = limpio;
  if (normal.includes(',')) normal = normal.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(normal)) normal = normal.replace(/\./g, '');
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
};

// ---------- quincenas e informes ----------
export const periodoQuincena = (anio, mes, quincena, diaCorte = DIA_CORTE_INICIAL) => {
  const fin = ultimoDiaDelMes(anio, mes);
  const desdeDia = quincena === 1 ? 1 : diaCorte + 1;
  const hastaDia = quincena === 1 ? diaCorte : fin;
  return {
    id: `${anio}-${dos(mes)}-${quincena}`,
    anio, mes, quincena,
    desde: `${anio}-${dos(mes)}-${dos(desdeDia)}`,
    hasta: `${anio}-${dos(mes)}-${dos(hastaDia)}`,
    titulo: `${MESES[mes - 1].toUpperCase()} ${desdeDia} A ${hastaDia}, ${anio}`
  };
};
export const periodoMes = (anio, mes) => ({
  id: `${anio}-${dos(mes)}`, anio, mes, quincena: 0,
  desde: `${anio}-${dos(mes)}-01`, hasta: `${anio}-${dos(mes)}-${dos(ultimoDiaDelMes(anio, mes))}`,
  titulo: `${MESES[mes - 1].toUpperCase()} ${anio}`
});
export const quincenaDeFecha = (texto, diaCorte = DIA_CORTE_INICIAL) => {
  const f = aFecha(texto);
  return periodoQuincena(f.getFullYear(), f.getMonth() + 1, f.getDate() <= diaCorte ? 1 : 2, diaCorte);
};
export const enPeriodo = (fechaTexto, periodo) => {
  const dia = String(fechaTexto || '').slice(0, 10);
  return dia >= periodo.desde && dia <= periodo.hasta;
};

// Lista de informes: todas las quincenas que tienen guardias o pagos, más la actual. Las más nuevas primero.
export const listarInformes = (guardias, pagos, { diaCorte = DIA_CORTE_INICIAL, ahora = new Date() } = {}) => {
  const ids = new Map();
  const agregar = (p) => ids.set(p.id, p);
  agregar(quincenaDeFecha(aTexto(ahora), diaCorte));
  for (const g of guardias) if (!g.eliminado) agregar(quincenaDeFecha(g.ingreso, diaCorte));
  for (const p of pagos) if (!p.eliminado && p.fecha) agregar(quincenaDeFecha(p.fecha, diaCorte));
  return [...ids.values()].sort((a, b) => (a.id < b.id ? 1 : -1));
};

// Resumen de un período por cuidador/a: guardias, horas, importe, pagado y saldo (lo mismo que el procedimiento informe_periodo).
export const resumenPeriodo = ({ guardias, pagos, cuidadores }, periodo) => {
  const nombres = new Map(cuidadores.map((c) => [c.id, c.nombre_completo]));
  const delPeriodo = guardias.filter((g) => !g.eliminado && enPeriodo(g.ingreso, periodo)).sort((a, b) => (a.ingreso < b.ingreso ? -1 : 1));
  const porCuidador = new Map();
  for (const g of delPeriodo) {
    const fila = porCuidador.get(g.id_cuidador) || { id_cuidador: g.id_cuidador, cuidador: nombres.get(g.id_cuidador) || '(sin nombre)', guardias: 0, horas: 0, bruto: 0, brutoPagado: 0, valores: new Set() };
    const horas = horasDeGuardia(g);
    fila.guardias += 1;
    fila.horas += horas;
    fila.bruto += horas * Number(g.valor_hora || 0);
    if (g.id_pago) fila.brutoPagado += horas * Number(g.valor_hora || 0);
    fila.valores.add(redondear(g.valor_hora));
    porCuidador.set(g.id_cuidador, fila);
  }
  const filas = [...porCuidador.values()]
    .map((f) => ({
      id_cuidador: f.id_cuidador, cuidador: f.cuidador, guardias: f.guardias, horas: redondear(f.horas),
      valor_hora: f.valores.size === 1 ? [...f.valores][0] : null,
      importe: redondear(f.bruto), pagado: redondear(f.brutoPagado), saldo: redondear(f.bruto - f.brutoPagado)
    }))
    .sort((a, b) => a.cuidador.localeCompare(b.cuidador));
  const pagosPeriodo = pagos.filter((p) => !p.eliminado && enPeriodo(p.fecha, periodo)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  // Los totales se suman sin redondear y se redondean al final (como en la planilla), así no se acumulan centavos.
  const crudas = [...porCuidador.values()];
  const suma = (campo) => crudas.reduce((s, f) => s + f[campo], 0);
  return {
    periodo, guardias: delPeriodo, filas, pagos: pagosPeriodo,
    totales: {
      guardias: delPeriodo.length, horas: redondear(suma('horas')), importe: redondear(suma('bruto')), pagado: redondear(suma('brutoPagado')),
      saldo: redondear(suma('bruto') - suma('brutoPagado')),
      pagos: redondear(pagosPeriodo.reduce((s, p) => s + Number(p.monto || 0), 0))
    }
  };
};

// Lo que hay que pagarle a cada cuidador/a ahora (guardias terminadas sin pago). Avisos y pantalla Pagos.
export const pagosPendientes = ({ guardias, cuidadores }, ahora = new Date()) => {
  const porCuidador = new Map();
  for (const g of guardias) {
    if (!guardiaParaPagar(g, ahora)) continue;
    const c = cuidadores.find((x) => x.id === g.id_cuidador);
    if (!c || c.eliminado) continue;
    const fila = porCuidador.get(c.id) || { cuidador: c, guardias: [], horas: 0, bruto: 0 };
    fila.guardias.push(g);
    fila.horas += horasDeGuardia(g);
    fila.bruto += horasDeGuardia(g) * Number(g.valor_hora || 0);
    porCuidador.set(c.id, fila);
  }
  const filas = [...porCuidador.values()]
    .map((f) => ({ ...f, horas: redondear(f.horas), importe: redondear(f.bruto), guardias: f.guardias.sort((a, b) => (a.ingreso < b.ingreso ? -1 : 1)) }))
    .sort((a, b) => b.importe - a.importe);
  return { filas, total: redondear(filas.reduce((s, f) => s + f.importe, 0)), cantidad: filas.length };
};

// Próximos cierres de quincena (para programar los avisos de pago): día de corte y último día del mes, a las 9.
export const proximosCierres = (ahora = new Date(), diaCorte = DIA_CORTE_INICIAL, cantidad = 2) => {
  const cierres = [];
  let anio = ahora.getFullYear();
  let mes = ahora.getMonth() + 1;
  while (cierres.length < cantidad) {
    for (const dia of [diaCorte, ultimoDiaDelMes(anio, mes)]) {
      const f = new Date(anio, mes - 1, dia, 9, 0);
      if (f > ahora && cierres.length < cantidad) cierres.push(f);
    }
    mes += 1;
    if (mes > 12) { mes = 1; anio += 1; }
  }
  return cierres;
};

// ---------- búsqueda y filtros (pantallas Cuidadores y Pacientes) ----------
export const normalizar = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// "+30" o "30" -> desde 30 ; "30-40" -> de 30 a 40 ; igual para la altura ("+1,60")
export const leerRango = (texto) => {
  const t = String(texto ?? '').replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const rango = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(t);
  if (rango) return { min: Number(rango[1]), max: Number(rango[2]) };
  const n = Number(t.replace(/^\+/, ''));
  return Number.isFinite(n) ? { min: n, max: Infinity } : null;
};

export const filtrarPersonas = (personas, { texto, localidad, edad, altura, genero, estado } = {}, estadoDe = () => 'disponible') => {
  const buscado = normalizar(texto);
  const rEdad = leerRango(edad);
  const rAltura = leerRango(altura);
  return personas.filter((p) => {
    if (p.eliminado) return false;
    if (buscado && !normalizar(p.nombre_completo).includes(buscado)) return false;
    if (localidad && normalizar(p.localidad) !== normalizar(localidad)) return false;
    if (genero && normalizar(p.genero) !== normalizar(genero)) return false;
    if (rEdad && !(Number(p.edad) >= rEdad.min && Number(p.edad) <= rEdad.max)) return false;
    if (rAltura && !(Number(p.altura) >= rAltura.min && Number(p.altura) <= rAltura.max)) return false;
    if (estado && estadoDe(p) !== estado) return false;
    return true;
  });
};

export const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('');
export const capitalizar = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
