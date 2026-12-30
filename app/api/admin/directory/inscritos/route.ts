import { access, body, failure, json } from "../../../../../lib/inbox/http";
import { listRegistrations, prepare, requestLinks } from "../../../../../lib/celebration/store";
import { mailStatus } from "../../../../../lib/campaigns/email";
import { budget } from "../../../../../lib/campaigns/quota";
import { z } from "zod";
import { end } from "../../../../../lib/celebration/event";

export async function GET(request: Request) {
  try {
    const { sql, admin } = await access(request);
    await prepare(sql);
    const [rows, mail] = await Promise.all([listRegistrations(sql), mailStatus(sql)]);
    return json({ rows, admin, ready: mail.ready, open: Date.now() < end });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { sql } = await access(request, true);
    const input = z.object({ registration: z.string().uuid(), confirm: z.literal(true) }).strict().safeParse(await body(request));
    if (!input.success) return json({ error: "Confirmá el reenvío desde la ficha de la inscripción." }, 400);
    await prepare(sql);
    if (!(await mailStatus(sql)).ready) return json({ error: "Revisá la conexión en Mailing." }, 503);
    const q = await budget(sql);
    if (q.today >= q.daily || q.month >= q.monthly)
      return json({ error: "Cupo de correo agotado. Compartí la página de acceso." }, 429);
    const state = await requestLinks(sql, { registration: input.data.registration });
    if (state === "queued") return json({ message: "Reenvío en cola. El estado se actualizará en esta ficha." }, 202);
    const errors = {
      blocked: "Este correo tiene una baja o un rebote permanente. No se enviará otra copia.",
      absent: "No encontramos esta inscripción.",
      unavailable: "Configurá ambos enlaces en GDC Celebration.",
      pending: "Ya hay un correo en espera para esta persona.",
      recent: "Esperá dos minutos desde el último intento.",
      limit: "Se alcanzó el límite de dos reenvíos administrativos para esta inscripción.",
    };
    return json({ error: errors[state] }, 409);
  } catch (error) {
    return failure(error);
  }
}
