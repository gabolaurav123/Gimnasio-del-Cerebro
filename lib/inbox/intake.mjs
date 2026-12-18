import { createHash, randomUUID } from "node:crypto";

export const clean = (value, limit = 140) => typeof value === "string"
  ? value.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim().slice(0, limit) : "";
const fold = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const regions = new Map();
const spanish = new Intl.DisplayNames(["es"], { type: "region" });
const english = new Intl.DisplayNames(["en"], { type: "region" });
for (const a of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") for (const b of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  const id = a+b, label = spanish.of(id);
  if (!label || label === id) continue;
  for (const key of [id, label, english.of(id)]) if (key) regions.set(fold(key), label);
}
for (const key of ["usa", "eeuu", "ee. uu.", "estados unidos de america"]) regions.set(key, "Estados Unidos");
function country(value, explicit = false) {
  const label = clean(value, 70).replace(/[.!?]+$/, "");
  return label && (explicit || label.length > 2) ? regions.get(fold(label)) || "" : "";
}
const digits = s => clean(s).replace(/\D/g, "");
export const validPhone = s => /^\+?\d[\d ()-]{5,28}\d$/.test(s) && /^\d{7,15}$/.test(digits(s));
export const validEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const hash = s => createHash("sha256").update(s).digest("hex");
export const sourceKey = (channel, key) => hash(channel + "/" + key);
export const senderPhone = (...ids) => ids.find(id => /^\d{7,15}(?::\d+)?@s\.whatsapp\.net$/.test(id))?.split(/[:@]/)[0] || "";

