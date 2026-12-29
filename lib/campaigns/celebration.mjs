// Shared between the GDC mail editor, its text alternative and the Resend export.
export const invitation = {
  template: "celebration-2027-v1",
  title: "GDC Celebration 2026–2027 · Invitación",
  subject: "🥂 GDC Celebration 2026–2027 · ¿Brindamos juntos el 30 de diciembre?",
  preheader: "Música y meditación con la Dra. Marisa Cardozo y amigos. Gratis por YouTube.",
  headline: "Juntos hacia la Nueva Humanidad",
  content: "Querida comunidad del Gimnasio del Cerebro:\n\nCada experiencia vivida durante el 2026 nos ha brindado una oportunidad para aprender, trascender nuestros límites y avanzar en el camino de la autoconsciencia.\n\nPor eso, queremos invitarte a un encuentro muy especial para agradecer lo vivido, celebrar nuestro camino compartido y recibir un nuevo ciclo lleno de posibilidades.",
  activities: "Reflexiones y mensajes inspiradores.\nEjercicios de consciencia.\nMeditación especial.\nMúsica y baño de gong.\nEncuentros con grandes amigos del GDC.\nUn brindis por la vida y la llegada del 2027.",
  closing: "Invita a tus amigos y familiares a ser parte de esta celebración.\n\nPorque una Nueva Humanidad comienza con la transformación de cada uno de nosotros.\n\n¡Volvamos a encontrarnos y brindemos juntos por la vida!",
  button: "¡Inscríbete gratis aquí!",
  destination: /** @type {const} */ ("celebration2027"),
};

// Install once. The fixed ID keeps restarts from overwriting edits or creating copies.
export const invitationDraft = {
  ...invitation, channel: "email", language: "", personal: false,
  country: "", source: "Zoho", stage: "", tag: "",
};
export const invitationId = "gdc-celebration-2027-invitacion";

const guests = [
  ["salvador", "Salvador Esteban"],
  ["luis", "Luis Musa"],
  ["soay", "Soay Chaiwat Phohom"],
  ["carlos", "Carlos Sat Nam"],
  ["dharmapa", "Dharmapa"],
  ["barbs", "Barbs Pereyra"],
  ["ama", "Ama Cascales"],
  ["schmedling", "Familia Schmedling"],
];
const icons = ["Sparkles", "Brain", "Flower2", "Music2", "UsersRound", "Wine"];
const origin = "https://gimnasiodelcerebro.com";
const img = origin + "/images/mailing/celebration";
const eventName = "GDC Celebration 2026–2027";
const date = "Miércoles 30 de diciembre de 2026";
const details = "En vivo por YouTube · Participación totalmente gratuita";
const program = "La Dra. Marisa Cardozo y sus invitados especiales nos acompañarán durante dos horas en una experiencia que integra";
const signature = "Dra. Marisa Cardozo y equipo del Gimnasio del Cerebro";
const motto = "¡Los límites están en tu mente!";
const table = 'role="presentation" border="0" cellpadding="0" cellspacing="0"';
const copy = "font:16px/26px Arial,Helvetica,sans-serif;color:#203853";
const serif = "font-family:Georgia,'Times New Roman',serif";
const label = "font:bold 11px/17px Arial,sans-serif;letter-spacing:1.8px;text-transform:uppercase";
const cell = "padding:0 40px";
const photo = "display:block;max-width:100%;height:auto;border:0";
const blue = "#10243c";
const gold = "#f4d593";

