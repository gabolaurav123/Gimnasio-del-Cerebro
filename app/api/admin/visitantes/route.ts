import { getRequestAdmin } from "../../../../lib/auth";
import { getVisitReport } from "../../../../lib/visits";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
export async function GET(request: Request) {
  try {
    if (!(await getRequestAdmin(request, ["SUPERADMIN"]))) return Response.json({ error: "Acceso restringido." }, { status: 403, headers });
    return Response.json(await getVisitReport(request.url), { headers });
  } catch {
    return Response.json({ error: "No se pudo cargar el informe de visitas." }, { status: 503, headers });
  }
}
