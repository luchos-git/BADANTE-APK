// explicación del archivo: convierte la foto de un comprobante en un PDF liviano (sin internet y sin librerías).
//   1) La foto se achica y se pasa a JPG con un "canvas" (en el celular, dentro de un WebView escondido: components/AchicarFoto.js).
//   2) Ese JPG se mete en una hoja A4.
import { deBase64 } from './base64.js';

const LADO_MAXIMO = 1600; // alcanza para leer bien un comprobante y pesa unos 200 KB
const CALIDAD = 0.75;

// Va como texto porque se ejecuta dentro del WebView. Los fondos transparentes quedan blancos.
export const CODIGO_ACHICAR = `function achicar(origen, listo, fallo) {
  var img = new Image();
  img.onerror = function () { fallo('No se pudo leer la foto. Probá con otra (JPG o PNG).'); };
  img.onload = function () {
    try {
      var escala = Math.min(1, ${LADO_MAXIMO} / Math.max(img.naturalWidth, img.naturalHeight));
      var ancho = Math.max(1, Math.round(img.naturalWidth * escala)), alto = Math.max(1, Math.round(img.naturalHeight * escala));
      var lienzo = document.createElement('canvas');
      lienzo.width = ancho; lienzo.height = alto;
      var c = lienzo.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, ancho, alto); c.drawImage(img, 0, 0, ancho, alto);
      listo({ jpg: lienzo.toDataURL('image/jpeg', ${CALIDAD}).split(',')[1], ancho: ancho, alto: alto });
    } catch (e) { fallo('No se pudo preparar la foto: ' + e.message); }
  };
  img.src = origen;
}`;

const latin = (t) => Uint8Array.from(t, (c) => c.charCodeAt(0) & 255);

// Devuelve los bytes de un PDF de una hoja con la foto centrada, sin deformarla.
export function pdfDeJpg(jpgBase64, ancho, alto) {
  const jpg = deBase64(jpgBase64);
  const [hojaAncho, hojaAlto, margen] = [595, 842, 28];
  const escala = Math.min((hojaAncho - 2 * margen) / ancho, (hojaAlto - 2 * margen) / alto);
  const [w, h] = [ancho * escala, alto * escala];
  const dibujo = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((hojaAncho - w) / 2).toFixed(2)} ${((hojaAlto - h) / 2).toFixed(2)} cm /Foto Do Q`;
  const objetos = [
    [latin('<< /Type /Catalog /Pages 2 0 R >>')],
    [latin('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')],
    [latin(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${hojaAncho} ${hojaAlto}] /Resources << /XObject << /Foto 5 0 R >> >> /Contents 4 0 R >>`)],
    [latin(`<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`)],
    [latin(`<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, latin('\nendstream')]
  ];
  const partes = [latin('%PDF-1.4\n')];
  let largo = partes[0].length;
  const sumar = (b) => { partes.push(b); largo += b.length; };
  const lugares = [];
  objetos.forEach((trozos, i) => {
    lugares.push(largo);
    sumar(latin(`${i + 1} 0 obj\n`));
    trozos.forEach(sumar);
    sumar(latin('\nendobj\n'));
  });
  const indice = largo;
  sumar(latin(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${lugares.map((l) => `${String(l).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF\n`));
  const salida = new Uint8Array(largo);
  let pos = 0;
  for (const p of partes) { salida.set(p, pos); pos += p.length; }
  return salida;
}
