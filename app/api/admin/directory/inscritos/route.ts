import { access, failure, json } from "../../../../../lib/inbox/http";
import { listRegistrations, prepare } from "../../../../../lib/celebration/store";
import { mailStatus } from "../../../../../lib/campaigns/email";

export async function GET(request: Request) {
  try {
    const { sql, admin } = await access(request);
    await prepare(sql);
    const [rows, mail] = await Promise.all([listRegistrations(sql), mailStatus(sql)]);
    return json({ rows, admin, ready: mail.ready });
  } catch (error) {
    return failure(error);
  }
}
