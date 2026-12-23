// Prueba de punta a punta de la sincronización: dos "celulares" (dos bases SQLite) contra la API real.
// Necesita MySQL/MariaDB con la base de prueba instalada (ver backend/tests/api.test.js):
//   DB_NAME=badante_test DB_USER=root node --test tests/sincronizacion.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { abrirSqliteNode } from './sqliteNode.js';
import { crearSincronizador } from '../services/sincronizacion.js';
import { zipSync } from 'fflate';
import { aBase64, deBase64 } from '../services/base64.js';
import { extraerFoto } from '../services/fotoCv.js';

const nombreBD = process.env.MYSQL_ADDON_DB || process.env.DB_NAME || '';
const hayBase = /test|prueba/i.test(nombreBD);

// Cada "celular" necesita su propia copia de los módulos (baseLocal guarda la conexión en una variable del módulo).
const celular = async (n) => {
  const sufijo = `?cel=${n}`;
  const baseLocal = await import(`../services/baseLocal.js${sufijo}`);
  const api = await import(`../services/api.js${sufijo}`);
  return { baseLocal, api };
};

describe('Sincronización entre dos celulares', { skip: !hayBase && 'sin base de prueba (DB_NAME con "test")' }, () => {
  let servidor;
  let pool;
  let A;
  let B;
  let syncA;
  let syncB;

  before(async () => {
    process.env.SIN_COMPROBAR_BD = '1';
    process.env.SIN_ESCUCHAR = '1';
    // Clave interna al azar, la misma en el servidor y en los dos celulares (como CLAVE_APP y EXPO_PUBLIC_CLAVE_APP).
    const clave = `prueba-${crypto.randomBytes(16).toString('hex')}`;
    process.env.CLAVE_APP = clave;
    const { default: app } = await import('../backend/index.js');
    ({ default: pool } = await import('../backend/config/conexion.js'));
    servidor = app.listen(0);
    const url = `http://localhost:${servidor.address().port}/api`;
    A = await celular('A');
    B = await celular('B');
    // Los módulos de sincronización importan "./baseLocal.js" y "./api.js" sin el sufijo: armamos cada sincronizador a mano.
    const armar = async (cel) => {
      await cel.baseLocal.abrirBase(abrirSqliteNode());
      cel.api.configurarServidor(url);
      cel.api.configurarClave(clave);
      // El mismo motor que usa la app, con los módulos de este celular.
      const motor = crearSincronizador({ modulos: { baseLocal: cel.baseLocal, api: cel.api } });
      return () => motor.sincronizar('prueba');
    };
    syncA = await armar(A);
    syncB = await armar(B);
  });

  after(async () => {
    servidor?.close();
    await pool?.end();
  });

  let cuidador;
  let guardia;

  it('el celular A carga sin conexión: queda guardado y pendiente', async () => {
    cuidador = await A.baseLocal.guardar('cuidadores', { nombre_completo: 'Celular A Cuidadora', edad: 33, localidad: 'Olivos' });
    guardia = await A.baseLocal.guardar('guardias', {
      id_cuidador: cuidador.id, ingreso: '2026-12-01 07:00', salida: '2026-12-01 19:00', tipo_guardia: '12 horas', estado: 'finalizada', valor_hora: 100000 / 24
    });
    const p = await A.baseLocal.contarPendientes();
    assert.equal(p.cantidad, 2);
  });

  it('al sincronizar, A manda todo y queda sin pendientes', async () => {
    const r = await syncA();
    assert.equal(r.fase, 'al-dia', r.mensaje);
    assert.equal((await A.baseLocal.contarPendientes()).cantidad, 0);
    const [g] = (await A.baseLocal.leerTodo()).guardias.filter((x) => x.id === guardia.id);
    assert.equal(g.horas, 12);   // la calculó el trigger del servidor
  });

  it('el celular B recibe lo que cargó A (y los datos de prueba)', async () => {
    await syncB();
    const datos = await B.baseLocal.leerTodo();
    assert.ok(datos.cuidadores.some((c) => c.id === cuidador.id));
    assert.ok(datos.guardias.some((g) => g.id === guardia.id));
  });

  it('si los dos cambian lo mismo, queda el cambio más nuevo en los dos', async () => {
    await B.baseLocal.guardar('cuidadores', { id: cuidador.id, telefono: 'de B' });
    await new Promise((r) => setTimeout(r, 5));
    await A.baseLocal.guardar('cuidadores', { id: cuidador.id, telefono: 'de A (más nuevo)' });
    await syncB();
    await syncA();
    await syncB();
    const enA = (await A.baseLocal.leerTodo()).cuidadores.find((c) => c.id === cuidador.id);
    const enB = (await B.baseLocal.leerTodo()).cuidadores.find((c) => c.id === cuidador.id);
    assert.equal(enA.telefono, 'de A (más nuevo)');
    assert.equal(enB.telefono, 'de A (más nuevo)');
  });

  it('una baja hecha en B desaparece en A', async () => {
    await B.baseLocal.eliminar('guardias', guardia.id);
    await syncB();
    await syncA();
    const enA = (await A.baseLocal.leerTodo()).guardias.find((g) => g.id === guardia.id);
    assert.equal(enA, undefined);
  });

  it('sin servidor, la app sigue guardando y avisa "sin conexión" sin perder nada', async () => {
    A.api.configurarServidor('http://127.0.0.1:9/api');   // puerto cerrado
    await A.baseLocal.guardar('cuidadores', { nombre_completo: 'Cargada sin internet' });
    const r = await syncA();
    assert.equal(r.fase, 'sin-conexion');
    assert.equal(r.pendientes, 1);
    A.api.configurarServidor(`http://localhost:${servidor.address().port}/api`);
    await syncA();
    assert.equal((await A.baseLocal.contarPendientes()).cantidad, 0);
  });

  it('un CV (Word) subido en A se baja idéntico en B, con la foto sacada del CV', async () => {
    // JPEG mínima de 120x150 (lo justo para leer sus medidas) dentro de un .docx
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x96, 0x00, 0x78, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
    const docx = zipSync({ 'word/document.xml': new TextEncoder().encode('<w:document/>'), 'word/media/image1.jpeg': jpeg, 'word/media/logo.png': new Uint8Array(10) });
    const foto = extraerFoto(docx);
    assert.equal(foto.ancho, 120);
    assert.equal(foto.alto, 150);

    // tres cuidadores con CV: los bytes viajan de a dos por pedido, así que hacen falta dos viajes
    const cvs = [];
    for (const n of [1, 2, 3]) {
      const c = await A.baseLocal.guardar('cuidadores', { nombre_completo: `Con CV ${n}` });
      const id = await A.baseLocal.guardarArchivo({ id_cuidador: c.id, tipo: 'cv', nombre: `CV ${n}.docx`, mime: 'application/msword', contenido: aBase64(docx), tamanio: docx.length });
      cvs.push(id);
    }
    const idFoto = await A.baseLocal.guardarArchivo({ id_cuidador: (await A.baseLocal.leerTodo()).archivos.find((a) => a.id === cvs[0]).id_cuidador, tipo: 'foto', nombre: 'foto.jpg', mime: foto.mime, contenido: aBase64(foto.bytes), tamanio: foto.bytes.length });
    // un CV nuevo reemplaza al anterior del mismo cuidador
    const cuidador1 = (await A.baseLocal.leerTodo()).archivos.find((a) => a.id === cvs[0]).id_cuidador;
    const nuevo = await A.baseLocal.guardarArchivo({ id_cuidador: cuidador1, tipo: 'cv', nombre: 'CV nuevo.docx', mime: 'application/msword', contenido: aBase64(docx), tamanio: docx.length });

    await syncA();
    assert.equal((await A.baseLocal.contarPendientes()).cantidad, 0);
    await syncB();
    const enB = (await B.baseLocal.leerTodo()).archivos;
    assert.equal(enB.some((a) => a.id === cvs[0]), false, 'el CV reemplazado no aparece');
    for (const id of [nuevo, cvs[1], cvs[2]]) {
      const bytes = deBase64(await B.baseLocal.leerContenido(id));
      assert.deepEqual(Array.from(bytes), Array.from(docx));
    }
    assert.deepEqual(Array.from(deBase64(await B.baseLocal.leerContenido(idFoto))), Array.from(jpeg));
    assert.equal((await B.baseLocal.archivosSinContenido()).length, 0);
  });

  it('un comprobante subido en A se ve en B, no se cambia, y anularlo llega a los dos', async () => {
    const pdf = aBase64(new TextEncoder().encode('%PDF-1.4 comprobante'));
    const pago = await A.baseLocal.guardar('pagos', { titular_cuenta: 'Ana', fecha: '2026-12-20', monto: 1000, medio: 'Efectivo', pagado_por: 'Directora Uno' });
    const id = await A.baseLocal.guardarComprobante({ id_pago: pago.id, nombre: 'c.pdf', a_quien: 'Ana', contenido: pdf, tamanio: 20 });
    await syncA();
    assert.equal((await A.baseLocal.contarPendientes()).cantidad, 0);
    await syncB();
    const enB = async () => (await B.baseLocal.leerTodo()).comprobantes.find((c) => c.id === id);
    assert.equal((await enB()).a_quien, 'Ana');
    assert.equal((await B.baseLocal.leerTodo()).pagos.find((p) => p.id === pago.id).pagado_por, 'Directora Uno');
    assert.equal((await B.api.api(`/comprobantes/${id}`)).contenido, pdf);
    await B.baseLocal.anularComprobante(id);
    await syncB();
    await syncA();
    const enA = (await A.baseLocal.leerTodo()).comprobantes.find((c) => c.id === id);
    assert.ok(enA.anulado_en);
    assert.equal(enA.nombre, 'c.pdf');
  });
});
