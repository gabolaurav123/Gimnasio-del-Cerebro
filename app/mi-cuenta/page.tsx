import { currentProfile } from "../../lib/customer-onboarding";
import s from "../components/Accounts.module.css";
import { getCustomerAssistants, getCustomerEntitlements } from "../../db/customer-repository";
import { getCustomerSession } from "../../lib/customer-auth";
import { CustomerDashboard } from "../components/CustomerDashboard";

export const dynamic = "force-dynamic";
export default async function CustomerPage() {
  const session = await getCustomerSession();
  if (!session) return null;
  const [entitlements, assistants] = await Promise.all([
    getCustomerEntitlements(session.customerId),
    getCustomerAssistants(session.customerId),
  ]);
  const profile = await currentProfile();
  return (
    <>
      {profile && (
        <div className={s.banner}>
          <div>
            <strong>
              {profile.needsPassword ? "Te falta elegir una contraseña" : "Tus datos de contacto"}
            </strong>
            <div>
              {profile.needsPassword
                ? "Hacelo antes de cerrar sesión para volver a entrar desde cualquier dispositivo."
                : "Podés revisar tu correo, país y teléfono o cambiar tu contraseña."}
            </div>
          </div>
          <a href="/mi-cuenta/perfil">{profile.needsPassword ? "Completar mi cuenta" : "Editar mi perfil"}</a>
        </div>
      )}
      <CustomerDashboard entitlements={entitlements} assistants={assistants} />
    </>
  );
}