function guestRow(start) {
  return `<table ${table} width="100%" style="table-layout:fixed"><tr>${guests.slice(start, start+4).map(([image,name])=>{
    const duo = image === "schmedling";
    return `<td align="center" width="25%" valign="top" style="padding:0 3px 17px">
      <table ${table} width="100%"><tr><td height="83" class="portrait" align="center" valign="middle">
      <img src="${img}/${image}.jpg" alt="${duo ? "Enrique y Ricardo" : ""}" width="${duo ? 102 : 74}" style="${photo};width:${duo ? 94 : 76}%;max-width:${duo ? 102 : 74}px;border-radius:${duo ? '12px':'50%'};border:1px solid #d9bd85"></td></tr></table>
      <div class="name" style="padding-top:6px;font:bold 14px/19px Arial,sans-serif;color:#ffffff">${name}${duo?'<br><span style="color:#f4d593;font-weight:normal">Enrique y Ricardo</span>':''}</div>
    </td>`;
  }).join("")}</tr></table>`;
}

/** @param {{subject:string, snippet:string, headline:string, intro:string, activities:string, closing:string, button:string, link:string, unsubscribe:string, escape:(s:string)=>string}} input */
export function renderInvitation({subject, snippet, headline, intro, activities, closing, button, link, unsubscribe, escape}) {
  const items = activities.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const text = [
    eventName, headline, intro, program + ":", items.map(line=>"• "+line).join("\n"),
    "Compartiremos con " + guests.slice(0,-1).map(([,name])=>name).join(", ") + " y la familia Schmedling (Enrique y Ricardo).",
    [date, "12:00 m. Colombia · 14:00 h Argentina", details].join("\n"),
    button + "\n" + link, closing, "Con amor,\n"+signature, motto,
    unsubscribe ? "Dar de baja mi correo · " + unsubscribe : "Vista previa · El enlace de baja es personal.",
  ].join("\n\n");
  const cta = `<table ${table} align="center"><tr><td align="center" bgcolor="${gold}" style="background-color:${gold};border-radius:28px;mso-padding-alt:15px 30px">
    <a href="${link}" target="_blank" style="display:inline-block;font:bold 17px/22px Arial,sans-serif;color:#10243c;background-color:${gold};text-decoration:none;padding:15px 30px;border-radius:28px">${escape(button)} &nbsp;&#8594;</a>
    </td></tr></table>`;
  const paragraphs = (value, highlight) => value.split(/\r?\n\s*\r?\n/).map((p,i,all)=>{
    const emphasis = highlight ? i === all.length-1 : i === 0;
    const style = emphasis ? serif+";color:#10243c;font-size:22px;line-height:29px;font-weight:bold" : copy;
    return `<p style="${style};margin:0 0 ${i===all.length-1?0:15}px">${escape(p).replace(/\r?\n/g,"<br>")}</p>`;
  }).join("");
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escape(subject)}</title>
<style>
body{margin:0;padding:0;-webkit-text-size-adjust:100%}table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}td{font-family:Arial,Helvetica,sans-serif}img{border:0;-ms-interpolation-mode:bicubic}
@media only screen and (max-width:540px){.frame{padding:0!important}.pad{padding-left:21px!important;padding-right:21px!important}.gallery{padding-left:5px!important;padding-right:5px!important}.name{font-size:12px!important;line-height:16px!important}.portrait{height:67px!important}.date{font-size:22px!important;line-height:28px!important}.timezone{font-size:24px!important}.note{font-size:15px!important;line-height:21px!important}.intro{font-size:26px!important;line-height:31px!important}.sig{width:62px!important}.sigpic{width:51px!important}}
</style></head>
<body bgcolor="#ebeff4" style="margin:0;padding:0;background-color:#ebeff4">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;color:transparent;overflow:hidden;mso-hide:all">${escape(snippet)}${"&nbsp;&zwnj;".repeat(30)}</div>
<table ${table} width="100%" bgcolor="#ebeff4" style="background-color:#ebeff4"><tr><td class="frame" align="center" style="padding:26px 8px;text-align:center">
<!--[if mso]><table role="presentation" width="640" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table ${table} width="100%" align="center" bgcolor="#ffffff" style="background-color:#ffffff;margin:0 auto;width:100%;max-width:640px;border-radius:18px;overflow:hidden">
<tr><td bgcolor="#061329" style="background-color:#061329;line-height:0"><a href="${link}" target="_blank" style="text-decoration:none"><img width="640" src="${origin}/celebration/celebration-2027.jpg" alt="${eventName} · Dra. Marisa Cardozo y amigos" style="${photo};width:100%;max-width:640px;color:white;font:bold 21px/32px Georgia,serif"></a></td></tr>
<tr><td class="pad" align="center" bgcolor="${blue}" style="background-color:${blue};padding:22px 26px 29px;border-top:2px solid #dcb972">
<div class="date" style="${serif};font-size:26px;line-height:32px;color:white">${date}</div>
<table ${table} align="center" width="100%" style="max-width:402px"><tr>
${["Colombia","Argentina"].map((place,i)=>`<td align="center" width="50%" style="padding:17px 0 15px"><div style="${label};color:${gold}">${place}</div><div class="timezone" style="font:normal 28px/34px Georgia,serif;color:white">${i?"14:00 h":"12:00 m."}</div></td>`).join("")}
</tr></table>
${cta}<div style="font:14px/21px Arial,sans-serif;color:#eef3fe;padding-top:14px">${details}</div>
</td></tr>
<tr><td class="pad" style="padding:32px 40px 26px;text-align:left">${paragraphs(intro,false)}</td></tr>
<tr><td class="pad" align="left" bgcolor="#fbf6eb" style="background-color:#fbf6eb;padding:26px 40px 22px">
<div style="${label};color:#835919">${eventName}</div>
<h1 class="intro" style="${serif};margin:7px 0 14px;font-weight:normal;font-size:30px;line-height:36px;color:${blue}">${escape(headline)}</h1>
<p style="${copy};margin:0 0 13px">${program}:</p>
<table ${table} width="100%">${items.map((line,i)=>`<tr><td valign="middle" width="38" style="padding:7px 0"><img alt="" width="24" height="24" src="${img}/${icons[i%icons.length]}.png" style="display:block;border:0"></td>
<td class="note" align="left" style="${copy};padding:7px 0;line-height:22px">${escape(line)}</td></tr>`).join("")}</table>
</td></tr>
<tr><td class="gallery" align="center" bgcolor="${blue}" style="background-color:${blue};padding:29px 24px 32px">
<h2 style="${serif};font-size:28px;line-height:34px;font-weight:normal;color:${gold};margin:0 0 18px">Compartiremos con</h2>
${guestRow(0)}${guestRow(4)}
<div style="font:14px/20px Arial,sans-serif;color:#fae9c5;padding:3px 7px 18px">En vivo por YouTube &nbsp;·&nbsp; 30 de diciembre</div>
${cta}</td></tr>
<tr><td class="pad" align="left" style="padding:28px 40px 23px">${paragraphs(closing,true)}</td></tr>
<tr><td class="pad" style="${cell}">
<table ${table} width="100%" style="border-top:1px solid #e3d2af"><tr><td class="sig" width="93" style="padding:23px 0" valign="middle"><img src="${img}/marisa.jpg" width="76" class="sigpic" alt="" style="${photo};border-radius:50%;border:1px solid #dab675"></td>
<td style="font:15px/22px Arial,sans-serif;color:#193453;padding:16px 0" align="left">Con amor,<br><strong>${signature}</strong><br><i style="${serif};font-size:17px;color:#795113">${motto}</i></td></tr></table>
</td></tr>
<tr><td class="pad" align="center" bgcolor="#f3f6f9" style="background-color:#f3f6f9;border-top:1px solid #dee4ec;padding:20px 35px;font:12px/19px Arial,sans-serif;color:#50647a">Recibes este correo por tu suscripción al Gimnasio del Cerebro.<br>
<a target="_blank" href="${origin}/contacto" style="color:#22476b;text-decoration:underline">Contacto</a> &nbsp;·&nbsp; ${unsubscribe ? `<a href="${escape(unsubscribe)}" style="color:#22476b;text-decoration:underline">Dar de baja mi correo</a>`:"Dar de baja mi correo · Vista previa"}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return {subject,html,text};
}
