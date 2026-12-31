import { type DB, fingerprint, phoneIdentity } from "../campaigns/contacts";
import { deliver, mailStatus, requireMail } from "../campaigns/email";
import { claim, release, MailWait } from "../campaigns/quota";
import { DirectoryError } from "../inbox/intake.mjs";
import { sendTemplate } from "../inbox/meta";
import { eventId, isReminder, meetingLink } from "./event";
import { confirmation, reminder } from "./notice";
import { prepare, getSettings } from "./store";

// Only recipients who explicitly signed up through this event can enter this queue.
export async function tickCelebration(sql: DB) {
  await prepare(sql);
  await sql`UPDATE gdc_event_messages SET status=CASE WHEN status='processing' THEN 'unknown' ELSE 'expired' END
    WHERE (status='processing' AND updated<now()-interval '5 minutes') OR (status='pending' AND expires<=now())`;
  const [due] = await sql`SELECT 1 FROM gdc_event_messages WHERE status='pending' AND due<=now() LIMIT 1`;
  if (!due) return false;
  const settings = await getSettings(sql);
  const mail = await mailStatus(sql);
  const [meta] =
    settings.before || settings.live
      ? await sql`SELECT verified FROM crm_meta WHERE channel='whatsapp' AND verified IS NOT NULL AND subscribed IS NOT NULL AND failure=''`
      : [];
  if (!mail.ready && !meta) return false;
  const item = await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':celebration-outbox'))`;
    const [r] = await tx`SELECT e.id,e.name,e.email,e.phone,e.remind,m.kind,m.expires FROM gdc_event_messages m
      JOIN gdc_registrations e ON e.id=m.registration
      WHERE e.event=${eventId} AND m.status='pending' AND m.due<=now() AND m.expires>clock_timestamp()
      AND (((m.kind IN ('email','email-before','email-live') OR m.kind LIKE 'email-copy-%') AND ${mail.ready})
        OR (m.kind='before' AND ${!!meta && !!settings.before}) OR (m.kind='live' AND ${!!meta && !!settings.live}))
      ORDER BY (m.kind LIKE 'email-copy-%'), m.expires, m.due, e.id LIMIT 1 FOR UPDATE OF m`;
    if (!r) return null;
    const email = r.kind === "email" || isReminder(r.kind) || r.kind.startsWith("email-copy-");
    const target = email ? fingerprint("email", r.email) : fingerprint("whatsapp", r.phone);
    const blocked = await tx`SELECT 1 FROM crm_suppressions WHERE target=${target}`;
    const repeated =
      !email &&
      (
        await tx`SELECT 1 FROM gdc_event_messages m JOIN gdc_registrations e ON e.id=m.registration
      WHERE e.event=${eventId} AND m.kind=${r.kind} AND m.status IN ('accepted','unknown','processing')
      AND e.phone=${r.phone} LIMIT 1`
      ).length;
    if (blocked.length || repeated || (!email && (!r.remind || !phoneIdentity(r.phone)))) {
      await tx`UPDATE gdc_event_messages SET status='skipped',updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
      return { skip: true as const };
    }
    const slot = email ? await claim(tx) : "";
    if (slot instanceof MailWait) {
      await tx`UPDATE gdc_event_messages SET due=now()+interval '5 minutes'
        WHERE (kind='email' OR kind LIKE 'email-%') AND status='pending' AND due<=now()`;
      return null;
    }
    await tx`UPDATE gdc_event_messages SET status='processing',updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
    return { skip: false as const, r, slot, email };
  });
  if (!item) return false;
  if (item.skip) return true;
  const { r, slot } = item;
  try {
    let provider: string | null = null, links: string | null = null;
    if (item.email) {
      const copy = r.kind.startsWith("email-copy-");
      const zoom = meetingLink(settings.zoom);
      if (copy && (!zoom || !settings.video)) throw new DirectoryError("Faltan enlaces del evento.");
      const c = await requireMail(sql);
      if (Date.now() >= new Date(r.expires).getTime()) {
        await sql.begin(async (tx) => {
          await release(tx, slot);
          await tx`UPDATE gdc_event_messages SET status='expired',updated=now()
            WHERE registration=${r.id} AND kind=${r.kind}`;
        });
        return true;
      }
      const message = isReminder(r.kind)
        ? reminder(r.kind, r.name, r.email, settings.video, zoom)
        : confirmation(r.name, r.email, settings.video, zoom);
      if (copy) message.subject = "Tus enlaces de Zoom y YouTube · GDC Celebration";
      provider = await deliver(
        c,
        {
          ...message,
          from: "Gimnasio del Cerebro <" + c.from + ">",
          reply_to: c.reply || undefined,
        },
        "celebration-" + r.id + (r.kind === "email" ? "" : "-" + r.kind),
      );
      links = [settings.video && "YouTube", zoom && "Zoom"].filter(Boolean).join(" + ") || "Página de acceso";
    } else {
      await sendTemplate(sql, r.phone, r.name, {
        name: r.kind === "before" ? settings.before : settings.live,
        personal: false,
        language: settings.language,
      });
    }
    await sql`UPDATE gdc_event_messages SET status='accepted',updated=now(),provider_id=${provider || null},
      sent_links=${links} WHERE registration=${r.id} AND kind=${r.kind}`;
  } catch (e) {
    // Requeue only explicit rejections for which the provider asked us to wait.
    await sql.begin(async (tx) => {
      if (slot && (e instanceof MailWait || e instanceof DirectoryError)) await release(tx, slot);
      const status = e instanceof MailWait ? "pending" : e instanceof DirectoryError ? "failed" : "unknown";
      await tx`UPDATE gdc_event_messages SET status=${status},updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
      if (e instanceof MailWait)
        await tx`UPDATE gdc_event_messages SET due=now()+${Math.max(60, e.seconds)}::integer*interval '1 second'
        WHERE (kind='email' OR kind LIKE 'email-%') AND status='pending' AND due<=now()`;
    });
    return false;
  }
  return true;
}
