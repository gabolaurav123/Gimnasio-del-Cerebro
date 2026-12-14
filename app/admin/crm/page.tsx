import { getContacts, getSalesTeam } from "../../../db/repository";
import { requireAdminRole } from "../../../lib/admin-access";
import { CrmTable } from "../../components/AdminUI";

export default async function CrmPage() {
  await requireAdminRole(["SUPERADMIN", "COMERCIAL"]);
  const [contacts, team] = await Promise.all([getContacts(), getSalesTeam()]);
  return <><div className="admin-page-heading"><div><span>Mi jornada</span><h1>Contactos</h1><p>Abre una consulta para asignar un responsable, anotar el avance y programar el próximo contacto.</p></div><a className="button button--primary" href="/admin/agenda">Ver citas</a></div>
    <section className="admin-card admin-card--flush"><CrmTable contacts={contacts} team={team} /></section></>;
}
