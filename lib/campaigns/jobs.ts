import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { clean, DirectoryError } from "../inbox/intake.mjs";
import { marketingTemplates, sendTemplate } from "../inbox/meta";
import { type Contact, type DB, audience, fingerprint, hash } from "./contacts";
import { requireMail, sendEmail } from "./email";
import { claim, release, MailWait, deferMail } from "./quota";
import { invitation } from "./celebration.mjs";
import { start, tag } from "../celebration/event";

const specSchema = z.object({
  title: z.string().trim().min(1).max(100),
  channel: z.enum(["email", "whatsapp"]),
  country: z.string().max(80),
  stage: z.string().max(40),
  source: z.string().max(45),
  tag: z.string().max(80),
  subject: z.string().trim().max(150),
  content: z.string().trim().max(15000),
  template: z.string().max(520),
  language: z.string().max(25),
  personal: z.boolean(),
  preheader: z.string().max(155).optional(),
  headline: z.string().max(95).optional(),
  challenge: z.string().max(320).optional(),
  hint: z.string().max(400).optional(),
  activities: z.string().max(1200).optional(),
  closing: z.string().max(1600).optional(),
  button: z.string().max(55).optional(),
  destination: z
    .enum([
      "celebration2027",
      "entrenamientos",
      "entrenamientos/neuroretos",
      "entrenamientos/neurofitness-active",
      "agenda",
      "contacto",
      "blog",
    ])
    .optional(),
});
export type Spec = z.infer<typeof specSchema>;
function isInvitation(s: Spec) {
  return s.channel === "email" && s.template === invitation.template;
}
export function invitationExpired(s: Spec, now = Date.now()) {
  return isInvitation(s) && now >= start;
}
export function selected(p: Contact, s: Spec) {
  return (
    (!s.source || p.channels.split(", ").includes(s.source)) &&
    (!s.stage || s.stage === p.stage) &&
    (!s.country || s.country === p.country) &&
    (!s.tag || p.tags.split("|").includes(s.tag))
  );
}
function recipient(p: Contact, s: Spec) {
  if (isInvitation(s) && p.tags.split("|").includes(tag)) return false;
  return selected(p, s) && (s.channel === "email" ? p.mailState : p.waState) === "Disponible";
}
export function review(people: Contact[], spec: Spec) {
  const recipients = people.filter((p) => recipient(p, spec));
  const digest = hash(JSON.stringify([spec, recipients.map((r) => [r.id, r.revision, r[spec.channel]])]));
  return { digest, count: recipients.length, recipients };
}
async function checkProvider(sql: DB, spec: Spec) {
  if (invitationExpired(spec))
    throw new DirectoryError("El encuentro ya comenzó. Las invitaciones están cerradas.");
  if (spec.channel === "email") {
    if (
      !spec.subject ||
      /[\r\n]/.test(spec.subject) ||
      !spec.content ||
      (spec.template === "memory-v1" && !spec.challenge?.trim())
    )
      throw new DirectoryError("Revisa el asunto, el mensaje y las instrucciones del reto.");
    const from = await requireMail(sql);
    return hash(from.from + "/" + from.reply);
  }
  const template = (await marketingTemplates(sql)).find(
    (t) => t.name === spec.template && t.language === spec.language,
  );
  if (!template || template.personal !== spec.personal || template.preview !== spec.content)
    throw new DirectoryError("Actualiza las plantillas y selecciona una versión aprobada antes de continuar.");
  const [row] = await sql`SELECT vault FROM crm_meta WHERE channel='whatsapp'`;
  return hash(row.vault);
}
export async function campaigns(sql: DB) {
  const result = await sql`SELECT c.*,count(o.id)::int AS total,
    count(*) FILTER(WHERE o.status='accepted')::int AS accepted,
    count(*) FILTER(WHERE o.status='pending')::int AS pending,
    count(*) FILTER(WHERE o.status='skipped')::int AS skipped,
    count(*) FILTER(WHERE o.status='failed')::int AS failed,
    count(*) FILTER(WHERE o.status IN ('unknown','processing'))::int AS uncertain
    FROM crm_campaigns c LEFT JOIN crm_outbox o ON o.campaign=c.id GROUP BY c.id ORDER BY c.updated DESC LIMIT 150`;
  return result.map((row) => ({ ...row, spec: JSON.parse(row.spec) as Spec, sender: undefined }));
}
export async function save(sql: DB, data: Record<string, unknown>) {
  const result = specSchema.safeParse(data.spec);
  if (!result.success) throw new DirectoryError("Indica un nombre de campaña y revisa los campos.");
  const spec = JSON.stringify(result.data);
  if (!data.id) {
    const id = randomUUID();
    await sql`INSERT INTO crm_campaigns(id,spec) VALUES(${id},${spec})`;
    return { id };
  }
  const [row] = await sql`UPDATE crm_campaigns SET spec=${spec},revision=revision+1,updated=now()
    WHERE id=${clean(data.id)} AND status='draft' AND revision=${Number(data.revision)} RETURNING id`;
  if (!row) throw new DirectoryError("Este borrador ya cambió. Actualiza el historial.", 409);
  return { id: row.id };
}
export async function manage(sql: DB, data: Record<string, unknown>) {
  const id = clean(data.id);
  const [job] = await sql`SELECT * FROM crm_campaigns WHERE id=${id}`;
  if (!job || job.revision !== data.revision)
    throw new DirectoryError("Esta campaña cambió. Actualiza la página.", 409);
  const spec = specSchema.parse(JSON.parse(job.spec));
  if ((data.action === "launch" || data.action === "resume") && !process.env.CAMPAIGN_WORKER_TOKEN)
    throw new DirectoryError("El servicio de envío no está activo.");
  if (data.action === "pause" && job.status === "running") {
    await sql`UPDATE crm_campaigns SET status='paused',note='Pausada desde el panel',revision=revision+1,updated=now() WHERE id=${id} AND status='running'`;
    return { ok: true };
  }
  if (data.action === "resume" && job.status === "paused" && data.confirm === true) {
    const sender = await checkProvider(sql, spec);
    if (sender !== job.sender) throw new DirectoryError("El remitente cambió. Revisa la conexión original.");
    await sql`UPDATE crm_campaigns SET status='running',resume_after=NULL,note='',revision=revision+1,updated=now()
      WHERE id=${id} AND status='paused' AND revision=${job.revision}`;
    return { ok: true };
  }
  if (job.status !== "draft") throw new DirectoryError("Solo puedes iniciar un borrador.");
  const sender = data.action === "launch" ? await checkProvider(sql, spec) : "";
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
    const people = await audience(tx);
    const { digest, count, recipients } = review(people, spec);
    if (data.action === "review")
      return {
        digest,
        count,
        excluded: people.filter((p) => selected(p, spec)).length - count,
        sample: recipients.slice(0, 4).map((p) => ({ name: p.name, to: p[spec.channel] })),
      };
    if (
      data.action !== "launch" ||
      !count ||
      data.count !== count ||
      data.digest !== digest ||
      data.confirm !== true
    )
      throw new DirectoryError("El público cambió o falta confirmar. Vuelve a revisar antes de enviar.", 409);
    const changed =
      await tx`UPDATE crm_campaigns SET status='running',sender=${sender},revision=revision+1,updated=now()
      WHERE status='draft' AND id=${id} AND revision=${job.revision} RETURNING id`;
    if (!changed.length) throw new DirectoryError("Esta campaña ya cambió.", 409);
    const rows = recipients.map((p) => ({
      id: randomBytes(32).toString("hex"),
      campaign: id,
      person: p.id,
      target: fingerprint(spec.channel, p[spec.channel]),
      revision: p.revision,
    }));
    for (let i = 0; i < count; i += 250)
      await tx`INSERT INTO crm_outbox ${tx(rows.slice(i, i + 250), "id", "campaign", "person", "target", "revision")}`;
    return { ok: true };
  });
}

