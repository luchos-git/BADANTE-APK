// Pruebas de integración: levantan la API real y la prueban contra MySQL/MariaDB.
// Usan una base de PRUEBA (el nombre tiene que contener "test" o "prueba") porque crean y modifican datos.
//   1) Instalá la base:  DB_NAME=badante_test npm run db:datos-prueba
//   2) Corré:            DB_NAME=badante_test npm test
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import 'dotenv/config';

const nombreBD = process.env.MYSQL_ADDON_DB || process.env.DB_NAME || '';
if (!/test|prueba/i.test(nombreBD)) {
  console.error(`Por seguridad las pruebas solo corren en una base cuyo nombre contenga "test" o "prueba" (ahora: "${nombreBD}")`);
  process.exit(1);
}
process.env.SIN_COMPROBAR_BD = '1';
process.env.SIN_ESCUCHAR = '1';
const { default: app } = await import('../index.js');
const { default: pool } = await import('../config/conexion.js');

let servidor;
let base;
// Clave interna al azar solo para las pruebas (el repositorio no tiene ninguna clave escrita).
process.env.CLAVE_APP = `prueba-${crypto.randomBytes(16).toString('hex')}`;
let clave = process.env.CLAVE_APP;
const id = () => crypto.randomUUID();

const llamar = async (metodo, ruta, cuerpo, conClave = true) => {
  const r = await fetch(`${base}/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(conClave && clave ? { 'X-Clave-App': clave } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  return { estado: r.status, datos: await r.json().catch(() => null) };
};

before(async () => {
  servidor = app.listen(0);
  base = `http://localhost:${servidor.address().port}`;
});
after(async () => {
  servidor.close();
  await pool.end();
});

describe('Clave interna de la app (no hay cuentas)', () => {
  it('sin la clave no deja sincronizar', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 }, false);
    assert.equal(r.estado, 401);
  });
  it('con una clave equivocada tampoco', async () => {
    const buena = clave; clave = 'otra-clave-cualquiera-123';
    const r = await llamar('POST', '/sync', { desde: 0 });
    clave = buena;
    assert.equal(r.estado, 401);
  });
  it('con la clave correcta sincroniza', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
  });
  it('la ruta de salud responde sin clave (la usa la app para despertar a Render)', async () => {
    const r = await llamar('GET', '/salud', null, false);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.base, 'ok');
  });
});

