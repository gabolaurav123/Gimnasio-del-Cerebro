import { access, body, failure, json } from "../../../../lib/inbox/http";
import { getSettings, listRegistrations, prepare, saveSettings } from "../../../../lib/celebration/store";
import { mailStatus } from "../../../../lib/campaigns/email";
import { budget } from "../../../../lib/campaigns/quota";
export async function GET(req: Request) {
  try {
    const { sql } = await access(req, true);
    await prepare(sql);
    const settings = await getSettings(sql);
    const [meta] = await sql`SELECT verified,subscribed,failure FROM crm_meta WHERE channel='whatsapp'`;
    const rows = await listRegistrations(sql);
    return json({
      settings,
      rows,
      now: Date.now(),
      budget: await budget(sql),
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
