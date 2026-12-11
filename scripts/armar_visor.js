// explicación del archivo: prepara las librerías del visor de documentos (pdf.js para PDF y mammoth para Word)
// como texto dentro de un módulo de la app, para que el visor funcione SIN internet.
// Se ejecuta solo después de `npm install` (postinstall), también en los servidores de EAS.
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const leer = (r) => fs.readFileSync(path.join(raiz, 'node_modules', r), 'utf8');
// Un "</script" dentro del código cortaría la etiqueta <script> del visor: se escapa.
const seguro = (codigo) => codigo.replace(/<\/script/gi, '<\\/script');

const librerias = {
  pdf: seguro(leer('pdfjs-dist/legacy/build/pdf.min.js')),
  pdfWorker: seguro(leer('pdfjs-dist/legacy/build/pdf.worker.min.js')),
  mammoth: seguro(leer('mammoth/mammoth.browser.min.js'))
};
const salida = path.join(raiz, 'services', 'visorLibrerias.js');
fs.writeFileSync(salida, `// ARCHIVO GENERADO por scripts/armar_visor.js (no editar a mano). Licencias: pdf.js (Apache-2.0), mammoth (BSD-2-Clause).
module.exports = ${JSON.stringify(librerias)};
`);
console.log(`Visor de documentos listo (${Math.round(fs.statSync(salida).size / 1024)} KB)`);
