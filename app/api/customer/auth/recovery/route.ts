import { requestIsSameOrigin } from "../../../../../lib/auth";
import { requestRecovery, resetPassword } from "../../../../../lib/customer-recovery";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../../../lib/rate-limit";
import { database } from "../../../../../lib/inbox/site";
import { body, failure, json } from "../../../../../lib/inbox/http";
export async function POST(req: Request) {
  if (
    !req.headers.get("origin") ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !requestIsSameOrigin(req)
  )
    return json({ error: "Solicitud no permitida." }, 403);
  const key = rateLimitKey(req, "customer-recovery"),
    limit = { max: 8, windowMs: 900000, blockMs: 900000 };
  if (!checkRateLimit(key, limit).allowed)
    return json({ error: "Esperá unos minutos para solicitar otro enlace." }, 429);
  recordRateLimitFailure(key, limit);
  try {
    const input = await body(req);
    if ("token" in input) await resetPassword(await database(), input);
    else await requestRecovery(await database(), input);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
