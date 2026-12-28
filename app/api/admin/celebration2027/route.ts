import { access, body, failure, json } from "../../../../lib/inbox/http";
import { getSettings, prepare, saveSettings } from "../../../../lib/celebration/store";
import { eventId } from "../../../../lib/celebration/event";
import { mailStatus } from "../../../../lib/campaigns/email";
export async function GET(req: Request) {
  try {
    const { sql } = await access(req, true);
    await prepare(sql);
    const settings = await getSettings(sql);
    const [meta] = await sql`SELECT verified,subscribed,failure FROM crm_meta WHERE channel='whatsapp'`;
    const rows =
      await sql`SELECT r.id,r.name,r.email,r.country,r.phone,r.relationship,r.account_mode,r.news,r.remind,r.created,
      r.source,r.medium,r.campaign,jsonb_object_agg(m.kind,m.status) AS messages
      FROM gdc_registrations r JOIN gdc_event_messages m ON r.id=m.registration
      WHERE r.event=${eventId} GROUP BY r.id ORDER BY r.created DESC`;
    return json({
      settings,
      rows,
      mail: (await mailStatus(sql)).ready,
      whatsapp: !!(meta?.verified && meta?.subscribed && !meta?.failure),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    const { sql } = await access(req, true);
    await prepare(sql);
    await saveSettings(sql, await body(req));
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
