// Pruebas de los archivos del CV: base64 sin pérdidas y foto sacada de un PDF.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { zlibSync, unzlibSync } from 'fflate';
import { aBase64, deBase64, bytesDeBase64 } from '../services/base64.js';
import { extraerFoto, tipoDeArchivo } from '../services/fotoCv.js';

describe('Archivos del CV', () => {
  it('base64 ida y vuelta deja los bytes exactamente iguales (y coincide con Node)', () => {
    for (const largo of [0, 1, 2, 3, 1000, 65537]) {
      const bytes = Uint8Array.from({ length: largo }, (_, i) => (i * 31 + 7) % 256);
      const texto = aBase64(bytes);
      assert.equal(texto, Buffer.from(bytes).toString('base64'));
      assert.deepEqual(Array.from(deBase64(texto)), Array.from(bytes));
      assert.equal(bytesDeBase64(texto), largo);
    }
  });

  it('saca la foto de un PDF (imagen comprimida con Flate -> PNG) e ignora el banner', () => {
    const ancho = 90;
    const alto = 120;
    const pixeles = Uint8Array.from({ length: ancho * alto * 3 }, (_, i) => (i % 3 === 0 ? 200 : 50));
    const imagen = (w, h, datos, n) => {
      const z = zlibSync(datos);
      return [`${n} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${z.length} >>\nstream\n`, z, '\nendstream\nendobj\n'];
    };
    const partes = ['%PDF-1.4\n', ...imagen(400, 30, new Uint8Array(400 * 30 * 3), 1), ...imagen(ancho, alto, pixeles, 2), '%%EOF'];
    const pdf = new Uint8Array(partes.reduce((n, p) => n + (typeof p === 'string' ? p.length : p.length), 0));
    let o = 0;
    for (const p of partes) {
      const b = typeof p === 'string' ? Uint8Array.from(p, (c) => c.charCodeAt(0)) : p;
      pdf.set(b, o);
      o += b.length;
    }
    const foto = extraerFoto(pdf);
    assert.equal(foto.mime, 'image/png');
    assert.equal(foto.ancho, ancho);
    assert.equal(foto.alto, alto);
    // el PNG tiene los mismos píxeles: se descomprime el IDAT y se sacan los bytes de filtro
    const idat = foto.bytes.subarray(33 + 8, foto.bytes.length - 12 - 4);
    const filas = unzlibSync(idat);
    assert.equal(filas.length, alto * (ancho * 3 + 1));
    assert.equal(filas[1], 200);
    assert.equal(filas[2], 50);
  });

  it('un CV sin fotos devuelve null y reconoce el tipo por la extensión', () => {
    assert.equal(extraerFoto(Uint8Array.from('%PDF-1.4 hola', (c) => c.charCodeAt(0))), null);
    assert.equal(tipoDeArchivo('CV María.DOCX'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    assert.equal(tipoDeArchivo('cv.pdf'), 'application/pdf');
  });
});
