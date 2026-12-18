import { getDirectorySql } from "../../db/runtime";
import { getRequestAdmin } from "../auth";
import { getSiteOrigin } from "../site-url";
import { DirectoryError, ingest } from "./intake.mjs";

export const brand = "gimnasio";
export async function authorize(request:Request, owner:boolean) {
  if (request.method !== "GET" && (!request.headers.get("origin") || request.headers.get("sec-fetch-site")==="cross-site"))
    throw new DirectoryError("Abre el panel desde el sitio.",403);
  const user = await getRequestAdmin(request,owner ? ["SUPERADMIN"] : ["SUPERADMIN","COMERCIAL"]);
  if (!user) throw new DirectoryError("Inicia sesión con una cuenta autorizada.",403);
  return user.role === "SUPERADMIN";
}
export const origin = getSiteOrigin;
export const database = getDirectorySql;
export async function syncWebsite(sql:Awaited<ReturnType<typeof getDirectorySql>>) {
  const [check] = await sql`SELECT to_regclass('contacts') AS contacts,to_regclass('appointments') AS appointments`;
  if (!check.contacts || !check.appointments) return false;
  const rows = await sql`SELECT * FROM (
    SELECT 'Web' AS channel,id,name,email,phone,country,training_interest,created_at FROM contacts UNION ALL
    SELECT 'Cita',id,name,email,phone,country,training_interest,created_at FROM appointments
  ) src WHERE NOT EXISTS (SELECT 1 FROM crm_links WHERE key=encode(sha256(convert_to(src.channel || '/' || src.id,'UTF8')),'hex'))
  ORDER BY created_at LIMIT 100`;
  for (const item of rows) await ingest(sql,{channel:item.channel,record:item.id,data:{...item,notes:item.training_interest}});
  return rows.length === 100;
}
