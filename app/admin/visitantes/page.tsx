import { requireAdminRole } from "../../../lib/admin-access";
import { VisitDashboard } from "./VisitDashboard";

export default async function ReportPage() {
  await requireAdminRole(["SUPERADMIN"]);
  return <VisitDashboard />;
}
