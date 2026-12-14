import { z } from "zod";
import { setStock } from "../../../../../db/inventory";
import { requestIsAdmin } from "../../../../../lib/auth";

const amount = z.number().int().min(0).max(100000000).nullable();
const schema = z.object({total:amount, previous:amount});
export async function PATCH(request:Request, context:{params:Promise<{id:string}>}) {
  if (!await requestIsAdmin(request,["SUPERADMIN"])) return Response.json({error:"No autorizado."},{status:403});
  const result = schema.safeParse(await request.json().catch(()=>null));
  if (!result.success) return Response.json({error:"Ingresa una cantidad entera o deja el campo vacío."},{status:400});
  if (!await setStock((await context.params).id, result.data.total, result.data.previous)) {
    return Response.json({error:"El inventario cambió o la cantidad es inferior a las ventas. Actualiza la página."},{status:409});
  }
  return Response.json({ok:true});
}
