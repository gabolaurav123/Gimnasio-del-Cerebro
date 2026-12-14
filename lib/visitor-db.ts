import { getDb } from "../db";

export async function queryVisits<T extends Record<string, unknown>>(statement: string, values: string[] = []) {
  const db = await getDb();
  if (db.dialect !== "postgres") throw new Error("Las estadísticas requieren PostgreSQL.");
  return (await db.prepare(statement).bind(...values).all<T>()).results;
}
