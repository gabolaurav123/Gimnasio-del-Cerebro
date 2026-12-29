import { access, failure, json, readBytes } from "../../../../lib/inbox/http";
import { DirectoryError } from "../../../../lib/inbox/intake.mjs";
import { marketingTemplates } from "../../../../lib/inbox/meta";
import { init, audience, permission, importZoho } from "../../../../lib/campaigns/contacts";
import { budget } from "../../../../lib/campaigns/quota";
import { saveMail, mailStatus, verifyMail } from "../../../../lib/campaigns/email";
import { campaigns, manage, save, selection, recipientLog, recordBroadcast, recordReport, confirmationCounts } from "../../../../lib/campaigns/jobs";
import { marketingState, configureMarketing, refreshPermissions, syncRejections } from "../../../../lib/campaigns/marketing";
export async function GET(request: Request) {
  try {
    const { sql } = await access(request, true);
    await init(sql);
    const view = new URL(request.url).searchParams.get("view");
    if (view === "templates") return json(await marketingTemplates(sql));
    if (view === "history") return json(await campaigns(sql));
    if (view === "recipients") return json(await recipientLog(sql, new URL(request.url).searchParams.get("id") || ""));
    const [wa] = await sql`SELECT verified,subscribed,failure FROM crm_meta WHERE channel='whatsapp'`;
    return json({
      people: await audience(sql),
      mail: await mailStatus(sql),
      marketing: await marketingState(sql),
      quota: await budget(sql),
      whatsapp: !!(wa?.verified && wa?.subscribed && !wa?.failure),
      worker: !!process.env.CAMPAIGN_WORKER_TOKEN,
      jobs: await campaigns(sql),
      confirmations: await confirmationCounts(sql),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    const { sql } = await access(request, true);
    await init(sql);
    if (!/^application\/json\b/i.test(request.headers.get("content-type") || ""))
      throw new DirectoryError("Formato inválido.", 415);
    const raw = await readBytes(request, 3_000_000);
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      throw new DirectoryError("Carga un archivo válido.");
    }
    if (!data || typeof data !== "object") throw new DirectoryError("Datos incompletos.");
    switch (data.action) {
      case "connectMarketing":
      case "syncMarketing":
      case "unlinkMarketing":
        return json(await configureMarketing(sql,data));
      case "recordBroadcast":
        return json(await recordBroadcast(sql, data));
      case "recordReport":
        return json(await recordReport(sql, data));
      case "syncRejections":
        return json(await syncRejections(sql, data));
      case "selection":
      case "sampleMail":
        return json(await selection(sql, data));
      case "import":
      case "preview":
        return json(await importZoho(sql, data));
      case "mail":
        return json(await saveMail(sql, data));
      case "verifyMail":
        if (data.confirm !== true) throw new DirectoryError("Confirma la prueba de conexión.");
        return json(await verifyMail(sql));
      case "clearMail":
        if (data.confirm !== true) throw new DirectoryError("Confirma la desconexión.");
        await sql`DELETE FROM crm_mail_config WHERE key IN ('resend','resend-check')`;
        return json({ ok: true });
      case "permission":
        await permission(sql, data);
        return json({ ok: true });
      case "save":
        return json(await save(sql, data));
      case "review":
      case "launch":
      case "pause":
      case "resume":
      case "stopPending":
        if (["review","launch","resume"].includes(data.action)) await refreshPermissions(sql, data.id);
        return json(await manage(sql, data));
      default:
        throw new DirectoryError("Acción desconocida.");
    }
  } catch (e) {
    return failure(e);
  }
}