export function fromMessage(text, profile = "", from = "") {
  const raw = String(text || "").slice(0, 12000);
  const email = raw.match(/[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}/u)?.[0]?.toLowerCase() || "";
  const candidate = raw.match(/(?:tel[eé]fono|tel\.?|celular|m[oó]vil|contacto|whats?app|n[uú]mero)(?: de contacto)?(?: es)?[\s:#-]*(\+?\d[\d ()-]{5,28}\d)/i)?.[1]
    || raw.match(/(?:^|\s)(\+\d[\d ()-]{5,28}\d)(?:\s|[.,;]|$)/)?.[1] || raw.trim();
  const phone = validPhone(candidate) ? candidate : validPhone(from) ? from : "";
  const place = raw.match(/(?:pa[ií]s(?: de residencia)?|soy de|soy [\p{L} '-]{2,45} de|vivo en|desde|resido en|escribo de)(?: es)?[\s:=-]+([^\n,;.!?]{2,65})/iu)?.[1] || "";
  const words = place.trim().split(/\s+/);
  let location = country(raw.trim());
  for (let i = Math.min(words.length, 6); i > 0 && !location; i--) location = country(words.slice(0, i).join(" "), /pa[ií]s/i.test(raw));
  const declared = raw.match(/(?:\bme llamo\b|\bmi nombre es\b|\bnombre(?: completo)?\s*[:=])\s+([\p{L}'-]+(?: [\p{L}'-]+){0,5})/iu)?.[1];
  const intro = raw.match(/\b[Ss]oy\s+([A-ZÁÉÍÓÚÑ][\p{L}'-]+(?: [A-ZÁÉÍÓÚÑ][\p{L}'-]+){0,3})\b/u)?.[1];
  const name = (declared || (intro && !/^(?:De|Del|El|La|Un|Una|Cliente|Paciente|Estudiante|Interesado|Interesada|Mayor|Menor)\b/i.test(intro) ? intro : ""))?.split(/\s+(?:y|de(?:sde)?|mi|vivo|soy|correo|tel[eé]fono|quiero|me|tengo|busco|necesito|pa[ií]s|celular)(?:\b|[:= ])/i)[0];
  const info = [];
  for (const item of raw.matchAll(/(?:^|[\n;,])\s*(empresa|ciudad|inter[eé]s|curso|profesi[oó]n)\s*[:=]\s*([^;\n,]{1,100})/gi)) info.push(clean(item[1]) + " · " + clean(item[2]));
  if (validPhone(from) && digits(phone) !== digits(from)) info.push("WhatsApp · " + from);
  return { name: clean(name || profile), email, phone, country: location, notes: info.join(" · "), explicitPhone: validPhone(candidate) ? candidate : '', declaredName: Boolean(name) };
}

export function fromForm(fields) {
  const map = Object.fromEntries(fields.map(f => [fold(clean(f.name)).replace(/\s+/g, "_"), clean(f.values?.[0], 250)]));
  const name = map.full_name || map.nombre_completo || map.nombre || [map.first_name, map.last_name].filter(Boolean).join(" ");
  const region = map.country || map.pais || map.country_code;
  return { name, email: map.email || map.correo || map.work_email, phone: map.phone_number || map.telefono || map.phone || map.whatsapp,
    country: country(region, true) || region, notes: [map.city || map.ciudad, map.company_name || map.empresa, map.interes || map.curso].filter(Boolean).join(" · ") };
}

const connections = new WeakMap();
export async function initDirectory(sql) {
  if (!connections.has(sql)) connections.set(sql, sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':directory'))`;
    await tx`CREATE TABLE IF NOT EXISTS crm_directory (
      id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, phone text NOT NULL, country text NOT NULL,
      notes text NOT NULL, stage text NOT NULL DEFAULT 'Nuevo', channels text NOT NULL, manual text NOT NULL DEFAULT '',
      revision integer NOT NULL DEFAULT 1, updated timestamptz NOT NULL DEFAULT now(), created timestamptz NOT NULL DEFAULT now())`;
    await tx`CREATE INDEX IF NOT EXISTS directory_mail ON crm_directory(lower(email))`;
    await tx`CREATE INDEX IF NOT EXISTS directory_tel ON crm_directory(regexp_replace(phone, '[^0-9]', '', 'g'))`;
    await tx`CREATE TABLE IF NOT EXISTS crm_links (key text PRIMARY KEY, person text REFERENCES crm_directory(id) ON DELETE SET NULL, kind text NOT NULL, seen timestamptz DEFAULT now())`;
    await tx`CREATE INDEX IF NOT EXISTS directory_person ON crm_links(person)`;
    await tx`DELETE FROM crm_links WHERE kind='receipt' AND seen < now() - interval '45 days'`;
    await tx`CREATE TABLE IF NOT EXISTS crm_meta (
      channel text PRIMARY KEY, vault text NOT NULL, checked timestamptz NOT NULL DEFAULT now(),
      subscribed timestamptz, received timestamptz, verified timestamptz, failure text NOT NULL DEFAULT '')`;
  }).catch(error => { connections.delete(sql); throw error; }));
  await connections.get(sql);
}

export class DirectoryError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function normalized(data, strict = false) {
  const row = { name: clean(data.name), email: clean(data.email, 254).toLowerCase(), phone: clean(data.phone, 30),
    country: clean(data.country, 70), notes: clean(data.notes, 1500) };
  if (row.email && !validEmail(row.email)) {
    if (strict) throw new DirectoryError("Revisa el correo electrónico.");
    row.email = "";
  }
  if (row.phone && !validPhone(row.phone)) {
    if (strict) throw new DirectoryError("Revisa el teléfono e incluye el código de país.");
    row.phone = "";
  }
  if (strict && !row.email && !row.name && !row.phone) throw new DirectoryError("Escribe un nombre, teléfono o correo.");
  return row;
}
export async function ingest(sql, { channel, sender, event, record, data, manual = false }) {
  await initDirectory(sql);
  const row = normalized(data, manual);
  if (!sender && !row.name && !row.email && !row.phone) return;
  const identity = sender && sourceKey(channel, "sender/" + sender);
  const receipt = record ? sourceKey(channel, record) : event && sourceKey(channel, "receipt/" + (sender || "") + "/" + event);
  return sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    if (receipt && (await tx`SELECT key FROM crm_links WHERE key=${receipt}`).length) return;
    const [known] = identity ? await tx`SELECT d.* FROM crm_directory d JOIN crm_links l ON l.person=d.id WHERE l.key=${identity} FOR UPDATE OF d` : [];
    const number = digits(row.phone);
    const matches = known ? [] : await tx`SELECT * FROM crm_directory WHERE
      (${number}<>'' AND regexp_replace(phone,'[^0-9]','','g')=${number}) OR
      (${row.email}<>'' AND lower(email)=${row.email}) LIMIT 2 FOR UPDATE`;
    const match = matches.length === 1 ? matches[0] : null;
    if (manual && matches.length) throw new DirectoryError("Ya existe ese correo o teléfono. Abre el contacto para editarlo.", 409);
    // A conflicting email or number is not sufficient proof of a shared identity.
    const safe = match && (!number || !match.phone || digits(match.phone) === number)
      && (!row.email || !match.email || match.email === row.email);
    const existing = known || (safe ? match : null);
    const id = existing?.id || randomUUID();
    if (existing) {
      const fixed = existing.manual.split(",");
      const next = { ...existing };
      for (const field of ["name","email","country","phone"]) {
        if (row[field] && !fixed.includes(field) && (!next[field] || (known && field === "name" && data.declaredName) || (known && field === "phone" && data.explicitPhone))) next[field] = row[field];
      }
      const additions = [row.notes];
      if (known && existing.phone && next.phone !== existing.phone && !row.notes.includes(existing.phone)) additions.push("Otro teléfono · " + existing.phone);
      if (known && row.phone && digits(row.phone) !== digits(next.phone) && validPhone(row.phone) && validPhone(clean(data.explicitPhone))) additions.push("Teléfono · " + row.phone);
      if (known && row.email && next.email !== row.email) additions.push("Correo · " + row.email);
      for (const note of additions) if (note && !next.notes.includes(note)) next.notes = clean([next.notes, note].filter(Boolean).join(" | "), 1500);
      const channels = Array.from(new Set([...next.channels.split(", "), channel])).join(", ");
      if (channels !== existing.channels || Object.keys(row).some(key => next[key] !== existing[key])) {
        await tx`UPDATE crm_directory SET name=${next.name},email=${next.email},phone=${next.phone},country=${next.country},
          notes=${next.notes},channels=${channels},revision=revision+1,updated=now() WHERE id=${id}`;
      }
    } else {
      await tx`INSERT INTO crm_directory(id,name,email,phone,country,notes,channels,manual)
        VALUES(${id},${row.name},${row.email},${row.phone},${row.country},${row.notes},${channel},${manual ? Object.keys(row).filter(k => row[k]).join(",") : ""})`;
    }
    if (identity) await tx`INSERT INTO crm_links(key,person,kind) VALUES(${identity},${id},'sender') ON CONFLICT(key) DO UPDATE SET person=excluded.person`;
    if (receipt) await tx`INSERT INTO crm_links(key,person,kind) VALUES(${receipt},${id},${record ? 'record' : 'receipt'})`;
    return id;
  });
}
