import type { DB, Tx } from "./contacts";

// The Email API counts one email per destination. All confirmed campaigns and
// the administrator's fixed-address simulator use the same persistent counter.
export const daily = 100;
export const monthly = 3000;
export type WaitReason = "daily" | "monthly" | "rate";
export class MailWait extends Error {
  reason: WaitReason;
  seconds: number;
  constructor(reason: WaitReason, seconds = 60) {
    super(reason === "monthly" ? "Cupo mensual de Resend agotado." :
      reason === "daily" ? "Cupo diario de Resend agotado." : "Resend pidió espaciar las solicitudes.");
    this.reason = reason;
    this.seconds = seconds;
  }
}
export function fromLimit(code: string, after: string | null) {
  if (code === "daily_quota_exceeded") return new MailWait("daily");
  if (code === "monthly_quota_exceeded") return new MailWait("monthly");
  return new MailWait("rate", Math.max(30, Math.min(86400, Number(after) || 60)));
}

export async function budget(sql: DB | Tx) {
  const [row] = await sql`WITH utc AS (SELECT (now() AT TIME ZONE 'UTC')::date AS today)
    SELECT coalesce(sum(used) FILTER (WHERE day=today),0)::int AS today_used,
      coalesce(sum(used),0)::int AS month_used,
      coalesce(bool_or(last_probe > now() - interval '60 seconds'),false) AS recent
    FROM crm_mail_usage,utc WHERE day BETWEEN date_trunc('month',today)::date AND today`;
  return { daily, monthly, today: Number(row.today_used), month: Number(row.month_used), recent: !!row.recent };
}

// Call while claiming the pending item, so separate workers cannot spend one place twice.
export async function claim(tx: Tx, probe = false) {
  await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':mail-budget'))`;
  const limit = await budget(tx);
  if (limit.month >= monthly) return new MailWait("monthly");
  if (limit.today >= daily) return new MailWait("daily");
  if (probe && limit.recent) return new MailWait("rate");
  const [row] = await tx`INSERT INTO crm_mail_usage (day,used,last_probe)
    VALUES ((now() AT TIME ZONE 'UTC')::date,1,CASE WHEN ${probe} THEN now() END)
    ON CONFLICT (day) DO UPDATE SET used=crm_mail_usage.used+1,
      last_probe=coalesce(excluded.last_probe,crm_mail_usage.last_probe)
    RETURNING day::text AS day`;
  return row.day as string;
}
export async function release(tx: DB | Tx, day: string) {
  await tx`UPDATE crm_mail_usage SET used=greatest(0,used-1) WHERE day=${day}::date`;
}

export async function deferMail(tx: Tx, wait: MailWait) {
  // A shared Resend quota must not block campaigns sent through WhatsApp.
  const until = wait.reason === "daily"
    ? tx`(date_trunc('day',now() AT TIME ZONE 'UTC')+interval '1 day 1 minute') AT TIME ZONE 'UTC'`
    : wait.reason === "monthly"
      ? tx`(date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month 1 minute') AT TIME ZONE 'UTC'`
      : tx`now()+${wait.seconds}::integer*interval '1 second'`;
  await tx`UPDATE crm_campaigns SET resume_after=${until},note=${wait.message},updated=now()
    WHERE status='running' AND spec::jsonb->>'channel'='email'
      AND (resume_after IS NULL OR resume_after<${until})`;
}
