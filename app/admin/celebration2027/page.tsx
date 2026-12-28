import { requireAdminRole } from "../../../lib/admin-access";
import Panel from "./Panel";
export const dynamic = "force-dynamic";
export default async function CelebrationAdmin() {
  await requireAdminRole(["SUPERADMIN"]);
  return <Panel />;
}
