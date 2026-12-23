// Pruebas de los comprobantes: la foto termina en un PDF bien armado.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { aBase64 } from '../services/base64.js';
import { textoMedio } from '../services/calculos.js';
import { pdfDeJpg } from '../services/pdfImagen.js';

it('arma un PDF con la foto adentro, intacta, y el índice en su lugar', () => {
  const jpg = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) & 255);
  const pdf = Buffer.from(pdfDeJpg(aBase64(jpg), 1200, 1600));
  const texto = pdf.toString('latin1');
  assert.ok(texto.startsWith('%PDF-1.4') && texto.endsWith('%%EOF\n'));
  assert.ok(pdf.includes(Buffer.from(jpg)));
  const indice = Number(/startxref\n(\d+)/.exec(texto)[1]);
  assert.equal(texto.slice(indice, indice + 4), 'xref');
  [...texto.slice(indice).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(texto.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
});
it('el medio se muestra en palabras simples', () => {
  assert.equal(textoMedio('Transf bancaria'), 'Transferencia');
  assert.equal(textoMedio('Mercado Pago'), 'Mercado Pago');
  assert.equal(textoMedio(null), '');
});