describe('Sincronización', () => {
  const cuidador = { id: id(), nombre_completo: 'Cuidadora Sync', edad: 40, localidad: 'Olivos', actualizado_en: Date.now() };
  const paciente = { id: id(), nombre_completo: 'Paciente Sync', id_cuidador: cuidador.id, actualizado_en: Date.now() };
  const guardia = {
    id: id(), id_cuidador: cuidador.id, id_paciente: paciente.id, ingreso: '2026-11-01 19:00', salida: '2026-11-02 07:30',
    tipo_guardia: '12 horas', estado: 'finalizada', valor_hora: 100000 / 24, actualizado_en: Date.now()
  };
  let version = 0;

  it('la primera sincronización baja todo lo que hay', async () => {
    const r = await llamar('POST', '/sync', { desde: 0 });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.ok(r.datos.version > 0);
    assert.ok(r.datos.cambios.cuidadores.length >= 1);
    version = r.datos.version;
  });

  it('sube un cuidador, un paciente y una guardia en un solo viaje; el servidor calcula las horas', async () => {
    // Se mandan "desordenados": el servidor los guarda en el orden correcto (primero el cuidador).
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [guardia], pacientes: [paciente], cuidadores: [cuidador] } });
    assert.equal(r.estado, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.aplicados.length, 3);
    assert.equal(r.datos.rechazados.length, 0);
    const g = r.datos.cambios.guardias.find((x) => x.id === guardia.id);
    assert.equal(g.horas, 12.5);
    assert.equal(g.ingreso, '2026-11-01 19:00');
    version = r.datos.version;
  });

  it('si no hubo cambios no baja nada', async () => {
    const r = await llamar('POST', '/sync', { desde: version });
    assert.deepEqual(r.datos.cambios, {});
    assert.equal(r.datos.version, version);
  });

  it('un cambio viejo no pisa uno más nuevo (gana el último)', async () => {
    const nuevo = { ...cuidador, telefono: '111', actualizado_en: Date.now() + 1000 };
    await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [nuevo] } });
    const viejo = { ...cuidador, telefono: '999', actualizado_en: cuidador.actualizado_en };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [viejo] } });
    assert.equal(r.datos.rechazados.length, 1);
    const enServidor = r.datos.cambios.cuidadores.find((x) => x.id === cuidador.id);
    assert.equal(enServidor.telefono, '111');
    version = r.datos.version;
  });

  it('rechaza una guardia de un cuidador que no existe sin frenar a las demás', async () => {
    const mala = { ...guardia, id: id(), id_cuidador: id(), actualizado_en: Date.now() };
    const buena = { ...guardia, id: id(), ingreso: '2026-11-03 07:00', salida: '2026-11-03 19:00', actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [mala, buena] } });
    assert.equal(r.estado, 200);
    assert.equal(r.datos.aplicados.length, 1);
    assert.equal(r.datos.rechazados.length, 1);
    assert.equal(r.datos.rechazados[0].reintentar, true);
    version = r.datos.version;
  });

  it('rechaza una guardia con la salida antes del ingreso (trigger)', async () => {
    const mala = { ...guardia, id: id(), ingreso: '2026-11-05 19:00', salida: '2026-11-05 07:00', actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [mala] } });
    assert.equal(r.datos.rechazados.length, 1);
    assert.match(r.datos.rechazados[0].motivo, /salida/i);
  });

  it('valida los datos (nombre obligatorio)', async () => {
    const r = await llamar('POST', '/sync', { desde: version, cambios: { cuidadores: [{ id: id(), nombre_completo: '  ', actualizado_en: Date.now() }] } });
    assert.equal(r.datos.rechazados.length, 1);
    assert.match(r.datos.rechazados[0].motivo, /nombre completo/i);
  });

  it('registra un pago y marca la guardia como pagada', async () => {
    const pago = { id: id(), id_cuidador: cuidador.id, titular_cuenta: 'Cuidadora Sync', fecha: '2026-11-04', monto: 52083.33, horas: 12.5, medio: 'Transf bancaria', concepto: 'Honorarios', cuenta: 'Santander', actualizado_en: Date.now() };
    const pagada = { ...guardia, id_pago: pago.id, actualizado_en: Date.now() + 5 };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { guardias: [pagada], pagos: [pago] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const inf = await llamar('GET', '/informes?desde=2026-11-01&hasta=2026-11-30');
    const fila = inf.datos.resumen.find((x) => x.id_cuidador === cuidador.id);
    assert.equal(fila.pagado, 52083.33);
    assert.equal(inf.datos.pagos.some((p) => p.titular_cuenta === 'Cuidadora Sync'), true);
    version = r.datos.version;
  });

  it('una baja lógica viaja a los otros celulares', async () => {
    const baja = { ...paciente, eliminado: 1, actualizado_en: Date.now() + 10 };
    const r = await llamar('POST', '/sync', { desde: version, cambios: { pacientes: [baja] } });
    const p = r.datos.cambios.pacientes.find((x) => x.id === paciente.id);
    assert.equal(p.eliminado, 1);
    const lista = await llamar('GET', '/datos/pacientes');
    assert.equal(lista.datos.some((x) => x.id === paciente.id), false);
  });
});

