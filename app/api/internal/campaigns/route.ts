import { tickRecovery } from "../../../../lib/customer-recovery";
import { tickCelebration } from "../../../../lib/celebration/queue";
import { timingSafeEqual } from "node:crypto";
import { database } from "../../../../lib/inbox/site";
import { init } from "../../../../lib/campaigns/contacts";
import { tick } from "../../../../lib/campaigns/jobs";
import { tickMarketing } from "../../../../lib/campaigns/marketing";
import { failure, json } from "../../../../lib/inbox/http";
let busy = false;
export async function POST(request: Request) {
  const token = process.env.CAMPAIGN_WORKER_TOKEN;
  const expected = Buffer.from("Bearer " + token),
    given = Buffer.from(request.headers.get("authorization") || "");
  if (!token || expected.length !== given.length || !timingSafeEqual(expected, given))
    return new Response(null, { status: 403 });
  if (busy) return json({ active: false });
  busy = true;
  try {
    const sql = await database();
    await init(sql);
    const recovery = await tickRecovery(sql).catch(() => false);
    const active = await tickCelebration(sql).catch(() => false);
    const queued = await tick(sql);
    const preparing = await tickMarketing(sql);
    return json({ active: queued || preparing || recovery || active });
  } catch (e) {
    return failure(e);
  } finally {
    busy = false;
  }
}
