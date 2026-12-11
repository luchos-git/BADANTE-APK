// explicación del archivo: arma la página que muestra un documento DENTRO de la app (sin internet):
//   - PDF: se dibuja página por página con pdf.js (se puede hacer zoom con los dedos).
//   - Word (.docx): se convierte a texto con formato con mammoth.
//   - Imágenes (JPG / PNG): se muestran tal cual.
//   - Otros (.doc viejo, .odt, .rtf): se avisa que se abra con "Descargar" o "Abrir con…".
// El documento va metido en la página (base64), así no se necesita ningún servidor para verlo.

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const tipoVisor = (mime = '', nombre = '') => {
  const ext = String(nombre).toLowerCase().split('.').pop();
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.includes('wordprocessingml') || ext === 'docx') return 'docx';
  if (/^image\/(jpeg|png|gif|webp)$/.test(mime) || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return 'imagen';
  return 'otro';
};

export function htmlVisor({ nombre, mime, contenido }) {
  const tipo = tipoVisor(mime, nombre);
  // eslint-disable-next-line global-require
  const lib = tipo === 'pdf' || tipo === 'docx' ? require('./visorLibrerias.js') : {};
  const datos = JSON.stringify(contenido || '');
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes">
<title>${esc(nombre)}</title>
<style>
  body { margin: 0; background: #E9EFE9; font-family: -apple-system, Roboto, Arial, sans-serif; color: #102a12; }
  #estado { padding: 16px; text-align: center; color: #14561A; }
  canvas, img.doc { display: block; width: calc(100% - 16px); height: auto; margin: 8px auto; background: #fff; box-shadow: 0 1px 4px #0003; }
  #word { background: #fff; margin: 8px; padding: 18px; box-shadow: 0 1px 4px #0003; line-height: 1.45; word-wrap: break-word; }
  #word img { max-width: 100%; height: auto; }
  #word table { border-collapse: collapse; } #word td, #word th { border: 1px solid #ccc; padding: 4px; }
</style></head>
<body>
<div id="estado">Abriendo ${esc(nombre)}…</div>
<div id="paginas"></div>
<div id="word" style="display:none"></div>
${tipo === 'pdf' ? `<script>${lib.pdf}</script><script id="trabajador" type="text/plain">${lib.pdfWorker}</script>` : ''}
${tipo === 'docx' ? `<script>${lib.mammoth}</script>` : ''}
<script>
(function () {
  var b64 = ${datos};
  var estado = document.getElementById('estado');
  function avisar(t) { estado.textContent = t; }
  function bytes() {
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  try {
    var tipo = ${JSON.stringify(tipo)};
    if (tipo === 'imagen') {
      var img = document.createElement('img');
      img.className = 'doc';
      img.src = 'data:${esc(mime)};base64,' + b64;
      document.getElementById('paginas').appendChild(img);
      estado.style.display = 'none';
    } else if (tipo === 'pdf') {
      var lib = window.pdfjsLib;
      var trabajador = new Blob([document.getElementById('trabajador').textContent], { type: 'text/javascript' });
      lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(trabajador);
      lib.getDocument({ data: bytes() }).promise.then(function (pdf) {
        avisar(pdf.numPages === 1 ? '1 página' : pdf.numPages + ' páginas');
        var escala = Math.min(3, Math.max(1.5, (window.devicePixelRatio || 1) * 1.2));
        var siguiente = function (n) {
          if (n > pdf.numPages) return;
          pdf.getPage(n).then(function (pagina) {
            var vista = pagina.getViewport({ scale: escala });
            var lienzo = document.createElement('canvas');
            lienzo.width = vista.width; lienzo.height = vista.height;
            document.getElementById('paginas').appendChild(lienzo);
            pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vista }).promise.then(function () { siguiente(n + 1); });
          });
        };
        siguiente(1);
      }).catch(function (e) { avisar('No se pudo abrir el PDF: ' + e.message + '. Probá con Descargar.'); });
    } else if (tipo === 'docx') {
      window.mammoth.convertToHtml({ arrayBuffer: bytes().buffer }).then(function (r) {
        var w = document.getElementById('word');
        w.innerHTML = r.value || '<p>(documento vacío)</p>';
        w.style.display = 'block';
        estado.style.display = 'none';
      }).catch(function (e) { avisar('No se pudo abrir el Word: ' + e.message + '. Probá con Descargar.'); });
    } else {
      avisar('Este tipo de archivo no se puede mostrar acá. Tocá "Descargar" o "Abrir con…" para verlo con otra app.');
    }
  } catch (e) { avisar('No se pudo mostrar el documento: ' + e.message); }
})();
</script>
</body></html>`;
}
