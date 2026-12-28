import { base, title, motto } from "../../../lib/celebration/event";
export function GET() {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gimnasio del Cerebro//GDC Celebration//ES",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:gdc-celebration-2026@gimnasiodelcerebro.com",
    "DTSTAMP:20261228T000000Z",
    "DTSTART:20261230T170000Z",
    "DTEND:20261230T190000Z",
    "SUMMARY:" + title,
    "DESCRIPTION:" + motto + "\\nDra. Marisa Cardozo y amigos",
    "LOCATION:" + base + "/acceso",
    "URL:" + base + "/acceso",
    ...["-PT1H", "PT0M"].flatMap((t) => [
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:" + t,
      "DESCRIPTION:GDC Celebration en YouTube",
      "END:VALARM",
    ]),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="GDC-Celebration-2026.ics"',
    },
  });
}
