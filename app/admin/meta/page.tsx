import { requireAdminRole } from "../../../lib/admin-access";
import { Meta } from "../tools/Meta";
export default async function MetaPage() {
  await requireAdminRole(["SUPERADMIN"]);
  return <Meta gym/>;
}
