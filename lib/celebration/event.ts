export const eventId = "GDC_CELEBRATION_2026";
export const tag = "GDC_CELEBRATION_CONFIRMADO";
export const base = "https://gimnasiodelcerebro.com/celebration2027";
export const channel = "https://www.youtube.com/@gimnasiodelcerebro";
export const startsAt = "2026-12-30T17:00:00Z";
export const endsAt = "2026-12-30T19:00:00Z";
export const start = Date.parse(startsAt);
export const end = Date.parse(endsAt);
export const title = "GDC Celebration 2026–2027";
export const motto = "Juntos hacia la Nueva Humanidad";
export const phase = (now: number) => (now < start ? "before" : now < end ? "live" : "after");
// Reminders are separate from the registration receipt and the optional WhatsApp templates.
export function reminderSchedule(starts = start, ends = end) {
  const minute = 60_000;
  return [
    { kind: "email-before", due: starts - 60 * minute, expires: starts - 45 * minute, label: "Una hora antes" },
    { kind: "email-live", due: starts, expires: Math.min(ends, starts + 20 * minute), label: "Al comenzar" },
  ] as const;
}
export type ReminderKind = ReturnType<typeof reminderSchedule>[number]["kind"];
export const isReminder = (kind: string): kind is ReminderKind =>
  kind === "email-before" || kind === "email-live";
export const relationships = [
  "Soy alumno actual",
  "Soy exalumno",
  "Soy neuroentrenador",
  "Soy Neuro Ascensor",
  "Participé de algún taller o entrenamiento",
  "Soy seguidor de Marisa Cardozo",
  "Me invitó uno de los participantes",
  "Es mi primer encuentro con el GDC",
  "Otra relación",
];
export const regions = [
  ["co", "Colombia", "America/Bogota"],
  ["ar", "Argentina", "America/Argentina/Buenos_Aires"],
  ["es", "España peninsular", "Europe/Madrid"],
  ["mx", "México central", "America/Mexico_City"],
  ["bo", "Bolivia", "America/La_Paz"],
  ["cl", "Santiago de Chile", "America/Santiago"],
  ["pe", "Perú", "America/Lima"],
  ["ca", "Vancouver", "America/Vancouver"],
  ["ca", "Toronto", "America/Toronto"],
] as const;
export function hour(zone: string, offset = 0) {
  return new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone === "America/Vancouver" ? "Etc/GMT+7" : zone,
  }).format(start + offset * 60_000);
}
export const program = [
  [0, "Apertura y presentación de Heydi"],
  [4, "Marisa Cardozo · Bienvenida y respiración consciente"],
  [11, "Soay · Meditación budista"],
  [20, "Dharmapa · Experiencia sonora"],
  [28, "Enrique y Ricardo · Homenaje al legado Schmedling"],
  [42, "Primer sorteo"],
  [46, "Krishna · Conexión con la esencia"],
  [53, "Barbs Pereyra · Música y canto"],
  [60, "Ama Cascales · Nueva Humanidad"],
  [68, "Salvador Esteban · Ciudad Cristal"],
  [75, "Carlos Sat Nam · Baño de gong"],
  [85, "Segundo sorteo"],
  [89, "Reconocimientos al equipo GDC"],
  [99, "Marisa Cardozo · La nueva misión del GDC para 2027"],
  [109, "Gran sorteo"],
  [113, "Himno, ceremonia colectiva y brindis"],
  [120, "Cierre"],
] as const;
export const invitation = [
  "¡Quiero invitarte a una celebración muy especial!",
  "Este 30 de diciembre, la Dra. Marisa Cardozo y sus amigos de diferentes lugares del mundo compartirán un encuentro de música, meditación, filosofía, conciencia, sorteos y gratitud.",
  "🌎 GDC CELEBRATION 2026–2027\nJuntos hacia la Nueva Humanidad.",
  "Participación gratuita por YouTube.",
  "Inscribite aquí\n" + base,
  "¡Celebremos juntos!",
].join("\n\n");
export const share = "https://wa.me/?text=" + encodeURIComponent(invitation);
export const calendar =
  "https://calendar.google.com/calendar/render?" +
  new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: "20261230T170000Z/20261230T190000Z",
    details: motto + " · Dra. Marisa Cardozo y amigos\n" + base + "/acceso",
    location: base + "/acceso",
  }).toString();
export function youtubeId(raw: string) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (/^(www\.|m\.)?youtube\.com$/.test(url.hostname)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
      else id = url.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)\/?$/)?.[1] || "";
    }
    return /^[\w-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}
export const watch = (video: string) => (video ? "https://www.youtube.com/watch?v=" + video : channel);
// Keep the original public recording reachable even when the settings store is offline.
export const recording = (video: string) => watch(video || "1To_R6Klm6s");
export const shareRecording = "https://wa.me/?text=" + encodeURIComponent(
  "Te comparto la grabación de " + title + ". Reviví el encuentro con la Dra. Marisa Cardozo y amigos.\n" + base,
);
export const stream = (id: string) => id ? "https://youtube.com/live/" + id + "?feature=share" : base + "/acceso";

// Accept Zoom meeting invitations only. Never forward arbitrary redirect links.
export function meetingLink(raw: string) {
  if (!/^https:\/\/(?:[a-z0-9-]+\.)?zoom\.us\/j\/\d{9,11}(?:\?pwd=[A-Za-z0-9._~-]{1,128})?$/i.test(raw))
    return "";
  return raw;
}
