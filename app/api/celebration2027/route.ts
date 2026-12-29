import { getRequestCustomer, customerSessionCookie } from "../../../lib/customer-auth";
import { accountSetup } from "../../../lib/customer-onboarding";
import { requestIsSameOrigin } from "../../../lib/auth";
import { parseRegistration, register } from "../../../lib/celebration/store";
import { database } from "../../../lib/inbox/site";
import { body, failure, json } from "../../../lib/inbox/http";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../lib/rate-limit";
import { end } from "../../../lib/celebration/event";
export async function POST(request: Request) {
  if (
    !request.headers.get("origin") ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !requestIsSameOrigin(request)
  )
    return json({ error: "Abrí el formulario desde el Gimnasio del Cerebro." }, 403);
  const key = rateLimitKey(request, "gdc-celebration");
  const options = { max: key.includes(":unknown:") ? 150 : 15, windowMs: 60000, blockMs: 60000 };
  if (!checkRateLimit(key, options).allowed)
    return json({ error: "Esperá un minuto antes de volver a intentar." }, 429);
  recordRateLimitFailure(key, options);
  try {
    const input = await body(request);
    const data = parseRegistration(input);
    const session = await getRequestCustomer(request);
    const account = await accountSetup(input, data, session);
    const receipt = await register(await database(), data, Date.now(), account.enroll);
    const result = json({ ok: true }, 201);
    if (account.token()) result.headers.set("set-cookie", customerSessionCookie(account.token()));
    if (receipt) {
      result.headers.append("set-cookie", "gdc_ce_receipt=" + receipt +
        "; Path=/celebration2027; SameSite=Lax; HttpOnly; Expires=" + new Date(end).toUTCString() +
        (process.env.NODE_ENV === "production" ? "; Secure" : ""));
    }
    return result;
  } catch (e) {
    const res = failure(e);
    return res.status >= 500
      ? json({ error: "No pudimos confirmar tu inscripción. Volvé a intentarlo en unos minutos." }, 503)
      : res;
  }
}
