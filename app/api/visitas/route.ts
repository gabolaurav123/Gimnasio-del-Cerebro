import { requestIsSameOrigin } from "../../../lib/auth";
import { getRequestCustomer } from "../../../lib/customer-auth";
import { forgetVisitor, recordVisit } from "../../../lib/visits";


function response(status: number) {
  return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
}

function allowed(request: Request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && request.headers.get("sec-fetch-site") !== "cross-site"
    && requestIsSameOrigin(request));
}

export async function POST(request: Request) {
  if (!allowed(request)) return response(403);
  try {
    return response(await recordVisit(request, async () => Boolean(await getRequestCustomer(request))));
  } catch { return response(503); }
}

export async function DELETE(request: Request) {
  if (!allowed(request)) return response(403);
  try {
    await forgetVisitor(request);
    return response(204);
  } catch { return response(503); }
}
