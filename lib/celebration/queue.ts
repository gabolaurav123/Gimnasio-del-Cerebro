import { type DB, fingerprint, phoneIdentity } from "../campaigns/contacts";
import { deliver, mailStatus, requireMail } from "../campaigns/email";
import { claim, release, MailWait } from "../campaigns/quota";
import { DirectoryError } from "../inbox/intake.mjs";
import { sendTemplate } from "../inbox/meta";
import { eventId } from "./event";
import { confirmation } from "./notice";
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
    const [r] = await tx`SELECT e.id,e.name,e.email,e.phone,e.remind,m.kind FROM gdc_event_messages m
      JOIN gdc_registrations e ON e.id=m.registration
      WHERE e.event=${eventId} AND m.status='pending' AND m.due<=now() AND m.expires>now()
      AND ((m.kind='email' AND ${mail.ready}) OR (m.kind='before' AND ${!!meta && !!settings.before}) OR (m.kind='live' AND ${!!meta && !!settings.live}))
      ORDER BY (m.kind='email'), m.due,e.id LIMIT 1 FOR UPDATE OF m`;
    if (!r) return null;
    const email = r.kind === "email";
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
      await tx`UPDATE gdc_event_messages SET due=now()+interval '5 minutes' WHERE kind='email' AND status='pending' AND due<=now()`;
      return null;
    }
    await tx`UPDATE gdc_event_messages SET status='processing',updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
    return { skip: false as const, r, slot };
  });
  if (!item) return false;
  if (item.skip) return true;
  const { r, slot } = item;
  try {
    if (r.kind === "email") {
      const c = await requireMail(sql);
      await deliver(
        c,
        {
          ...confirmation(r.name, r.email, settings.video, settings.zoom),
          from: "Gimnasio del Cerebro <" + c.from + ">",
          reply_to: c.reply || undefined,
        },
        "celebration-" + r.id,
      );
    } else {
      await sendTemplate(sql, r.phone, r.name, {
        name: r.kind === "before" ? settings.before : settings.live,
        personal: false,
        language: settings.language,
      });
    }
    await sql`UPDATE gdc_event_messages SET status='accepted',updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
  } catch (e) {
    // Requeue only explicit rejections for which the provider asked us to wait.
    await sql.begin(async (tx) => {
      if (slot && (e instanceof MailWait || e instanceof DirectoryError)) await release(tx, slot);
      const status = e instanceof MailWait ? "pending" : e instanceof DirectoryError ? "failed" : "unknown";
      await tx`UPDATE gdc_event_messages SET status=${status},updated=now() WHERE registration=${r.id} AND kind=${r.kind}`;
      if (e instanceof MailWait)
        await tx`UPDATE gdc_event_messages SET due=now()+${Math.max(60, e.seconds)}::integer*interval '1 second'
        WHERE kind='email' AND status='pending' AND due<=now()`;
    });
    return false;
  }
  return true;
}
