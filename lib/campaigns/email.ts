import { claim, release, MailWait, fromLimit } from "./quota";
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
const proof = (c: Settings) => hash(JSON.stringify([c.from, c.reply, c.token]));
async function tested(sql: DB, c: Settings) {
  const [r] = await sql`SELECT updated FROM crm_mail_config WHERE key='resend-check' AND vault=${proof(c)}`;
  return r?.updated || null;
}
export async function mailStatus(sql: DB) {
  try {
    const c = await config(sql);
    const configured = valid(c);
    const checkedAt = configured ? await tested(sql, c) : null;
    return { ready: !!checkedAt, configured, checkedAt, from: c.from, reply: c.reply, source: c.source };
  } catch {
    return { ready: false, configured: false, checkedAt: null, from: "", reply: "", source: "Revisar clave de cifrado" };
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
      ? "Dominio verificado y remitente guardado. Comprueba la conexión con el simulador."
      : "Clave de solo envío guardada. Cuando Resend marque el dominio como Verified, prueba la conexión.",
  };
}
export async function requireMail(sql: DB, check = true) {
  const data = await config(sql);
  if (!valid(data)) throw new DirectoryError("Completa la conexión de correo antes de enviar.");
  if (check && !(await tested(sql, data)))
    throw new DirectoryError("Prueba la conexión en Mailing antes de habilitar los envíos.");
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
  expectedSender?: string,
) {
  const c = await requireMail(sql);
  if (expectedSender && expectedSender !== hash(c.from + "/" + c.reply))
    throw new DirectoryError("Cambió el remitente. Revisa la conexión original.");
  return deliver(c, message(c, to, name, subject, content, id, design), id);
}

export async function deliver(c: Settings, body: unknown, id: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: "Bearer " + c.token,
      "Content-Type": "application/json",
      "Idempotency-Key": "gdc-" + hash(id),
    },
    body: JSON.stringify(body),
  });
  if (r.status === 429) {
    const reason = (await r.json().catch(() => null)) as { name?: string } | null;
    throw fromLimit(reason?.name || "", r.headers.get("retry-after"));
  }
  if (r.status === 401 || r.status === 403) {
    throw new DirectoryError("Resend no autorizó el envío. Revisa la clave, su dominio y el estado Verified del remitente.", 422);
  }
  if (!r.ok && r.status < 500)
    throw new DirectoryError(
      "Resend rechazó la solicitud (" + r.status + "). Revisa el remitente, la cuota y la clave.",
      422,
    );
  const res = (await r.json()) as { id?: string };
  if (!r.ok || !res?.id) throw new Error();
  return clean(res.id);
}

// A test is one administrator-requested preview, never an audience or a subscription.
export async function previewMail(
  sql: DB, address: string, design: Design & {subject: string; content: string}, name: string,
) {
  const to = address.trim().toLowerCase();
  if (to.length > 254 || !email.test(to) || /[\r\n,;]/.test(address))
    throw new DirectoryError("Escribe una única dirección de correo válida.");
  const c = await requireMail(sql);
  const rendered = renderLetter(design, clean(name, 70) || "Andrea");
  const slot = await sql.begin(async tx => {
    if ((await tx`SELECT 1 FROM crm_suppressions WHERE target=${hash("email/" + to)}`).length)
      throw new DirectoryError("Ese correo tiene una baja o un rebote permanente. Elige otro destino de prueba.");
    return claim(tx, true);
  });
  if (slot instanceof MailWait)
    throw new DirectoryError(slot.reason === "rate" ? "Espera un minuto entre pruebas." : slot.message, 429);
  try {
    await deliver(c, {
      ...rendered, subject: "[PRUEBA] " + rendered.subject,
      from: "Gimnasio del Cerebro <" + c.from + ">", to: [to], reply_to: c.reply || undefined,
    }, "preview-" + hash(JSON.stringify([to, proof(c), rendered, Math.floor(Date.now()/60000)])));
    return { message: "Resend aceptó la prueba para " + to + ". La campaña y tu lista siguen intactas." };
  } catch (e) {
    if (e instanceof MailWait || e instanceof DirectoryError) {
      await release(sql, slot);
      if (e instanceof MailWait) throw new DirectoryError(e.message, 429);
      throw e;
    }
    throw new DirectoryError("Respuesta incierta. Comprueba el historial de Resend antes de repetir la prueba.", 502);
  }
}

// The simulator address and message cannot be supplied by the caller.
// Never send a draft, a contact or a real unsubscribe token during verification.
export async function verifyMail(sql: DB) {
  const c = await requireMail(sql, false);
  const slot = await sql.begin((tx) => claim(tx, true));
  if (slot instanceof MailWait)
    throw new DirectoryError(slot.reason === "rate" ? "Espera un minuto entre pruebas." : slot.message, 429);
  try {
    await deliver(c, {
      from: "Gimnasio del Cerebro <" + c.from + ">",
      to: ["delivered@resend.dev"],
      subject: "Prueba técnica de Mailing · Gimnasio del Cerebro",
      text: "Prueba de integración con el simulador de Resend.",
      reply_to: c.reply || undefined,
    }, "probe-" + proof(c) + "-" + Math.floor(Date.now() / 60000));
  } catch (e) {
    if (e instanceof MailWait || e instanceof DirectoryError) {
      await release(sql, slot);
      if (e instanceof MailWait) throw new DirectoryError(e.message + " Inténtalo más tarde.", 429);
      await sql`DELETE FROM crm_mail_config WHERE key='resend-check' AND vault=${proof(c)}`;
      throw e;
    }
    throw new DirectoryError("No se pudo confirmar la prueba. Revisa el registro de Resend antes de repetirla.", 502);
  }
  await sql`INSERT INTO crm_mail_config(key,vault) VALUES ('resend-check',${proof(c)})
    ON CONFLICT (key) DO UPDATE SET vault=excluded.vault,updated=now()`;
  return { message: "Resend aceptó la prueba técnica. Ya puedes revisar y confirmar tus campañas." };
}
