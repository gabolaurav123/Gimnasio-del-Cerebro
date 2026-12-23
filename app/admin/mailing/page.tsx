import { requireAdminRole } from "../../../lib/admin-access";
import CampaignPanel from "../campanas/CampaignPanel";
export default async function MailingPage() {
  await requireAdminRole(["SUPERADMIN"]);
  return <CampaignPanel key="mailing" channel="email" />;
}
