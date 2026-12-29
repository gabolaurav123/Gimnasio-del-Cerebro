import { createHash, randomUUID } from "node:crypto";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";
import type postgres from "postgres";
import { invitationDraft, invitationId } from "./celebration.mjs";
import { clean, DirectoryError, initDirectory, normalized } from "../inbox/intake.mjs";

export type Channel = "email" | "whatsapp";
export type DB = postgres.Sql;
export type Tx = postgres.TransactionSql;
export type Person = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  channels: string;
  stage: string;
  tags: string;
  zoho: string | null;
  revision: number;
};
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const names = new Intl.DisplayNames(["es"], { type: "region" });
const regions = new Map<string, CountryCode>();
for (const code of getCountries()) {
  regions.set(fold(names.of(code) || code), code);
  regions.set(code.toLowerCase(), code);
}
for (const alias of ["usa", "eeuu", "ee. uu.", "estados unidos de america"]) regions.set(alias, "US");
const countryCode = (s: string) => regions.get(fold(s));
export function phoneNumber(raw: string, place: string) {
  if (!/^\+?[\d ().-]{7,30}$/.test(raw)) return "";
  const digits = raw.replace(/\D/g, "");
  const region = countryCode(place);
  const explicit = raw.startsWith("+") || digits.startsWith("00");
  const full = parsePhoneNumberFromString("+" + digits.replace(/^00/, ""));
  if (explicit) return full?.isValid() ? full.number : "";
  if (!region) return digits.length >= 11 && full?.isValid() ? full.number : "";
  const local = parsePhoneNumberFromString(digits, region);
  const international =
    full?.isValid() && full.countryCallingCode === getCountryCallingCode(region) ? full.number : "";
  const national =
    local?.isValid() && local.countryCallingCode === getCountryCallingCode(region) ? local.number : "";
  if (international && national && international !== national) return "";
  // Zoho often omits the plus on international numbers of people living abroad.
  return international || national || (digits.length >= 11 && full?.isValid() ? full.number : "");
}
export function address(p: Pick<Person, "email" | "phone" | "country">, channel: Channel) {
  if (channel === "whatsapp") return phoneNumber(p.phone, p.country);
  const email = p.email.trim().toLowerCase();
  return /^[^\s<>,;:"\\()[\]@]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ? email : "";
}

// Preserve the original field so a human can correct it. Never guess a different recipient.
export function needsEmailReview(value:string) {
  const email=value.trim().toLowerCase();
  const [local,domain]=email.split("@");
  return !local || !domain || email.length>254 || local.length>64 ||
    !/^[a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) ||
    email.includes("..") || local.startsWith(".") || local.endsWith(".") ||
    domain.split(".").some(part=>part.length>63 || part.startsWith("-") || part.endsWith("-")) ||
    /(?:^|\.)(?:invalid|test|localhost|example|example\.(?:com|org|net)|resend\.dev|comi|comn|con|comm|cim|c0m|ocm|cpm|vom)$/.test(domain) ||
    /^(?:abuse|spam|test|no-?reply|postmaster|mailer-daemon|unsubscribe|webmaster|root)$/.test(local);
}
// Compare alternate international representations without changing the dialled number.
export const phoneIdentity = (s: string) =>
  s.replace(/^\+549(?=\d{10}$)/, "+54").replace(/^\+521(?=\d{10}$)/, "+52");
export const fingerprint = (channel: Channel, to: string) =>
  hash(channel + "/" + (channel === "whatsapp" ? phoneIdentity(to) : to));
export function readChannel(input: unknown): Channel {
  if (input === "email" || input === "whatsapp") return input;
  throw new DirectoryError("Selecciona correo o WhatsApp.");
}
const connected = new WeakMap<DB, Promise<unknown>>();
export async function init(sql: DB) {
  await initDirectory(sql);
  if (!connected.has(sql))
    connected.set(
      sql,
      sql
        .begin(async (tx) => {
          await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':campaigns'))`;
          await tx`CREATE TABLE IF NOT EXISTS crm_imports(
      person text PRIMARY KEY REFERENCES crm_directory(id) ON DELETE CASCADE,
      zoho text UNIQUE NOT NULL, tags text NOT NULL, added timestamptz DEFAULT now())`;
          await tx`CREATE TABLE IF NOT EXISTS crm_consents(
      person text REFERENCES crm_directory(id) ON DELETE CASCADE, channel text NOT NULL,
      target text NOT NULL, evidence text NOT NULL, added timestamptz DEFAULT now(), PRIMARY KEY(person,channel))`;
          await tx`CREATE TABLE IF NOT EXISTS crm_suppressions(
      target text PRIMARY KEY, channel text NOT NULL, reason text NOT NULL, added timestamptz DEFAULT now())`;
          await tx`CREATE TABLE IF NOT EXISTS crm_tags(
      person text REFERENCES crm_directory(id) ON DELETE CASCADE, tag text NOT NULL, PRIMARY KEY(person,tag))`;
          await tx`CREATE TABLE IF NOT EXISTS crm_mail_config(
      key text PRIMARY KEY, vault text NOT NULL, updated timestamptz DEFAULT now())`;
          await tx`CREATE TABLE IF NOT EXISTS crm_campaigns(
      id text PRIMARY KEY, spec text NOT NULL, status text NOT NULL DEFAULT 'draft', created timestamptz DEFAULT now(),
      updated timestamptz DEFAULT now(), sender text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '', revision integer NOT NULL DEFAULT 1)`;
          await tx`CREATE TABLE IF NOT EXISTS crm_outbox(
      id text PRIMARY KEY, campaign text NOT NULL REFERENCES crm_campaigns(id) ON DELETE CASCADE,
      person text REFERENCES crm_directory(id) ON DELETE SET NULL, target text NOT NULL, revision int NOT NULL,
      status text NOT NULL DEFAULT 'pending', updated timestamptz DEFAULT now(), provider text NOT NULL DEFAULT '',
      UNIQUE(campaign,target))`;
          await tx`CREATE INDEX IF NOT EXISTS crm_outbox_queue ON crm_outbox(campaign,status)`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS resume_after timestamptz`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS broadcast_id text`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS report_at timestamptz`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS report_delivered int`;
          await tx`ALTER TABLE crm_outbox ADD COLUMN IF NOT EXISTS bounce_kind text`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS prepared_count int NOT NULL DEFAULT 0`;
          await tx`ALTER TABLE crm_campaigns ADD COLUMN IF NOT EXISTS lease_until timestamptz`;
          await tx`CREATE UNIQUE INDEX IF NOT EXISTS crm_broadcast_once ON crm_campaigns(broadcast_id) WHERE broadcast_id IS NOT NULL`;
          await tx`CREATE INDEX IF NOT EXISTS crm_outbox_delivery ON crm_outbox(target,campaign) WHERE status NOT IN ('skipped','failed')`;
          await tx`INSERT INTO crm_campaigns (id,spec,status)
            VALUES (${invitationId},${JSON.stringify(invitationDraft)},'draft')
            ON CONFLICT (id) DO NOTHING`;
          await tx`CREATE TABLE IF NOT EXISTS crm_mail_usage (
            day date PRIMARY KEY, used integer NOT NULL DEFAULT 0, last_probe timestamptz)`;
          const [legacy] =
            await tx`SELECT to_regclass('whatsapp_messages') AS messages,to_regclass('whatsapp_conversations') AS chats`;
          if (legacy?.messages && legacy.chats) {
            const previous =
              await tx`SELECT DISTINCT c.phone_number FROM whatsapp_messages m JOIN whatsapp_conversations c ON c.id=m.conversation_id
        WHERE m.direction='INBOUND' AND (lower(trim(m.content)) ~ '^(baja|stop|salir|unsubscribe|cancelar|darme de baja)[.! ]*$'
          OR lower(m.content) ~ '(no me escriban|cancelar (los )?mensajes|no quiero recibir (más |mas )?(mensajes|promociones))')`;
            for (const item of previous) {
              const num = String(item.phone_number || "").replace(/\D/g, "");
              if (/^\d{7,15}$/.test(num))
                await tx`INSERT INTO crm_suppressions(target,channel,reason)
          VALUES(${fingerprint("whatsapp", "+" + num)},'whatsapp','Baja anterior por WhatsApp') ON CONFLICT DO NOTHING`;
            }
          }
        })
        .catch((e) => {
          connected.delete(sql);
          throw e;
        }),
    );
  await connected.get(sql);
}
export async function block(sql: DB, channel: Channel, to: string, reason: string) {
  if (!to) return;
  await init(sql);
  await sql`INSERT INTO crm_suppressions(target,channel,reason) VALUES(${fingerprint(channel, to)},${channel},${reason}) ON CONFLICT DO NOTHING`;
}
export function isStop(text: string) {
  return /^(?:baja|stop|salir|cancelar|unsubscribe|darme de baja|no quiero recibir (?:mas )?(?:mensajes|promociones)|no me escriban|dejar de recibir(?: mensajes)?|cancelar (?:los )?mensajes)(?: por favor)?[.! ]*$/.test(
    fold(text),
  );
}
export async function audience(sql: DB | Tx) {
  const people = await sql<
    Person[]
  >`SELECT d.id,d.name,d.email,d.phone,d.country,d.channels,d.stage,d.revision,i.zoho,concat_ws('|',nullif(i.tags,''),(SELECT string_agg(t.tag,'|' ORDER BY t.tag) FROM crm_tags t WHERE t.person=d.id)) AS tags
    FROM crm_directory d LEFT JOIN crm_imports i ON d.id=i.person ORDER BY d.id`;
  const permissions = new Map(
    (await sql`SELECT * FROM crm_consents`).map((r) => [r.person + "/" + r.channel, r.target]),
  );
  const blocks = new Map((await sql`SELECT target,reason FROM crm_suppressions`).map((r) => [r.target,r.reason]));
  const counts = new Map<string, number>();
  const emailNames = new Map<string, Set<string>>(),
    allowed = new Map<string, number>();
  const rows = people.map((p) => {
    const email = address(p, "email"),
      whatsapp = address(p, "whatsapp");
    for (const v of [email, phoneIdentity(whatsapp)]) if (v) counts.set(v, (counts.get(v) || 0) + 1);
    if (email) {
      if (!emailNames.has(email)) emailNames.set(email, new Set());
      emailNames.get(email)?.add(fold(p.name) || p.id);
      if (permissions.get(p.id + "/email") === fingerprint("email", email))
        allowed.set(email, (allowed.get(email) || 0) + 1);
    }
    return { ...p, email, whatsapp };
  });
  return rows.map((p) => {
    function status(c: Channel) {
      const to = p[c],
        key = fingerprint(c, to);
      if (!to) return c === "whatsapp" && p.phone ? "Revisar número" : "Sin dato";
      if (blocks.has(key)) return blocks.get(key)==="Rebote permanente" ? "Rebote permanente" : "Baja";
      if (c==="email" && needsEmailReview(to)) return "Revisar correo";
      if (
        (counts.get(c === "whatsapp" ? phoneIdentity(to) : to) || 0) > 1 &&
        !(
          c === "email" &&
          emailNames.get(to)?.size === 1 &&
          allowed.get(to) === 1 &&
          permissions.get(p.id + "/email") === key
        )
      )
        return "Compartido";
      if (permissions.get(p.id + "/" + c) !== key) return "Sin permiso";
      return "Disponible";
    }
    return { ...p, zoho: !!p.zoho, mailState: status("email"), waState: status("whatsapp") };
  });
}
export type Contact = Awaited<ReturnType<typeof audience>>[number];
export async function permission(sql: DB, data: Record<string, unknown>) {
  const c = readChannel(data.channel),
    note = clean(data.evidence, 180);
  await sql.begin(async (tx) => {
    const [row] = await tx<Person[]>`SELECT * FROM crm_directory WHERE id=${clean(data.id)} FOR UPDATE`;
    if (!row || row.revision !== data.revision)
      throw new DirectoryError("La ficha cambió. Actualiza la lista.", 409);
    const to = address(row, c),
      key = fingerprint(c, to);
    if (!to) throw new DirectoryError("Primero corrige los datos de la ficha.");
    if (data.mode === "block") {
      await tx`INSERT INTO crm_suppressions(target,channel,reason) VALUES(${key},${c},'Baja en panel') ON CONFLICT DO NOTHING`;
    } else if (data.mode === "grant" && note.length >= 6) {
      if ((await tx`SELECT 1 FROM crm_suppressions WHERE target=${key}`).length)
        throw new DirectoryError("El destino está bloqueado por una baja o un rebote permanente.");
      await tx`INSERT INTO crm_consents(person,channel,target,evidence) VALUES(${row.id},${c},${key},${note})
        ON CONFLICT(person,channel) DO UPDATE SET target=excluded.target,evidence=excluded.evidence,added=now()`;
    } else throw new DirectoryError("Indica cómo y cuándo se autorizó el canal.");
  });
}
const labels: Record<string, string> = {
  D: "Origen",
  Z: "Historial",
  AB: "Asesor",
  AD: "Talleres",
  AE: "Algoritmos pedagógicos",
  AF: "Neurotraumas",
  AG: "Neurofitness Active",
  AH: "Maestría / Neurotrainer",
  AI: "Brain Full Training",
  AJ: "Neuroconstelaciones",
  AK: "Formulario",
  AO: "Tipo",
  AP: "Prácticas NFA",
};
const falseFlag = (v: string) => /^(false|0|no|falso)$/i.test(v);
export function prepare(raw: Record<string, string>) {
  const field = (key: string) => clean(raw[key], 300);
  const id = field("A");
  if (!/^zcrm_\d{5,40}$/.test(id) || !field("O") || !field("AQ"))
    throw new DirectoryError("Falta el ID de Zoho o una columna de bajas. Revisa el Excel.");
  const mailOut = !falseFlag(field("O")) || !!field("R") || !!field("S");
  const waOut = !falseFlag(field("AQ"));
  const review = ["AL", "U", "AC", "review"].some((k) => !!field(k) && !falseFlag(field(k)));
  const region = countryCode(field("AA"));
  const country = (region && names.of(region)) || field("AA");
  const phone = phoneNumber(field("H"), country);
  const tags: string[] = [],
    notes: string[] = [];
  for (const [k, label] of Object.entries(labels)) {
    const v = field(k);
    if (!v || /^(?:no realizado|false|ninguno|no)$/i.test(v)) continue;
    notes.push(label + " · " + v);
    if (["AD", "AE", "AF", "AG", "AH", "AI", "AJ", "AP"].includes(k)) tags.push(label);
  }
  if (review) notes.unshift("Verificar datos antes de contactar");
  if (mailOut) notes.unshift("Baja de correo en Zoho" + (field("S") ? " · " + field("S") : ""));
  if (waOut) notes.unshift("Baja de WhatsApp en Zoho");
  if (!phone && field("H")) notes.unshift("Revisar teléfono · " + field("H"));
  const data = normalized({
    name: field("M") || field("E") + " " + field("F"),
    email: field("G"),
    phone: phone || field("H"),
    country,
    notes: notes.join(" | "),
  });
  if (!data.name && !data.email && !data.phone)
    throw new DirectoryError("Se encontró una fila sin datos de contacto.");
  return { ...data, zoho: hash("zoho/" + id), tags: tags.join("|"), mailOut, waOut, review };
}
type Old = Person & { manual: string; notes: string };
function indexBy<T>(rows: T[], get: (r: T) => string) {
  const map = new Map<string, T | null>();
  for (const row of rows) {
    const v = get(row);
    if (v) map.set(v, map.has(v) ? null : row);
  }
  return map;
}
export async function importZoho(sql: DB, input: Record<string, unknown>) {
  const raw = input.rows;
  if (!Array.isArray(raw) || !raw.length || raw.length > 5000 || raw.some((r) => !r || typeof r !== "object"))
    throw new DirectoryError("Usa un archivo de 1 a 5.000 filas.");
  const rows = raw.map(prepare);
  if (new Set(rows.map((r) => r.zoho)).size !== rows.length)
    throw new DirectoryError("Hay identificadores de Zoho repetidos en el archivo.");
  const emailOK = input.email === true,
    waOK = input.whatsapp === true;
  return await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    const old = await tx<
      Old[]
    >`SELECT d.*,i.zoho,i.tags FROM crm_directory d LEFT JOIN crm_imports i ON i.person=d.id ORDER BY d.id FOR UPDATE OF d`;
    const byId = indexBy(old, (r) => r.zoho || "");
    const byEmail = indexBy(old, (r) => address(r, "email")),
      byPhone = indexBy(old, (r) => phoneIdentity(address(r, "whatsapp")));
    const byPair = indexBy(old, (r) => address(r, "email") + "/" + phoneIdentity(address(r, "whatsapp")));
    const uniquePhones = indexBy(rows, (r) => phoneIdentity(address(r, "whatsapp"))),
      uniqueEmails = indexBy(rows, (r) => address(r, "email"));
    const touched = new Set<string>();
    const contacts = [],
      imports = [],
      grants = [],
      blocks = [],
      held: string[] = [];
    let created = 0,
      matched = 0,
      repeated = 0;
    for (const r of rows) {
      const phone = address(r, "whatsapp"),
        email = address(r, "email");
      const prior = byId.get(r.zoho);
      const mailMatch =
        uniqueEmails.get(email) &&
        ((phone && byPair.get(email + "/" + phoneIdentity(phone))) || byEmail.get(email));
      const phoneMatch = uniquePhones.get(phoneIdentity(phone)) && byPhone.get(phoneIdentity(phone));
      const possible = mailMatch || phoneMatch;
      const person =
        prior ||
        (possible &&
        !possible.zoho &&
        !touched.has(possible.id) &&
        (!possible.email || !email || address(possible, "email") === email) &&
        (!possible.phone || !phone || phoneIdentity(address(possible, "whatsapp")) === phoneIdentity(phone)) &&
        (mailMatch || !possible.name || fold(possible.name) === fold(r.name))
          ? possible
          : null);
      const id = person?.id || randomUUID();
      touched.add(id);
      if (prior) repeated++;
      else if (person) matched++;
      else created++;
      const fill = (k: "email" | "phone" | "name" | "country") =>
        person && (person[k] || person.manual.split(",").includes(k)) ? person[k] : r[k];
      const alt = person && r.name && fold(r.name) !== fold(person.name) ? "Nombre en Zoho · " + r.name : "";
      const contact = {
        id,
        name: fill("name"),
        email: fill("email"),
        phone: fill("phone"),
        country: fill("country"),
        notes: clean(
          [
            person?.notes,
            prior || person?.manual.split(",").includes("notes") ? "" : [alt, r.notes].filter(Boolean).join(" | "),
          ]
            .filter(Boolean)
            .join(" | "),
          1500,
        ),
        channels: [...new Set([...(person?.channels.split(", ") || []), "Zoho"])].join(", "),
      };
      if (!prior) {
        contacts.push(contact);
        imports.push({ person: id, zoho: r.zoho, tags: r.tags });
      }
      if (r.review || r.mailOut || r.waOut) held.push(id);
      for (const channel of ["email", "whatsapp"] as const) {
        const to = channel === "email" ? email : phone;
        if (!to) continue;
        const target = fingerprint(channel, to);
        if (channel === "email" ? r.mailOut : r.waOut) blocks.push({ target, channel, reason: "Baja de Zoho" });
        if (
          !r.mailOut &&
          !r.waOut &&
          !r.review &&
          (channel === "email" ? emailOK : waOK) &&
          target === fingerprint(channel, address(prior || contact, channel))
        )
          grants.push({
            person: id,
            channel,
            target,
            evidence: "Zoho · autorización confirmada por administración",
          });
      }
    }
    const digest = hash(JSON.stringify([rows, emailOK, waOK, old.map((r) => [r.id, r.revision, r.zoho])]));
    const report = {
      total: rows.length,
      created,
      matched,
      repeated,
      mailOut: rows.filter((r) => r.mailOut).length,
      waOut: rows.filter((r) => r.waOut).length,
      review: rows.filter((r) => r.review).length,
      digest,
    };
    if (input.action === "preview") return report;
    if (input.action !== "import" || input.digest !== digest)
      throw new DirectoryError("Los datos cambiaron. Revisa la vista previa de nuevo.", 409);
    for (let i = 0; i < contacts.length; i += 200) {
      await tx`INSERT INTO crm_directory ${tx(contacts.slice(i, i + 200), "id", "name", "email", "phone", "country", "notes", "channels")}
        ON CONFLICT (id) DO UPDATE SET name=excluded.name,email=excluded.email,phone=excluded.phone,country=excluded.country,
          notes=excluded.notes,channels=excluded.channels,revision=crm_directory.revision+1,updated=now()`;
      await tx`INSERT INTO crm_imports ${tx(imports.slice(i, i + 200), "person", "zoho", "tags")}`;
    }
    if (held.length)
      await tx`DELETE FROM crm_consents WHERE person IN ${tx(held)} AND evidence='Zoho · autorización confirmada por administración'`;
    for (let i = 0; i < grants.length; i += 400)
      await tx`INSERT INTO crm_consents ${tx(grants.slice(i, i + 400), "person", "channel", "target", "evidence")} ON CONFLICT DO NOTHING`;
    for (let i = 0; i < blocks.length; i += 400)
      await tx`INSERT INTO crm_suppressions ${tx(blocks.slice(i, i + 400), "target", "channel", "reason")} ON CONFLICT DO NOTHING`;
    const list = (await audience(tx)).filter((r) => touched.has(r.id));
    if (list.length !== rows.length)
      throw new DirectoryError("No se pudieron verificar todas las filas. Se revirtió la importación.", 409);
    return {
      ...report,
      email: list.filter((r) => r.mailState === "Disponible").length,
      whatsapp: list.filter((r) => r.waState === "Disponible").length,
    };
  });
}
