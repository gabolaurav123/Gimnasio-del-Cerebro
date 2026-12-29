import { requireAdminRole } from "../../../../lib/admin-access";
import Registrations from "./Registrations";

export default async function RegistrationPage() {
  await requireAdminRole(["SUPERADMIN", "COMERCIAL"]);
  return <Registrations />;
}
