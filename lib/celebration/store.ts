import { randomUUID } from "node:crypto";
import { getCountries } from "libphonenumber-js/max";
import { z } from "zod";
import { fingerprint, init, phoneNumber, type DB, type Tx } from "../campaigns/contacts";
import { DirectoryError, clean } from "../inbox/intake.mjs";
import { database } from "../inbox/site";
import { end, eventId, meetingLink, relationships, reminderSchedule, start, tag, youtubeId } from "./event";

const names = new Intl.DisplayNames(["es"], { type: "region" });
export const countries = getCountries()
  .map((c) => names.of(c) || c)
  .sort((a, b) => a.localeCompare(b, "es"));
const registration = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/\p{L}/u)
    .refine((n) => !/[<>\r\n]|https?:|www\.|@/i.test(n)),
  email: z.string().trim().max(180).email().toLowerCase(),
  phone: z.string().trim().max(30).default(""),
  country: z.string().refine((c) => countries.includes(c)),
  relationship: z.string().refine((r) => relationships.includes(r)),
  news: z.boolean().default(false),
  remind: z.boolean().default(false),
  website: z.literal("").optional(),
});
export function parseRegistration(input: Record<string, unknown>) {
  const parsed = registration.safeParse(input);
  if (!parsed.success) throw new DirectoryError("Revisá tu nombre, correo, país y relación con el Gimnasio.");
  const r = parsed.data;
  const phone = phoneNumber(r.phone, r.country);
  if (!phone && (r.phone || r.remind))
    throw new DirectoryError(
      "Para WhatsApp, ingresá un número válido con el código de país o desmarcá el recordatorio.",
    );
  const utm = (key: string) => clean(input[key], 80).replace(/[^\p{L}\d_ .-]/gu, "");
  return {
    ...r,
    name: clean(r.name, 100),
    phone,
    source: utm("source"),
    medium: utm("medium"),
    campaign: utm("campaign"),
  };
}
export type Media = { video: string; invitation: string };
export const settingsDefault = { video: "", invitation: "", zoom: "", before: "", live: "", language: "es" };
export type Settings = typeof settingsDefault;
const connections = new WeakMap<DB, Promise<unknown>>();
export async function prepare(sql: DB) {
  await init(sql);
  if (!connections.has(sql))
    connections.set(
      sql,
      sql
        .begin(async (tx) => {
          await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':celebration'))`;
          await tx`CREATE TABLE IF NOT EXISTS gdc_event_settings(
      event text PRIMARY KEY, settings jsonb NOT NULL, updated timestamptz NOT NULL DEFAULT now())`;
          await tx`CREATE TABLE IF NOT EXISTS gdc_registrations(
      id text PRIMARY KEY,event text NOT NULL, person text NOT NULL REFERENCES crm_directory(id) ON DELETE CASCADE,
      name text NOT NULL,email text NOT NULL,country text NOT NULL,phone text NOT NULL,
      relationship text NOT NULL,news boolean NOT NULL,remind boolean NOT NULL,
      source text NOT NULL,medium text NOT NULL,campaign text NOT NULL,created timestamptz NOT NULL DEFAULT now(),
      UNIQUE(event,email))`;
          await tx`ALTER TABLE gdc_registrations ADD COLUMN IF NOT EXISTS account_mode text NOT NULL DEFAULT ''`;
          await tx`CREATE INDEX IF NOT EXISTS gdc_person_idx ON gdc_registrations(person)`;
          await tx`CREATE TABLE IF NOT EXISTS gdc_event_messages(
      registration text REFERENCES gdc_registrations(id) ON DELETE CASCADE, kind text NOT NULL,
      due timestamptz NOT NULL, expires timestamptz NOT NULL, status text NOT NULL DEFAULT 'pending',
      updated timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(registration,kind))`;
          await tx`ALTER TABLE gdc_event_messages
            ADD COLUMN IF NOT EXISTS provider_id text,
            ADD COLUMN IF NOT EXISTS sent_links text,
            ADD COLUMN IF NOT EXISTS requested_by text`;
          await tx`CREATE INDEX IF NOT EXISTS gdc_due ON gdc_event_messages(due) WHERE status='pending'`;
          // Cover registrations that predate this feature. A restart must neither
          // overwrite a previous result nor create messages for a finished event.
          for (const { kind, due, expires } of reminderSchedule()) {
            if (Date.now() >= expires) continue;
            await tx`INSERT INTO gdc_event_messages(registration,kind,due,expires)
              SELECT id,${kind},${new Date(due)},${new Date(expires)} FROM gdc_registrations
              WHERE event=${eventId} AND created<${new Date(due)} AND now()<${new Date(expires)}::timestamptz
              ON CONFLICT (registration,kind) DO NOTHING`;
          }
        })
        .catch((e) => {
          connections.delete(sql);
          throw e;
        }),
    );
  await connections.get(sql);
}
export async function getSettings(sql: DB): Promise<Settings> {
  const [row] = await sql`SELECT settings FROM gdc_event_settings WHERE event=${eventId}`;
  return { ...settingsDefault, ...row?.settings };
}
export async function getMedia(): Promise<Media> {
  try {
    const sql = await database();
    await prepare(sql);
    const { video, invitation } = await getSettings(sql);
    return { video, invitation };
  } catch {
    return { video: "", invitation: "" };
  }
}
// Only expose the Zoom invitation to an enrolled account or the browser that just registered.
export async function participantMeeting(sql: DB, email: string, receipt: string, now: number) {
  if (now >= end || (!email && !receipt)) return "";
  await prepare(sql);
  const [record] = await sql`SELECT s.settings->>'zoom' AS meeting
    FROM gdc_event_settings s JOIN gdc_registrations r ON s.event=r.event
    WHERE s.event=${eventId} AND (r.id=${receipt} OR r.email=${email}) LIMIT 1`;
  return meetingLink(record?.meeting || "");
}
export async function saveSettings(sql: DB, body: Record<string, unknown>) {
  const link = (key: string) => {
    const url = clean(body[key], 500),
      id = youtubeId(url);
    if (url && !id) throw new DirectoryError("Usá el enlace de un video o un vivo de YouTube.");
    return id;
  };
  const before = clean(body.before, 100),
    live = clean(body.live, 100),
    language = clean(body.language, 10) || "es";
  if (
    !/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language) ||
    ![before, live].every((v) => !v || /^gdc_celebration_[a-z0-9_]+$/.test(v))
  )
    throw new DirectoryError("Revisá el idioma y los nombres de las plantillas GDC Celebration.");
  const zoom = body.zoom === undefined ? (await getSettings(sql)).zoom : clean(body.zoom, 500);
  if (zoom && !meetingLink(zoom)) throw new DirectoryError("Usá el enlace de la reunión de Zoom con su clave.");
  const settings = { video: link("video"), invitation: link("invitation"), zoom, before, live, language };
  await sql`INSERT INTO gdc_event_settings(event,settings) VALUES(${eventId},${sql.json(settings)})
    ON CONFLICT(event) DO UPDATE SET settings=excluded.settings,updated=now()`;
}
export async function captureContact(
  tx: Tx,
  r: { name: string; email: string; phone: string; country: string },
  channel: string,
  note: string,
): Promise<string> {
  const [existing] =
    await tx`SELECT * FROM crm_directory WHERE lower(trim(email))=${r.email} ORDER BY created,id LIMIT 1 FOR UPDATE`;
  const person = existing?.id || randomUUID();

  if (existing) {
    const channels = [...new Set([...existing.channels.split(", "), channel])].join(", ");
    const fixed = existing.manual.split(",");
    await tx`UPDATE crm_directory SET channels=${channels},
        phone=${existing.phone || (fixed.includes("phone") ? "" : r.phone)},
        country=${existing.country || (fixed.includes("country") ? "" : r.country)},
        name=${existing.name || (fixed.includes("name") ? "" : r.name)},
        notes=${existing.notes.includes(note) ? existing.notes : clean([existing.notes, note].filter(Boolean).join(" | "), 1500)},
        updated=now(),revision=revision+1 WHERE id=${person}`;
  } else {
    await tx`INSERT INTO crm_directory(id,name,email,phone,country,channels,notes)
        VALUES(${person},${r.name},${r.email},${r.phone},${r.country},${channel},${note})`;
  }
  return person;
}

export async function register(
  sql: DB,
  r: ReturnType<typeof parseRegistration>,
  now = Date.now(),
  enroll?: (tx: Tx, person: string) => Promise<string>,
) {
  if (now >= end) throw new DirectoryError("Este encuentro ya finalizó.", 410);
  await prepare(sql);
  // A registration, CRM identity, permissions and receipts commit together.
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    const [previous] =
      await tx`SELECT id,person,account_mode FROM gdc_registrations WHERE event=${eventId} AND email=${r.email}`;
    if (previous) {
      if (enroll) {
        const mode = await enroll(tx, previous.person);
        if (!previous.account_mode)
          await tx`UPDATE gdc_registrations SET account_mode=${mode} WHERE id=${previous.id}`;
      }
      return "";
    }
    const channel = "GDC Celebration";
    const person = await captureContact(tx, r, channel, tag + " · " + r.relationship);
    const mode = enroll ? await enroll(tx, person) : "";
    const id = randomUUID();
    await tx`INSERT INTO gdc_registrations(id,event,person,name,email,phone,country,relationship,news,remind,source,medium,campaign,account_mode)
      VALUES(${id},${eventId},${person},${r.name},${r.email},${r.phone},${r.country},${r.relationship},${r.news},${r.remind},${r.source},${r.medium},${r.campaign},${mode})`;
    for (const label of [tag, "GDC · " + r.relationship, ...(r.news ? ["Interés GDC 2027"] : [])]) {
      await tx`INSERT INTO crm_tags(person,tag) VALUES(${person},${label}) ON CONFLICT DO NOTHING`;
    }
    // A request for event reminders never grants WhatsApp marketing permission.
    if (r.news) {
      const target = fingerprint("email", r.email);
      await tx`INSERT INTO crm_consents(person,channel,target,evidence)
        SELECT ${person},'email',${target},'Formulario GDC Celebration · Novedades GDC 2027'
        WHERE NOT EXISTS(SELECT 1 FROM crm_suppressions WHERE target=${target})
        ON CONFLICT(person,channel) DO NOTHING`;
    }
    const queue = async (kind: string, due: number, expires: number) => {
      if (now < expires)
        await tx`INSERT INTO gdc_event_messages(registration,kind,due,expires)
        VALUES(${id},${kind},${new Date(due)},${new Date(expires)})`;
    };
    await queue("email", now, end);
    for (const { kind, due, expires } of reminderSchedule()) {
      // A late registration gets immediate access, never a past reminder as well.
      if (now < due) await queue(kind, due, expires);
    }
    if (r.remind && r.phone && now < start) {
      await queue("before", start - 3600000, start - 15 * 60000);
      await queue("live", start, start + 20 * 60000);
    }
    return id;
  });
}

// Recovery never enrolls an address, changes consent or issues a session/receipt.
// Keep the original confirmation intact. Each explicitly requested copy gets
// its own idempotency key and remains visible if the provider returns an error.
export async function requestLinks(sql: DB, target: { email: string } | { registration: string }, now = Date.now()):
  Promise<"absent" | "blocked" | "unavailable" | "pending" | "recent" | "limit" | "queued"> {
  if (now >= end) throw new DirectoryError("Este encuentro ya finalizó.", 410);
  await prepare(sql);
  const admin = "registration" in target;
  return sql.begin(async (tx) => {
    const [r] = await tx`SELECT r.id,r.email FROM gdc_registrations r
      WHERE r.event=${eventId} AND ${admin ? tx`r.id=${target.registration}` : tx`r.email=${target.email.trim().toLowerCase()}`}
      FOR UPDATE OF r`;
    if (!r) return "absent";
    const [blocked] = await tx`SELECT 1 FROM crm_suppressions WHERE target=${fingerprint("email",r.email)}`;
    if (blocked) return "blocked";
    const [links] = await tx`SELECT settings FROM gdc_event_settings WHERE event=${eventId}`;
    if (!links?.settings.video || !meetingLink(links.settings.zoom)) return "unavailable";
    const history = await tx`SELECT kind,status,updated,requested_by FROM gdc_event_messages
      WHERE registration=${r.id} AND (kind='email' OR kind LIKE 'email-copy-%') FOR UPDATE`;
    if (history.some(m => m.status === "pending" || m.status === "processing")) return "pending";
    if (history.some(m => now - new Date(m.updated).getTime() < 120000)) return "recent";
    const copies = history.filter(m => m.kind !== "email");
    const by = admin ? "admin" : "participant";
    if (copies.filter(m => m.requested_by === by).length >= 2) return "limit";
    await tx`INSERT INTO gdc_event_messages(registration,kind,due,expires,requested_by)
      VALUES(${r.id},${"email-copy-" + (copies.length+1)},${new Date(now)},${new Date(end)},${by})`;
    return "queued";
  });
}

/** One row per form submission, even if the CRM already knew the address or a notification is missing. */
export async function listRegistrations(sql: DB) {
  return sql`SELECT r.id,r.person,r.name,r.email,r.country,r.phone,r.relationship,r.account_mode,
    r.news,r.remind,r.created,r.source,r.medium,r.campaign,d.stage,
    (SELECT jsonb_agg(jsonb_build_object('status',m.status,'updated',m.updated,'by',m.requested_by,
      'provider',m.provider_id,'links',m.sent_links) ORDER BY m.kind DESC)
      FROM gdc_event_messages m WHERE m.registration=r.id AND (m.kind='email' OR m.kind LIKE 'email-copy-%')) AS mail_history,
    (SELECT jsonb_object_agg(m.kind,jsonb_build_object('status',m.status,'updated',m.updated,
      'provider',m.provider_id,'links',m.sent_links,'due',m.due,'expires',m.expires))
      FROM gdc_event_messages m WHERE m.registration=r.id AND m.kind IN ('email-before','email-live')) AS reminder_history,
    COALESCE((SELECT jsonb_object_agg(m.kind,m.status) FROM gdc_event_messages m
      WHERE m.registration=r.id),'{}'::jsonb) AS messages
    FROM gdc_registrations r JOIN crm_directory d ON d.id=r.person
    WHERE r.event=${eventId} ORDER BY r.created DESC,r.id`;
}

export async function registrationTotal() {
  const sql = await database();
  await prepare(sql);
  const [row] = await sql`SELECT count(*)::int AS total FROM gdc_registrations WHERE event=${eventId}`;
  return row.total as number;
}
