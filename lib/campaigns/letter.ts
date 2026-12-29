import { invitation, renderInvitation } from "./celebration.mjs";

export const challenge = {
  title: "Estimulación cerebral · El reto de los cinco objetos",
  subject: "¿Puedes recordar estos cinco objetos en orden?",
  preheader: "Un minuto para jugar con tu atención y tu memoria visual.",
  headline: "¿Qué recuerdas en un minuto?",
  content:
    "Hola, {{nombre}}.\nMira la imagen durante 15 segundos. Fíjate en los colores y en el lugar que ocupa cada objeto.",
  challenge:
    "Aparta la vista y nombra los cinco objetos de izquierda a derecha. ¿Qué había entre la llave y el reloj?",
  hint: "Vuelve a mirar. Esta vez inventa una pequeña historia que conecte los cinco objetos e intenta recordarlos al revés.",
  button: "Explorar entrenamientos",
  destination: "entrenamientos",
  template: "memory-v1",
} as const;

export const destinations = {
  celebration2027: "GDC Celebration 2026–2027",
  entrenamientos: "Entrenamientos",
  "entrenamientos/neuroretos": "Neuroretos",
  "entrenamientos/neurofitness-active": "Neurofitness Active",
  agenda: "Agendar una cita",
  contacto: "Contacto",
  blog: "Blog",
};
export type Design = {
  activities?: string;
  closing?: string;
  template?: string;
  preheader?: string;
  headline?: string;
  challenge?: string;
  hint?: string;
  button?: string;
  destination?: string;
};
const origin = "https://gimnasiodelcerebro.com";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
function paragraphs(value: string) {
  return value
    .split(/(https:\/\/[^\s<>"']+)/gi)
    .map((v, i) => {
      const txt = escape(v);
      return i % 2 ? `<a href="${txt}" style="color:#1255b1;text-decoration:underline">${txt}</a>` : txt;
    })
    .join("")
    .replace(/\r?\n/g, "<br>");
}
export function renderLetter(
  spec: Design & { subject: string; content: string },
  recipient: string,
  unsubscribe = "",
) {
  const memory = spec.template === challenge.template;
  const name = recipient.replace(/\p{Cc}/gu, " ").trim() || (memory ? "mente curiosa" : "amigo");
  const personalize = (s: string) => s.replaceAll("{{nombre}}", () => name);
  const subject = personalize(spec.subject).replace(/[\r\n]/g, " ");
  const title = personalize(spec.headline?.trim() || (memory ? challenge.headline : ""));
  const intro = personalize(spec.content);
  if (spec.template === invitation.template) {
    return renderInvitation({
      subject,
      snippet: personalize(spec.preheader?.trim() || spec.subject),
      headline: title || invitation.headline,
      intro,
      activities: personalize(spec.activities ?? invitation.activities),
      closing: personalize(spec.closing ?? invitation.closing),
      button: personalize(spec.button?.trim() || invitation.button),
      link: origin + "/" + invitation.destination,
      unsubscribe,
      escape,
    });
  }
  const step = personalize(spec.challenge ?? challenge.challenge);
  const hint = personalize(spec.hint ?? challenge.hint);
  const snippet = personalize(spec.preheader?.trim() || spec.subject);
  const button = spec.button?.trim() || "";
  const dest =
    spec.destination && Object.hasOwn(destinations, spec.destination) ? spec.destination : "entrenamientos";
  const link = origin + "/" + dest;
  const image = origin + "/images/mailing/reto-memoria.jpg";
  const alt =
    "De izquierda a derecha, una manzana roja, una llave dorada, una grulla de papel blanco, un despertador amarillo y un cactus en maceta.";
  const text = [
    "Gimnasio del Cerebro",
    title,
    intro,
    memory ? alt : "",
    memory ? step : "",
    memory ? hint : "",
    button ? button + " · " + link : "",
    unsubscribe ? "Dar de baja mi correo · " + unsubscribe : "Vista previa · El enlace de baja es personal.",
  ]
    .filter(Boolean)
    .join("\n\n");
  const html = `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escape(subject)}</title>
<style>
body{margin:0;padding:0;background:#eef3fa;-webkit-text-size-adjust:100%}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}
td{font-family:Arial,Helvetica,sans-serif}
@media only screen and (max-width:520px){.outside{padding:0!important}.pad{padding-left:22px!important;padding-right:22px!important}.hero{font-size:36px!important;line-height:39px!important;letter-spacing:-1.45px!important}.mark{font-size:13px!important}.bodycopy{font-size:16px!important;line-height:24px!important}.desktop{display:none!important}.step{font-size:20px!important}.button{display:block!important;text-align:center!important;padding:15px 8px!important}}
</style></head>
<body style="margin:0;background-color:#eef3fa">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${escape(snippet)}${"&nbsp;&zwnj;".repeat(36)}</div>
<table role="presentation" width="100%" bgcolor="#eef3fa" cellspacing="0" cellpadding="0" border="0">
<tr><td align="center" class="outside" style="padding:22px 8px">
<!--[if mso]><table role="presentation" width="620" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table width="100%" role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:620px;border-radius:21px;overflow:hidden">
<tr><td class="pad" style="padding:16px 36px">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
<td width="53" style="vertical-align:middle"><img src="${origin}/images/mailing/gdc.jpg" alt="GDC" width="45" height="45" style="display:block;border:0;color:#103966;font-size:13px"></td>
<td class="mark" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:17px;color:#082d57;letter-spacing:-.25px;font-weight:800">Gimnasio<br>del Cerebro</td>
<td align="right" style="font-size:11px;font-weight:bold;letter-spacing:1.25px;color:#2a5787">${memory ? "RETO &nbsp; / &nbsp; 01" : "NOVEDADES"}</td>
</tr></table></td></tr>
${
  title
    ? `<tr><td bgcolor="#082956" class="pad" style="padding:32px 38px 34px;text-align:left">
<div style="font-size:11px;line-height:17px;letter-spacing:1.6px;color:#86ddff;font-weight:bold">${memory ? "MEMORIA VISUAL &nbsp; · &nbsp; 60 SEGUNDOS" : "GIMNASIO DEL CEREBRO"}</div>
<h1 class="hero" style="font-family:Arial,Helvetica,sans-serif;font-size:46px;line-height:49px;letter-spacing:-1.95px;color:#ffffff;font-weight:750;margin:12px 0 0">${title === challenge.headline ? '¿Qué recuerdas<br><span style="color:#9fdbff">en un minuto?</span>' : escape(title)}</h1>
</td></tr>`
    : ""
}
<tr><td class="pad bodycopy" style="padding:25px 38px 23px;text-align:left;color:#18395e;line-height:26px;font-size:17px">${paragraphs(intro)}</td></tr>
${
  memory
    ? `<tr><td style="line-height:0;background:#117dd0"><img src="${image}" width="620" alt="${alt}" style="font-family:Arial,sans-serif;color:white;font-size:16px;line-height:24px;display:block;width:100%;height:auto;border:0;max-width:620px"></td></tr>
<tr><td class="pad" style="padding:28px 38px 0;text-align:left;color:#0b2e59">
<div style="color:#1558b4;letter-spacing:1.6px;font-weight:700;font-size:11px;line-height:17px">AHORA, SIN MIRAR</div>
<div class="step" style="font-size:23px;line-height:1.3;letter-spacing:-.55px;font-weight:bold;margin-top:9px">${escape(step)}</div>
${hint ? `<div class="bodycopy" style="margin:16px 0 0;font-size:16px;line-height:25px;color:#415c78">${escape(hint)}</div>` : ""}
</td></tr>`
    : ""
}
${
  button
    ? `<tr><td class="pad" style="padding:25px 38px 30px;text-align:left">
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#1256c2" style="border-radius:10px;mso-padding-alt:15px 23px">
<a class="button" href="${link}" target="_blank" style="text-decoration:none;display:inline-block;padding:15px 23px;color:#fff;font-family:Arial,sans-serif;font-size:16px;line-height:21px;font-weight:700">${escape(button)} &nbsp; &#8594;</a></td></tr></table>
</td></tr>`
    : ""
}
<tr><td class="pad" bgcolor="#f7faff" style="border-top:1px solid #dce7f5;padding:22px 38px 25px;text-align:left;color:#4c6380;line-height:19px;font-size:12px">
<b style="font-size:13px;color:#193c64">Gimnasio del Cerebro</b> &nbsp; · &nbsp; <a href="${origin}/contacto" target="_blank" style="color:#265888;text-decoration:underline">Contacto</a><br>
Recibes estas novedades por tu suscripción al Gimnasio del Cerebro.<br>
${unsubscribe ? `<a href="${escape(unsubscribe)}" style="color:#265888;text-decoration:underline">Dar de baja mi correo</a>` : '<span style="text-decoration:underline">Dar de baja mi correo</span> · Vista previa'}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  return { subject, html, text };
}
