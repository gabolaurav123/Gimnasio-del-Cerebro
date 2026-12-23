import { renderLetter, type Design } from "./letter";
import { openMail, sealMail } from "../inbox/meta";
import { DirectoryError, clean } from "../inbox/intake.mjs";
import { type DB, hash } from "./contacts";

type Settings = { from: string; reply: string; token: string };
const email = /^[a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const valid = (c: Settings) =>
  email.test(c.from) && (!c.reply || email.test(c.reply)) && /^re_[\w-]{10,160}$/.test(c.token);
async function config(sql: DB) {
  const [record] = await sql`SELECT vault FROM crm_mail_config WHERE key='resend'`;
  if (record) return { ...(openMail(record.vault) as Settings), source: "Panel" };
  const env = process.env;
  const from = env.MAILING_FROM?.trim() || "";
  return {
    from,
    token: env.MAILING_API_KEY?.trim() || env.RESEND_API_KEY?.trim() || "",
    reply: env.MAILING_REPLY_TO?.trim() || "",
    source: "Seenode",
  };
}
export async function mailStatus(sql: DB) {
  try {
    const c = await config(sql);
    return { ready: valid(c), from: c.from, reply: c.reply, source: c.source };
  } catch {
    return { ready: false, from: "", reply: "", source: "Revisar clave de cifrado" };
  }
}
export async function saveMail(sql: DB, input: Record<string, unknown>) {
  const next = {
    token: clean(input.token, 180),
    from: clean(input.from, 254).toLowerCase(),
    reply: clean(input.reply, 254).toLowerCase(),
  };
  if (!next.token) next.token = (await config(sql)).token;
  if (!valid(next))
    throw new DirectoryError("Revisa la clave de Resend y escribe el correo del remitente sin el nombre.");
  const domain = next.from.split("@")[1];
  if (["resend.dev", "gmail.com", "outlook.com", "hotmail.com", "yahoo.com"].includes(domain))
    throw new DirectoryError("Usa un dominio propio verificado en Resend.");
  let result: Response;
  try {
    result = await fetch("https://api.resend.com/domains?limit=100", {
      headers: { Authorization: "Bearer " + next.token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw new DirectoryError("Resend no respondió. Inténtalo de nuevo.", 502);
  }
  const data = (await result.json().catch(() => null)) as {
    name?: string;
    data?: { name: string; status: string }[];
  } | null;
  if (!result.ok && data?.name !== "restricted_api_key")
    throw new DirectoryError("No se pudo comprobar la clave en Resend. Revisa su validez y vuelve a intentar.");
  if (
    result.ok &&
    !data?.data?.some((d: { name: string; status: string }) => d.name === domain && d.status === "verified")
  )
    throw new DirectoryError("El dominio del remitente aún no aparece verificado en Resend.");
  await sql`INSERT INTO crm_mail_config(key,vault) VALUES('resend',${sealMail(next)})
    ON CONFLICT(key) DO UPDATE SET vault=excluded.vault,updated=now()`;
  return {
    message: result.ok
      ? "Dominio verificado y remitente guardado."
      : "Clave de solo envío guardada. Confirma en Resend que el dominio figure como Verified.",
  };
}
export async function requireMail(sql: DB) {
  const data = await config(sql);
  if (!valid(data)) throw new DirectoryError("Completa la conexión de correo antes de enviar.");
  return data;
}
export function message(
  from: Settings,
  to: string,
  name: string,
  subject: string,
  content: string,
  id: string,
  design: Design = {},
) {
  const url = "https://gimnasiodelcerebro.com/api/campanas/baja?t=" + id;
  const rendered = renderLetter({ ...design, subject, content }, name, url);
  return {
    from: "Gimnasio del Cerebro <" + from.from + ">",
    to: [to],
    ...rendered,
    reply_to: from.reply || undefined,
    headers: { "List-Unsubscribe": "<" + url + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
export async function sendEmail(
  sql: DB,
  to: string,
  name: string,
  subject: string,
  content: string,
  id: string,
  design: Design = {},
) {
  const c = await requireMail(sql);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: "Bearer " + c.token,
      "Content-Type": "application/json",
      "Idempotency-Key": "gdc-" + hash(id),
    },
    body: JSON.stringify(message(c, to, name, subject, content, id, design)),
  });
  if (!r.ok && r.status < 500)
    throw new DirectoryError(
      "Resend rechazó la solicitud (" + r.status + "). Revisa el remitente, la cuota y la clave.",
      422,
    );
  const res = (await r.json()) as { id?: string };
  if (!r.ok || !res?.id) throw new Error();
  return clean(res.id);
}
