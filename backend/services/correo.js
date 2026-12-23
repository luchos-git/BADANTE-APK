// explicación del archivo: envío de mails con Resend (https://resend.com), por su API web.
// Render gratis bloquea el envío directo por Gmail (puertos SMTP), por eso se usa una API por HTTPS.
// Variables (se cargan en Render, nunca en el repositorio):
//   RESEND_API_KEY  la clave que da Resend
//   INFORME_PARA    el mail que recibe el informe (con la cuenta gratis de Resend, el mismo con el que te registraste)
//   ALERTAS_PARA    opcional: a quién le llegan las alertas de seguridad (si no está, a INFORME_PARA)
//   CORREO_DESDE    opcional; por defecto "Badante Admin <onboarding@resend.dev>"
export const correoConfigurado = () => Boolean(process.env.RESEND_API_KEY && process.env.INFORME_PARA);

export async function enviarCorreo({ asunto, html, adjuntos = [], para }, { fetch: hacerPedido = globalThis.fetch } = {}) {
  if (!correoConfigurado()) throw new Error('Falta configurar RESEND_API_KEY e INFORME_PARA en el servidor');
  const respuesta = await hacerPedido('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CORREO_DESDE || 'Badante Admin <onboarding@resend.dev>',
      to: (para || process.env.INFORME_PARA).split(',').map((m) => m.trim()).filter(Boolean),
      subject: asunto,
      html,
      attachments: adjuntos.map((a) => ({ filename: a.nombre, content: Buffer.from(a.contenido).toString('base64') }))
    }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '');
    throw new Error(`Resend respondió ${respuesta.status}: ${detalle.slice(0, 200)}`);
  }
  return respuesta.json().catch(() => ({}));
}
