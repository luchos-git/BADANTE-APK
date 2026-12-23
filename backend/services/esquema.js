// explicación del archivo: describe las tablas que se sincronizan con la app y cómo se valida cada columna
// Es la única lista de columnas del servidor: la usan la sincronización y las rutas de consulta.
import { texto, numero, fecha, fechaHora, enlace, uuidValido, ErrorHttp } from '../config/utiles.js';

const uuid = (opcional) => (v, nombre) => {
  if (v === undefined || v === null || v === '') {
    if (opcional) return null;
    throw new ErrorHttp(400, `${nombre} es obligatorio`);
  }
  if (!uuidValido.test(String(v))) throw new ErrorHttp(400, `${nombre} no es un identificador válido`);
  return String(v).toLowerCase();
};
const txt = (max, opcional = true) => (v, n) => texto(v, n, { max, opcional });
const num = (opciones) => (v, n) => numero(v, n, { opcional: true, ...opciones });
const bool = () => (v) => (v === true || v === 1 || v === '1' ? 1 : 0);
// Uno de una lista de valores fijos (si viene vacío, el valor por defecto).
const uno = (permitidos, porDefecto) => (v, n) => {
  if (v === undefined || v === null || v === '') return porDefecto;
  if (!permitidos.includes(v)) throw new ErrorHttp(400, `${n} no es válido`);
  return v;
};
// Mes en formato 'AAAA-MM' (gastos fijos y cuotas).
const mes = (opcional) => (v, n) => {
  if (v === undefined || v === null || v === '') {
    if (opcional) return null;
    throw new ErrorHttp(400, `${n} es obligatorio`);
  }
  const t = String(v);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) throw new ErrorHttp(400, `${n} tiene que ser un mes (AAAA-MM)`);
  return t;
};
const estadoGuardia = () => (v) => {
  const e = String(v || 'disponible').toLowerCase();
  if (!['disponible', 'activa', 'finalizada', 'inconclusa'].includes(e)) throw new ErrorHttp(400, 'El estado de la guardia no es válido');
  return e;
};