describe('Archivos (CV y foto)', () => {
  const cuidador = { id: id(), nombre_completo: 'Cuidadora con CV', actualizado_en: Date.now() };
  // Bytes "raros" a propósito (todos los valores 0..255) para comprobar que vuelve exactamente igual.
  const bytes = Buffer.from(Array.from({ length: 70000 }, (_, i) => (i * 7) % 256));
  const cv = { id: id(), id_cuidador: cuidador.id, tipo: 'cv', nombre: 'CV Ñandú.pdf', mime: 'application/pdf', tamanio: bytes.length, actualizado_en: Date.now() };

  it('sube el CV dentro de la sincronización, pero /sync no devuelve los bytes', async () => {
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { cuidadores: [cuidador], archivos: [{ ...cv, contenido: bytes.toString('base64') }] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const fila = r.datos.cambios.archivos.find((x) => x.id === cv.id);
    assert.equal(fila.nombre, 'CV Ñandú.pdf');
    assert.equal('contenido' in fila, false);
  });

  it('se descarga byte por byte igual (JSON y archivo directo)', async () => {
    const r = await llamar('GET', `/archivos/${cv.id}`);
    assert.equal(r.estado, 200);
    assert.ok(Buffer.from(r.datos.contenido, 'base64').equals(bytes));
    const d = await fetch(`${base}/api/archivos/${cv.id}/descargar`, { headers: { 'X-Clave-App': clave } });
    assert.equal(d.headers.get('content-type'), 'application/pdf');
    assert.ok(Buffer.from(await d.arrayBuffer()).equals(bytes));
  });

  it('rechaza un archivo que llegó incompleto y no deja pisar el contenido', async () => {
    const otro = { ...cv, id: id(), tamanio: bytes.length + 1, actualizado_en: Date.now() };
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...otro, contenido: bytes.toString('base64') }] } });
    assert.match(r.datos.rechazados[0].motivo, /incompleto/);
    const pisar = { ...cv, actualizado_en: Date.now() + 5, contenido: Buffer.from('otro').toString('base64'), tamanio: 4 };
    await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [pisar] } });
    const d = await llamar('GET', `/archivos/${cv.id}`);
    assert.ok(Buffer.from(d.datos.contenido, 'base64').equals(bytes));
    assert.equal(d.datos.tamanio, bytes.length);
  });
  it('guarda antecedentes con fecha de emisión y recomendaciones escritas sin archivo', async () => {
    const pdf = Buffer.from('%PDF-1.4 certificado');
    const ant = { id: id(), id_cuidador: cuidador.id, tipo: 'antecedentes', nombre: 'Antecedentes.pdf', mime: 'application/pdf', tamanio: pdf.length, fecha: '2026-11-02', descripcion: 'Sin antecedentes', actualizado_en: Date.now() };
    const rec = { id: id(), id_cuidador: cuidador.id, tipo: 'recomendacion', nombre: 'Recomendación', mime: 'text/plain', tamanio: 0, fecha: '2026-10-01', descripcion: 'Familia Ejemplo, tel. 000-0000', actualizado_en: Date.now() };
    const rec2 = { ...rec, id: id(), descripcion: 'Otra familia' };
    const r = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...ant, contenido: pdf.toString('base64') }, rec, rec2] } });
    assert.equal(r.datos.rechazados.length, 0, JSON.stringify(r.datos.rechazados));
    const lista = await llamar('GET', '/datos/archivos');
    const a = lista.datos.find((x) => x.id === ant.id);
    assert.equal(String(a.fecha).slice(0, 10), '2026-11-02');
    assert.equal(a.descripcion, 'Sin antecedentes');
    const recs = lista.datos.filter((x) => x.id_cuidador === cuidador.id && x.tipo === 'recomendacion');
    assert.equal(recs.length, 2);
    assert.equal(recs.find((x) => x.id === rec.id).tamanio, 0);
    const otro = await llamar('POST', '/sync', { desde: 0, cambios: { archivos: [{ ...rec, id: id(), tipo: 'otra cosa' }] } });
    assert.equal(otro.datos.rechazados.length, 1);
  });
});