export async function tick(sql: DB) {
  // A provider may have accepted a message just before a restart. Never automatically resend it.
  await sql`WITH lost AS (UPDATE crm_outbox SET status='unknown' WHERE status='processing' AND updated<now()-interval '3 minutes' RETURNING campaign)
    UPDATE crm_campaigns SET status='paused',note='Comprueba los envíos sin confirmar en el proveedor antes de reanudar.',revision=revision+1
    WHERE id IN(SELECT campaign FROM lost) AND status='running'`;
  // Free accounts may otherwise resume the invitation days after the event.
  if (Date.now() >= start) {
    await sql`WITH closed AS (
      UPDATE crm_campaigns c SET status='done',note='El encuentro comenzó. Se omitieron las invitaciones pendientes.',
        updated=now(),resume_after=NULL,revision=revision+1
      WHERE status='running' AND spec::jsonb->>'channel'='email'
        AND spec::jsonb->>'template'=${invitation.template}
        AND NOT EXISTS(SELECT 1 FROM crm_outbox o WHERE o.campaign=c.id AND o.status='processing')
      RETURNING id
    ) UPDATE crm_outbox SET status='skipped',updated=now()
      WHERE status='pending' AND campaign IN(SELECT id FROM closed)`;
  }
  const [job] = await sql`SELECT * FROM crm_campaigns WHERE status='running'
    AND (resume_after IS NULL OR resume_after <= now()) ORDER BY updated LIMIT 1`;
  if (!job) return false;
  const spec = specSchema.parse(JSON.parse(job.spec));
  let people: Map<string, Contact>;
  try {
    if ((await checkProvider(sql, spec)) !== job.sender)
      throw new DirectoryError("El remitente cambió. Revisa la conexión original.");
    people = new Map((await audience(sql)).map((p) => [p.id, p]));
  } catch (e) {
    await sql`UPDATE crm_campaigns SET status='paused',revision=revision+1,note=${e instanceof DirectoryError ? e.message : "Revisa la conexión del proveedor."} WHERE id=${job.id} AND status='running'`;
    return true;
  }
  for (let i = 0; i < 15; i++) {
    if (invitationExpired(spec)) return true;
    const next = await sql.begin(async (tx) => {
      if (spec.channel === "email")
        await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':mail-budget'))`;
      const [active] =
        await tx`SELECT id FROM crm_campaigns WHERE id=${job.id} AND status='running' AND revision=${job.revision}
          AND (resume_after IS NULL OR resume_after <= now()) FOR UPDATE`;
      if (!active) return null;
      const [item] =
        await tx`SELECT * FROM crm_outbox WHERE campaign=${job.id} AND status='pending' ORDER BY id LIMIT 1 FOR UPDATE`;
      if (!item) {
        await tx`UPDATE crm_campaigns SET status='done',note='',resume_after=NULL,updated=now(),revision=revision+1 WHERE id=${job.id}
          AND NOT EXISTS(SELECT 1 FROM crm_outbox WHERE campaign=${job.id} AND status='processing')`;
        return null;
      }
      const p = people.get(item.person);
      const ok =
        p &&
        recipient(p, spec) &&
        item.target === fingerprint(spec.channel, p[spec.channel]) &&
        (
          await tx`SELECT 1 FROM crm_consents c JOIN crm_directory d ON c.person=d.id WHERE c.person=${p.id} AND d.revision=${item.revision}
          AND c.channel=${spec.channel} AND c.target=${item.target}
          AND NOT EXISTS (SELECT 1 FROM crm_suppressions WHERE target=c.target)
          AND (${!isInvitation(spec)} OR NOT EXISTS (SELECT 1 FROM crm_tags t WHERE t.person=d.id AND t.tag=${tag}))`
        ).length;
      const slot = ok && spec.channel === "email" ? await claim(tx) : "";
      if (slot instanceof MailWait) {
        await deferMail(tx, slot);
        return null;
      }
      if (job.resume_after && !i)
        await tx`UPDATE crm_campaigns SET resume_after=NULL,note='' WHERE id=${job.id}`;
      await tx`UPDATE crm_outbox SET status=${ok ? "processing" : "skipped"},updated=now() WHERE id=${item.id}`;
      return { id: item.id as string, contact: ok ? p : null, slot };
    });
    if (!next) return true;
    const p = next.contact;
    if (!p) continue;
    try {
      const name = clean(p.name, 120);
      const provider =
        spec.channel === "email"
          ? await sendEmail(sql, p.email, name, spec.subject, spec.content, next.id, spec, job.sender)
          : await sendTemplate(sql, p.whatsapp, name, {
              name: spec.template,
              language: spec.language,
              personal: spec.personal,
            });
      await sql`UPDATE crm_outbox SET status='accepted',updated=now(),provider=${provider} WHERE id=${next.id}`;
    } catch (e) {
      await sql.begin(async (tx) => {
        const known = e instanceof DirectoryError;
        if (next.slot && (known || e instanceof MailWait)) {
          await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':mail-budget'))`;
          await release(tx, next.slot);
          if (e instanceof MailWait) {
            await tx`UPDATE crm_outbox SET status='pending',updated=now() WHERE id=${next.id}`;
            await deferMail(tx, e);
            return;
          }
        }
        await tx`UPDATE crm_outbox SET status=${known ? "failed" : "unknown"},updated=now() WHERE id=${next.id}`;
        await tx`UPDATE crm_campaigns SET status='paused',updated=now(),revision=revision+1,
          note=${known ? e.message : "Respuesta incierta. Comprueba el envío en el proveedor. No se volverá a intentar automáticamente."} WHERE id=${job.id}`;
      });
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 650));
  }
  await sql`UPDATE crm_campaigns SET updated=now() WHERE id=${job.id}`;
  return true;
}