// ORDEN importa: primero los "padres" (cuidadores) y después quienes los nombran (pacientes, guardias...).
export const TABLAS = {
  configuracion: {
    id: (v, n) => texto(v, n, { max: 40 }),
    columnas: { valor: txt(255) }
  },
  cuidadores: {
    id: uuid(false),
    columnas: {
      nombre_completo: txt(120, false),
      edad: num({ min: 16, max: 99, entero: true }),
      altura: num({ min: 0.5, max: 2.5 }),
      telefono: txt(30),
      alias_pago: txt(80),
      titular_cuenta: txt(120),
      cuenta_banco: txt(80),
      experiencia: txt(30),
      localidad: txt(80),
      genero: txt(20),
      cv_url: (v, n) => enlace(v, n),
      descripcion: txt(5000),
      valor_hora: num({ min: 0, max: 10_000_000 }),
      activo: (v) => (v === 0 || v === '0' || v === false ? 0 : 1),
      forma_pago: uno(['semanal', 'al_terminar'], 'semanal')
    }
  },
  pacientes: {
    id: uuid(false),
    columnas: {
      nombre_completo: txt(120, false),
      edad: num({ min: 0, max: 120, entero: true }),
      altura: num({ min: 0.5, max: 2.5 }),
      localidad: txt(80),
      direccion: txt(160),
      genero: txt(20),
      condicion_tratamiento: txt(5000),
      descripcion: txt(5000),
      id_cuidador: uuid(true),
      obra_social: txt(120),
      nro_afiliado: txt(60),
      emergencia_servicio: txt(120),
      emergencia_telefono: txt(30),
      jurisdiccion: uno(['CABA', 'Provincia'], null)
    }
  },
  familiares: {
    id: uuid(false),
    columnas: {
      id_paciente: uuid(false),
      nombre_completo: txt(120, false),
      rol_familiar: txt(40),
      localidad: txt(80),
      telefono: txt(30),
      telefono_alt: txt(30),
      principal: bool()
    }
  },
  tarifas: {
    id: uuid(false),
    columnas: {
      id_paciente: uuid(false),
      id_cuidador: uuid(true),
      tipo_guardia: txt(30),
      valor_hora_familia: (v, n) => numero(v, n, { min: 0, max: 10_000_000 }),
      porcentaje_cuidadora: (v, n) => numero(v, n, { min: 0, max: 100 }),
      vigente_desde: (v, n) => fecha(v, n),
      notas: txt(500)
    }
  },
  feriados: {
    id: uuid(false),
    columnas: {
      fecha: (v, n) => fecha(v, n),
      nombre: txt(120, false),
      alcance: uno(['nacional', 'CABA', 'Provincia'], 'nacional'),
      tipo: uno(['feriado', 'puente'], 'feriado')
    }
  },
  pagos: {
    id: uuid(false),
    columnas: {
      id_cuidador: uuid(true),
      titular_cuenta: txt(120, false),
      cuenta_banco: txt(80),
      fecha: (v, n) => fecha(v, n),
      monto: (v, n) => numero(v, n, { min: 0, max: 1_000_000_000 }),
      horas: num({ min: 0, max: 10_000 }),
      medio: txt(40),
      concepto: txt(60),
      cuenta: txt(80),
      notas: txt(500),
      pagado_por: txt(80),
      periodo_desde: (v, n) => fecha(v, n, { opcional: true }),
      periodo_hasta: (v, n) => fecha(v, n, { opcional: true })
    }
  },
  guardias: {
    id: uuid(false),
    columnas: {
      id_cuidador: uuid(false),
      id_paciente: uuid(true),
      ingreso: (v, n) => fechaHora(v, n),
      salida: (v, n) => fechaHora(v, n, { opcional: true }),
      tipo_guardia: (v, n) => texto(v || '12 horas', n, { max: 30 }),
      estado: estadoGuardia(),
      localidad: txt(80),
      valor_hora: (v, n) => numero(v, n, { min: 0, max: 10_000_000 }),
      notas: txt(500),
      id_pago: uuid(true),
      valor_hora_familia: num({ min: 0, max: 10_000_000 }),
      porcentaje_cuidadora: num({ min: 0, max: 100 }),
      horas_dobles: (v, n) => (v === undefined || v === null || v === '' ? 0 : numero(v, n, { min: 0, max: 1000 })),
      pago_al_terminar: bool()
    },
    // La calcula el trigger: se manda a la app pero no se acepta desde la app.
    soloLectura: ['horas']
  },
  notas_informe: {
    id: (v, n) => {
      const limpio = texto(v, n, { max: 10 });
      if (!/^\d{4}-\d{2}-[12]$/.test(limpio)) throw new ErrorHttp(400, 'El informe tiene que ser AAAA-MM-Q');
      return limpio;
    },
    columnas: {
      anio: num({ min: 2000, max: 2100, entero: true }),
      mes: num({ min: 1, max: 12, entero: true }),
      quincena: num({ min: 1, max: 2, entero: true }),
      notas: txt(5000)
    }
  },
  // CV, foto, antecedentes penales y recomendaciones de cada cuidador/a. Los datos viajan en la sincronización normal; los bytes (`contenido`)
  // suben dentro de la misma fila pero NO se devuelven en /sync: cada celular los baja aparte con GET /api/archivos/:id.
  archivos: {
    id: uuid(false),
    columnas: {
      id_cuidador: uuid(false),
      tipo: (v) => {
        const t = String(v || '').toLowerCase();
        if (!TIPOS_ARCHIVO.includes(t)) throw new ErrorHttp(400, 'Tipo de archivo desconocido');
        return t;
      },
      nombre: txt(160, false),
      mime: txt(100, false),
      tamanio: (v, n) => numero(v ?? 0, n, { min: 0, max: MAX_ARCHIVO, entero: true }),
      descripcion: txt(500),
      fecha: (v, n) => fecha(v, n, { opcional: true })
    },
    soloSubida: ['contenido']
  },
  // Comprobantes de un pago: siempre PDF. Una vez guardados, lo único que se acepta es anularlos (ver sincronizacion.js).
  comprobantes: {
    id: uuid(false),
    columnas: {
      id_pago: uuid(false),
      nombre: txt(160, false),
      tamanio: (v, n) => numero(v, n, { min: 1, max: MAX_COMPROBANTE, entero: true }),
      subido_en: (v, n) => Math.min(numero(v, n, { min: 1, entero: true }), Date.now()),
      a_quien: txt(120, false),
      anulado_en: num({ min: 1, entero: true }),
    },
    soloSubida: ['contenido']
  },
  // ---------- Finanzas de la agencia (como una planilla de presupuesto) ----------
  categorias_gasto: {
    id: uuid(false),
    columnas: {
      nombre: txt(80, false),
      icono: txt(16),
      tope_mensual: num({ min: 0, max: 1_000_000_000 }),
      orden: num({ min: 0, max: 10_000, entero: true })
    }
  },
  gastos: {
    id: uuid(false),
    columnas: {
      fecha: (v, n) => fecha(v, n),
      concepto: txt(160, false),
      id_categoria: uuid(true),
      monto: (v, n) => numero(v, n, { min: 0, max: 1_000_000_000 }),
      medio: txt(40),
      notas: txt(500)
    }
  },
  gastos_fijos: {
    id: uuid(false),
    columnas: {
      concepto: txt(160, false),
      id_categoria: uuid(true),
      monto: (v, n) => numero(v, n, { min: 0, max: 1_000_000_000 }),
      desde_mes: mes(false),
      hasta_mes: mes(true),
      notas: txt(500)
    }
  },
  cuotas: {
    id: uuid(false),
    columnas: {
      concepto: txt(160, false),
      id_categoria: uuid(true),
      valor_cuota: (v, n) => numero(v, n, { min: 0, max: 1_000_000_000 }),
      cantidad_cuotas: (v, n) => numero(v, n, { min: 1, max: 120, entero: true }),
      primer_mes: mes(false),
      notas: txt(500)
    }
  },
  ingresos: {
    id: uuid(false),
    columnas: {
      fecha: (v, n) => fecha(v, n),
      concepto: txt(160, false),
      monto: (v, n) => numero(v, n, { min: 0, max: 1_000_000_000 }),
      notas: txt(500)
    }
  }
};

