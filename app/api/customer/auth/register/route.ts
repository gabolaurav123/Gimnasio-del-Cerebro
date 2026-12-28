import { openAccount } from "../../../../../lib/customer-onboarding";
import { customerSessionCookie, getRequestCustomer } from "../../../../../lib/customer-auth";
import { requestIsSameOrigin } from "../../../../../lib/auth";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../../../lib/rate-limit";
import { database } from "../../../../../lib/inbox/site";
import { body, failure, json } from "../../../../../lib/inbox/http";

export async function POST(request: Request) {
  if (
    !requestIsSameOrigin(request) ||
    !request.headers.get("origin") ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Solicitud no permitida." }, 403);
  const key = rateLimitKey(request, "customer-register");
  const limit = { max: key.includes(":unknown:") ? 60 : 8, windowMs: 600000, blockMs: 600000 };
  if (!checkRateLimit(key, limit).allowed)
    return json({ error: "Demasiados intentos. Esperá unos minutos." }, 429);
  recordRateLimitFailure(key, limit);
  try {
    if (await getRequestCustomer(request))
      return json({ error: "Ya tenés una sesión iniciada. Ingresá en Mi cuenta." }, 409);
    const account = await openAccount(await database(), await body(request));
    const result = json({ ok: true, automatic: account.automatic }, 201);
    result.headers.set("set-cookie", customerSessionCookie(account.token()));
    return result;
  } catch (e) {
    return failure(e);
  }
}
