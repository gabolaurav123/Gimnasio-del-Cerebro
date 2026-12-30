import { z } from "zod";
import { requestIsSameOrigin } from "../../../../lib/auth";
import { mailStatus } from "../../../../lib/campaigns/email";
import { budget } from "../../../../lib/campaigns/quota";
import { prepare, requestLinks } from "../../../../lib/celebration/store";
import { database } from "../../../../lib/inbox/site";
import { body, failure, json } from "../../../../lib/inbox/http";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../../lib/rate-limit";

export async function POST(req: Request) {
  if (!req.headers.get("origin") || req.headers.get("sec-fetch-site") === "cross-site" || !requestIsSameOrigin(req))
    return json({ error: "Abrí la página de acceso de GDC." }, 403);
  const key = rateLimitKey(req, "celebration-recovery");
  const limits = { max: key.includes(":unknown:") ? 35 : 5, windowMs: 60000, blockMs: 60000 };
  if (!checkRateLimit(key, limits).allowed) return json({ error: "Esperá un minuto antes de volver a intentar." }, 429);
  recordRateLimitFailure(key, limits);
  try {
    const email = z.string().trim().email().max(180).safeParse((await body(req)).email);
    if (!email.success) return json({ error: "Revisá la dirección de correo." }, 400);
    const sql = await database();
    await prepare(sql);
    const q = await budget(sql);
    if (q.today >= q.daily || q.month >= q.monthly || !(await mailStatus(sql)).ready)
      return json({ error: "El reenvío no está disponible en este momento. Podés entrar por YouTube o iniciar sesión para ver Zoom." }, 503);
    // An arbitrary address cannot reveal enrollment or receive a Zoom link here.
    await requestLinks(sql, { email: email.data });
    return json({ ok: true }, 202);
  } catch (error) {
    return failure(error);
  }
}
