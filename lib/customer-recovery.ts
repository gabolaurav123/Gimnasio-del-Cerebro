import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDatabase } from "../db/repository";
import { password, passwordHint } from "./customer-onboarding";
import { DirectoryError } from "./inbox/intake.mjs";
import { init, type DB } from "./campaigns/contacts";
import { deliver, mailStatus, requireMail } from "./campaigns/email";
import { claim, release, MailWait } from "./campaigns/quota";

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const ready = new WeakMap<DB, Promise<void>>();
async function setup(sql: DB) {
  if (!ready.has(sql))
    ready.set(
      sql,
      (async () => {
        await getDatabase();
        await init(sql);
        await sql`CREATE TABLE IF NOT EXISTS gdc_access_requests(
       id text PRIMARY KEY, customer text NOT NULL REFERENCES customer_users(id) ON DELETE CASCADE,
       address text NOT NULL, version text NOT NULL, requested timestamptz NOT NULL DEFAULT now(),
       digest text UNIQUE, expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes')`;
      })().catch((e) => {
        ready.delete(sql);
        throw e;
      }),
    );
  await ready.get(sql);
}

export async function requestRecovery(sql: DB, input: Record<string, unknown>) {
  const email = z.string().trim().max(180).email().toLowerCase().safeParse(input.email);
  if (!email.success) throw new DirectoryError("Revisá el correo.");
  await setup(sql);
  if (!(await mailStatus(sql)).ready)
    throw new DirectoryError(
      "El envío de enlaces por correo todavía no está disponible. Si tu cuenta sigue abierta, elegí una contraseña en Mi perfil. También podés pedir ayuda en Contacto.",
      503,
    );
  // Uniform public result. The worker, not the HTTP request, contacts the provider.
  await sql`INSERT INTO gdc_access_requests(id, customer,address,version)
    SELECT ${randomUUID()},id,email,encode(sha256(convert_to(password_hash,'UTF8')),'hex') FROM customer_users c WHERE active=1 AND email=${email.data}
    AND NOT EXISTS(SELECT 1 FROM gdc_access_requests a WHERE a.customer=c.id AND a.requested>now()-interval '2 minutes')`;
}

export async function tickRecovery(sql: DB) {
  await setup(sql);
  await sql`DELETE FROM gdc_access_requests WHERE expires<=now()`;
  const [pending] = await sql`SELECT id FROM gdc_access_requests WHERE digest IS NULL LIMIT 1`;
  if (!pending || !(await mailStatus(sql)).ready) return false;
  const config = await requireMail(sql);
  const token = randomBytes(32).toString("base64url");
  const item = await sql.begin(async (tx) => {
    const [row] =
      await tx`SELECT a.id,a.address FROM gdc_access_requests a JOIN customer_users c ON c.id=a.customer
      WHERE a.digest IS NULL AND c.active=1 AND a.address=c.email AND a.version=encode(sha256(convert_to(c.password_hash,'UTF8')),'hex')
      AND a.expires>now() ORDER BY a.requested LIMIT 1 FOR UPDATE OF a SKIP LOCKED`;
    if (!row) return null;
    const slot = await claim(tx);
    if (slot instanceof MailWait) return null;
    await tx`UPDATE gdc_access_requests SET digest=${digest(token)},expires=now()+interval '30 minutes' WHERE id=${row.id}`;
    return { slot, row };
  });
  if (!item) return false;
  const { slot, row } = item;
  const url = "https://gimnasiodelcerebro.com/recuperar#" + token;
  const message =
    "Usá este enlace una sola vez, dentro de los próximos 30 minutos. Si no lo solicitaste, ignorá este correo.";
  try {
    await deliver(
      config,
      {
        from: "Gimnasio del Cerebro <" + config.from + ">",
        to: [row.address],
        subject: "Elegí una contraseña para tu cuenta del Gimnasio del Cerebro",
        text: message + "\n\n" + url,
        html:
          '<div style="color:#10243c;font:16px/1.6 Arial;max-width:540px;margin:auto"><h1>Tu cuenta del Gimnasio del Cerebro</h1><p>' +
          message +
          '</p><a style="display:inline-block;background:#10243c;color:#fff;padding:12px 22px;border-radius:24px" href="' +
          url +
          '">Elegir contraseña</a></div>',
      },
      "recovery-" + row.id,
    );
    return true;
  } catch (e) {
    if (e instanceof MailWait || e instanceof DirectoryError) await release(sql, slot);
    if (e instanceof MailWait)
      await sql`UPDATE gdc_access_requests SET digest=NULL,expires=requested+interval '10 minutes' WHERE id=${row.id}`;
    return false;
  }
}

export async function resetPassword(sql: DB, input: Record<string, unknown>) {
  const expired = new DirectoryError("Este enlace ya se usó o venció. Pedí uno nuevo.");
  if (typeof input.token !== "string" || !/^[\w-]{43}$/.test(input.token)) throw expired;
  const parsed = password.safeParse(input.password);
  if (!parsed.success) throw new DirectoryError(passwordHint);
  await setup(sql);
  const id = digest(input.token);
  const [row] = await sql`SELECT customer FROM gdc_access_requests WHERE digest=${id} AND expires>now()`;
  if (!row) throw expired;
  const hash = await bcrypt.hash(parsed.data, 12);
  await sql.begin(async (tx) => {
    const [changed] = await tx`UPDATE customer_users c SET password_hash=${hash},updated_at=CURRENT_TIMESTAMP
      FROM gdc_access_requests a WHERE c.active=1 AND a.customer=c.id AND c.email=a.address
      AND encode(sha256(convert_to(c.password_hash,'UTF8')),'hex')=a.version AND a.digest=${id} AND a.expires>now() RETURNING c.id`;
    if (!changed) throw expired;
    await tx`DELETE FROM gdc_access_requests WHERE customer=${changed.id}`;
  });
}
