import { database } from "../../../../lib/inbox/site";
import { init } from "../../../../lib/campaigns/contacts";

function page(content: string, status = 200) {
  return new Response(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Preferencias de correo · Gimnasio del Cerebro</title><body style="margin:10% auto;padding:24px;max-width:520px;font:17px/1.6 system-ui;color:#092e59"><strong>Gimnasio del Cerebro</strong><h1>Preferencias de correo</h1>' +
      content +
      "</body></html>",
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex,nofollow",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  );
}
export function GET() {
  return page(
    '<p>¿Quieres dejar de recibir las campañas de correo? Seguirás recibiendo las comunicaciones necesarias sobre tus compras.</p><form method="post"><button style="background:#0b5290;color:white;padding:14px 24px;border:0;border-radius:8px;font:inherit">Confirmar mi baja</button></form>',
  );
}
export async function POST(req: Request) {
  const id = new URL(req.url).searchParams.get("t") || "";
  if (!/^[a-f0-9]{64}$/.test(id)) return page("Revisa el enlace de tu correo.", 400);
  try {
    const sql = await database();
    await init(sql);
    const [row] = await sql`SELECT o.target FROM crm_outbox o INNER JOIN crm_campaigns c ON c.id=o.campaign
      WHERE o.id=${id} AND c.spec::jsonb->>'channel'='email'`;
    if (!row) return page("Revisa el enlace de tu correo.", 404);
    await sql`INSERT INTO crm_suppressions(target,channel,reason) VALUES(${row.target},'email','Enlace de baja') ON CONFLICT DO NOTHING`;
    return page("Tu baja quedó registrada. Ya no recibirás campañas en este correo.");
  } catch {
    return page("No pudimos guardar tu baja. Vuelve a intentarlo en un momento.", 503);
  }
}
