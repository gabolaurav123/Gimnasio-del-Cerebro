import { tag, type ReminderKind } from "../../../lib/celebration/event";
export type Person = {
  person: string;
  stage: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  relationship: string;
  account_mode: string;
  news: boolean;
  remind: boolean;
  created: string;
  source: string;
  campaign: string;
  medium: string;
  messages: Record<string, string>;
  reminder_history?: Partial<Record<ReminderKind, {
    status: string;
    due: string;
    updated: string;
    expires: string;
    provider: string | null;
    links: string | null;
  }>> | null;
  mail_history?: {
    status: string;
    updated: string;
    by: string | null;
    provider: string | null;
    links: string | null;
  }[] | null;
};

const statuses: Record<string, string> = {
  accepted: "Aceptado",
  processing: "Procesando",
  pending: "Pendiente",
  unknown: "Por revisar",
  failed: "Rechazado",
  skipped: "Excluido",
  expired: "Vencido",
};

export const mailStatus = (r: Person) => r.mail_history?.[0]?.status ?? r.messages.email;
export const mailLabel = (state: string) => statuses[state] || "—";
export const label = (r: Person, k: string) => mailLabel(k === "email" ? mailStatus(r) : r.messages[k]);
export const date = (r: Person) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" }).format(new Date(r.created));
export function download(list: Person[]) {
  const lines = [
    [
      "Fecha",
      "Nombre",
      "Correo",
      "WhatsApp",
      "País",
      "Relación",
      "Cuenta",
      "Novedades solicitadas",
      "Avisos por WhatsApp solicitados",
      "Correo de acceso",
      "Correo 1 hora antes",
      "Correo al inicio",
      "WhatsApp previo",
      "WhatsApp al inicio",
      "Origen",
      "Medio",
      "Campaña",
      "Etapa en el CRM",
      "Etiqueta",
    ],
    ...list.map((r) => [
      date(r),
      r.name,
      r.email,
      r.phone,
      r.country,
      r.relationship,
      r.account_mode || "Anterior",
      r.news ? "Sí" : "No",
      r.remind ? "Sí" : "No",
      label(r, "email"),
      label(r, "email-before"),
      label(r, "email-live"),
      label(r, "before"),
      label(r, "live"),
      r.source,
      r.medium,
      r.campaign,
      r.stage,
      tag,
    ]),
  ];
  const file = lines
    .map((row) =>
      row.map((v) => '"' + (/^[\s]*[=+@\-\t\r]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"').join(";"),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + file], { type: "text/csv;charset=utf-8" }));
  a.download = "GDC-Celebration-inscripciones.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
