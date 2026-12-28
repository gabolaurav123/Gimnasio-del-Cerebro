import { getRequestCustomer, customerSessionCookie } from "../../../../lib/customer-auth";
import { editProfile } from "../../../../lib/customer-onboarding";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../../lib/rate-limit";
import { database } from "../../../../lib/inbox/site";
import { body, failure, json } from "../../../../lib/inbox/http";

export async function POST(req: Request) {
  if (!req.headers.get("origin") || req.headers.get("sec-fetch-site") === "cross-site")
    return json({ error: "Solicitud no permitida." }, 403);
  try {
    const session = await getRequestCustomer(req);
    if (!session) return json({ error: "Volvé a iniciar sesión." }, 401);
    const key = rateLimitKey(req, "customer-profile", session.customerId),
      limit = { max: 10, windowMs: 600000, blockMs: 600000 };
    if (!checkRateLimit(key, limit).allowed)
      return json({ error: "Esperá unos minutos antes de volver a intentarlo." }, 429);
    recordRateLimitFailure(key, limit);
    const token = await editProfile(await database(), session, await body(req));
    const response = json({ ok: true });
    response.headers.set("set-cookie", customerSessionCookie(token));
    return response;
  } catch (e) {
    return failure(e);
  }
}
