import { requestIsSameOrigin } from "../../../lib/auth";
import { parseRegistration, register } from "../../../lib/celebration/store";
import { database } from "../../../lib/inbox/site";
import { body, failure, json } from "../../../lib/inbox/http";
import { checkRateLimit, rateLimitKey, recordRateLimitFailure } from "../../../lib/rate-limit";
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
    const data = parseRegistration(await body(request));
    await register(await database(), data);
    return json({ ok: true }, 201);
  } catch (e) {
    const res = failure(e);
    return res.status >= 500
      ? json({ error: "No pudimos confirmar tu inscripción. Volvé a intentarlo en unos minutos." }, 503)
      : res;
  }
}
