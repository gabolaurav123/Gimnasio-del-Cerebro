import { z } from "zod";
import { getRequestAdmin } from "../../../../lib/auth";
import { getSettings, updateSettings } from "../../../../db/repository";
import { contentFields, generalFields, socialLink, networks, visibleSettings, type Network } from "../../../../lib/site-profile";

const schema = z.record(z.string(), z.string().trim().max(1200));
const fields = (role: string) => role === "SUPERADMIN" ? [...contentFields, ...generalFields] : contentFields;
export async function GET(request: Request) {
  const session = await getRequestAdmin(request, ["SUPERADMIN", "EDITOR"]);
  if (!session) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json({ settings: visibleSettings(await getSettings(), fields(session.role)) }, {headers: {"cache-control":"private, no-store"}});
}
export async function PATCH(request: Request) {
  const session = await getRequestAdmin(request, ["SUPERADMIN", "EDITOR"]);
  if (!session) return Response.json({ error: "No autorizado" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Datos inválidos" }, {status:400});
  const data = parsed.data;
  if (Object.keys(data).some(key => !fields(session.role).includes(key))) return Response.json({error:"Campo no permitido."}, {status:403});
  if ("heroTitle" in data && !data.heroTitle) return Response.json({error:"El título principal es obligatorio."},{status:400});
  if ("whatsapp" in data && !/^\d{8,15}$/.test(data.whatsapp.replace(/[\s()+-]/g,""))) return Response.json({error:"Indica un número de WhatsApp con prefijo internacional."}, {status:400});
  if (data.contactEmail && !z.email().safeParse(data.contactEmail).success) return Response.json({error:"Revisa el correo de contacto."}, {status:400});
  for (const key of Object.keys(networks) as Network[]) {
    if (!data[key]) continue;
    const url = socialLink(key, data[key]);
    if (!url) return Response.json({ error: "Verifica el enlace de " + networks[key][0] + "." }, {status:400});
    data[key] = url;
  }
  await updateSettings(data);
  return Response.json({ ok: true });
}
