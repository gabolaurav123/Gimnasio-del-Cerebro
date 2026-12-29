import { calendar, base, title, motto, meetingLink, stream } from "./event";
export function confirmation(name: string, email: string, video: string, meeting = "") {
  const first = name.trim().split(/\s/)[0] || "";
  const greeting = "¡Hola, " + first + "!";
  const subject = "¡Tu participación está confirmada! " + title;
  const paragraphs = [
    greeting,
    "¡Qué alegría saber que vas a acompañarnos!",
    "Ya sos parte de nuestra celebración internacional " + title + ". " + motto + ".",
    "Miércoles 30 de diciembre de 2026 · Duración de dos horas",
    "Colombia 12:00 del mediodía · Argentina 14:00 · España peninsular 18:00 · México central 11:00 · Bolivia 13:00",
  ];
  const invite = video ? "Acceder al evento en YouTube" : "Guardar el acceso al evento";
  const url = stream(video);
  const zoom = meetingLink(meeting);
  const privateNote = "Podés elegir YouTube o Zoom. Guardá el enlace de Zoom para tu uso personal.";
  const closing = [
    video
      ? "Activá el recordatorio de YouTube para no perderte este encuentro."
      : "En esta página encontrarás la transmisión cuando se publique el enlace de YouTube.",
    "Te invitamos a preparar una copa con tu bebida preferida, un espacio cómodo y muchas ganas de compartir.",
    "En tu cuenta del GDC podés revisar tus datos y crear una contraseña si elegiste el registro automático.",
    "Gracias por permitirnos celebrar juntos.",
    "Con todo cariño,",
    "Dra. Marisa Cardozo y amigos · Gimnasio del Cerebro",
  ];
  const p = (value: string) =>
    '<p style="margin:0 0 14px">' +
    value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
    "</p>";
  return {
    subject,
    to: [email],
    text: [
      ...paragraphs,
      invite,
      url,
      ...(zoom ? ["Entrar por Zoom", zoom, privateNote] : []),
      "Acceso y horarios del encuentro", base + "/acceso",
      "Agregar al calendario",
      calendar,
      ...closing,
      "Mi cuenta",
      "https://gimnasiodelcerebro.com/mi-cuenta/perfil",
    ].join("\n\n"),
    html:
      '<!doctype html><html lang="es"><body style="background:#f8f5ed;margin:0;padding:18px"><div style="max-width:580px;margin:auto;background:white;color:#10243c;font:16px/1.6 Arial,sans-serif"><img width="580" style="width:100%;height:auto;display:block" src="https://gimnasiodelcerebro.com/celebration/celebration-2027.jpg" alt="' +
      title +
      '"><div style="padding:26px"><h1 style="font:30px Georgia,serif">¡Tu participación está confirmada!</h1>' +
      paragraphs.map(p).join("") +
      '<p style="margin:24px 0"><a style="display:inline-block;border-radius:28px;padding:14px 22px;background:#10243c;color:#ffe2a9;text-decoration:none" href="' +
      url +
      '">' +
      invite +
      "</a></p>" +
      (zoom ? '<p style="margin:0 0 18px"><a href="' + zoom +
        '" style="display:inline-block;border-radius:28px;padding:14px 22px;background:#f4d593;color:#10243c;text-decoration:none;font-weight:bold">Entrar por Zoom</a></p>' +
        p(privateNote) : "") +
      '<p><a href="' + base + '/acceso">Acceso y horarios del encuentro</a></p>' +
      '<p><a href="' +
      calendar.replaceAll("&", "&amp;") +
      '">Agregar a mi calendario</a> &nbsp; · &nbsp; <a href="https://gimnasiodelcerebro.com/mi-cuenta/perfil">Mi perfil y contraseña</a></p>' +
      closing.map(p).join("") +
      "</div></div></body></html>",
  };
}
