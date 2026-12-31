import { calendar, base, hour, title, motto, meetingLink, start, stream, type ReminderKind } from "./event";

export function reminder(kind: ReminderKind, name: string, email: string, video: string, meeting = "") {
  const live = kind === "email-live";
  const first = name.trim().split(/\s+/)[0];
  const day = new Intl.DateTimeFormat("es-AR", {
    weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota",
  }).format(start);
  const when = day + " · " + hour("America/Bogota") + " Colombia · " +
    hour("America/Argentina/Buenos_Aires") + " Argentina · " + hour("Europe/Madrid") + " España peninsular";
  const heading = live ? "¡Ya estamos en vivo!" : "¡Nos encontramos en una hora!";
  const intro = live
    ? "La Dra. Marisa Cardozo y sus invitados ya te esperan. Sumate ahora para compartir la celebración."
    : "Recordá que hoy nos encontramos con la Dra. Marisa Cardozo y amigos. Te dejamos los accesos a mano para cuando empiece la celebración.";
  const zoom = meetingLink(meeting);
  const buttons = [
    ...(video ? [["Ver en YouTube", stream(video)]] : []),
    ...(zoom ? [["Entrar por Zoom", zoom]] : []),
  ];
  const note = zoom ? "El enlace de Zoom es de uso personal. Guardalo para vos." : "";
  const access = base + "/acceso";
  const greeting = first ? "¡Hola, " + first + "!" : "¡Hola!";
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const signature = "Dra. Marisa Cardozo y equipo del Gimnasio del Cerebro";
  return {
    subject: live ? title + " · Ya estamos en vivo" : title + " · Empezamos en una hora",
    to: [email],
    text: [title, heading, greeting, intro, when, ...buttons.flat(), note,
      "Acceso al encuentro", access, signature].filter(Boolean).join("\n\n"),
    html: `<!doctype html><html lang="es"><body style="margin:0;background:#f8f5ed;padding:16px">
      <div style="max-width:580px;margin:auto;background:#fff;color:#10243c;font:16px/1.55 Arial,sans-serif">
        <div style="background:#10243c;padding:26px;color:#f8f5ed">
          <strong style="color:#efcf8b">${title}</strong>
          <h1 style="margin:10px 0;font:30px Georgia,serif">${heading}</h1>
          <em>${motto}</em>
        </div>
        <div style="padding:24px">
          <p style="margin-top:0">${escape(greeting)}</p><p>${intro}</p>
          <p style="font-size:15px;font-weight:bold">${when}</p>
          ${buttons.map(([label, href], i) => `<a style="display:block;margin:12px 0;padding:13px 18px;border-radius:24px;text-align:center;font-weight:bold;text-decoration:none;${i ? "color:#10243c;background:#f4d593" : "color:#fff;background:#10243c"}" href="${escape(href)}">${label}</a>`).join("")}
          ${note ? `<p style="font-size:13px">${note}</p>` : ""}
          <p><a style="color:#174f86" href="${access}">Abrir la página de acceso</a></p>
          <p style="font-size:14px">${signature}</p>
        </div>
      </div></body></html>`,
  };
}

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