export const TIPOS_ARCHIVO = ['cv', 'foto', 'antecedentes', 'recomendacion'];

// Tamaño máximo de un CV (en bytes). Clever Cloud gratis tiene poco espacio: conviene no subirlo.
export const MAX_ARCHIVO = (Number(process.env.MAX_ARCHIVO_MB) || 8) * 1024 * 1024;

export const MAX_COMPROBANTE = 3 * 1024 * 1024;

// Pasa el contenido (base64) a bytes y controla que llegó entero.
export const leerContenido = (fila, limpia) => {
  if (typeof fila.contenido !== 'string' || !fila.contenido) return null;
  const bytes = Buffer.from(fila.contenido.replace(/^data:[^,]*,/, ''), 'base64');
  if (bytes.length > MAX_ARCHIVO) throw new ErrorHttp(413, `El archivo supera los ${Math.round(MAX_ARCHIVO / 1048576)} MB`);
  if (bytes.length !== limpia.tamanio) throw new ErrorHttp(400, 'El archivo llegó incompleto');
  return bytes;
};

export const ORDEN_TABLAS = Object.keys(TABLAS);

// Nombres que se muestran en los mensajes de error (la directora no tiene por qué saber cómo se llama la columna).
const NOMBRES = {
  nombre_completo: 'El nombre completo', edad: 'La edad', altura: 'La altura', telefono: 'El teléfono',
  ingreso: 'El ingreso', salida: 'La salida', valor_hora: 'El valor de la hora', monto: 'El monto',
  fecha: 'La fecha', titular_cuenta: 'El titular de la cuenta', id_cuidador: 'El cuidador', id_paciente: 'El paciente',
  cv_url: 'El enlace del CV', valor_hora_familia: 'Lo que paga la familia por hora', porcentaje_cuidadora: 'El porcentaje de la cuidadora',
  vigente_desde: 'La fecha desde la que vale la tarifa', jurisdiccion: 'La jurisdicción', forma_pago: 'La forma de pago', alcance: 'El alcance del feriado', tamanio: 'El tamaño del archivo', nombre: 'El nombre', mime: 'El tipo de archivo',
  concepto: 'El concepto', id_categoria: 'La categoría', tope_mensual: 'El tope por mes', desde_mes: 'El mes desde el que vale', hasta_mes: 'El último mes',
  valor_cuota: 'El valor de la cuota', cantidad_cuotas: 'La cantidad de cuotas', primer_mes: 'El mes de la primera cuota'
};

// Recibe una fila tal como la manda la app y devuelve solo las columnas conocidas, ya validadas.
export const normalizarFila = (tabla, fila) => {
  const def = TABLAS[tabla];
  if (!def) throw new ErrorHttp(400, `La tabla ${tabla} no se sincroniza`);
  if (!fila || typeof fila !== 'object') throw new ErrorHttp(400, 'Fila vacía');
  const limpia = { id: def.id(fila.id, 'El identificador') };
  const eliminado = fila.eliminado === true || fila.eliminado === 1 || fila.eliminado === '1';
  limpia.eliminado = eliminado ? 1 : 0;
  limpia.actualizado_en = numero(fila.actualizado_en, 'actualizado_en', { min: 0, entero: true });
  for (const [col, validar] of Object.entries(def.columnas)) {
    // Una baja no necesita traer todos los datos válidos: se conserva lo que haya.
    try {
      limpia[col] = validar(fila[col], NOMBRES[col] || col);
    } catch (error) {
      if (!eliminado) throw error;
      limpia[col] = null;
    }
  }
  if (def.soloSubida && !eliminado) {
    const bytes = leerContenido(fila, limpia);
    if (bytes && tabla === 'comprobantes' && bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ErrorHttp(400, 'El comprobante tiene que ser un PDF');
    if (bytes) limpia.contenido = bytes;
  }
  return limpia;
};
