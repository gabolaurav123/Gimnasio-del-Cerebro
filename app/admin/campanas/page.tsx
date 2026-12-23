import { requireAdminRole } from "../../../lib/admin-access";
import CampaignPanel from "./CampaignPanel";
export default async function CampaignPage() {
  await requireAdminRole(["SUPERADMIN"]);
  return <CampaignPanel key="whatsapp" channel="whatsapp" />;
}
