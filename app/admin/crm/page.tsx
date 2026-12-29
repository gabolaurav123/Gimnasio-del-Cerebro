import { getContacts, getSalesTeam } from "../../../db/repository";
import { requireAdminRole } from "../../../lib/admin-access";
import { Contacts } from "../tools/Contacts";
import { CrmTable } from "../../components/AdminUI";

import { registrationTotal } from "../../../lib/celebration/store";
import { CrmNav } from "./CrmNav";

type Params = { vista?: string; contacto?: string; estado?: string };
export default async function CrmPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireAdminRole(["SUPERADMIN", "COMERCIAL"]);
  const { vista, contacto, estado } = await searchParams;
  const total = await registrationTotal().catch(() => null);
  if (vista !== "consultas") {
    return (
      <>
        <CrmNav active="directorio" total={total} mailing={user.role === "SUPERADMIN"} />
        <Contacts
          gym
          follow={false}
          target={typeof contacto === "string" ? contacto : ""}
          fresh={estado === "Nuevo"}
        />
      </>
    );
  }
  const [contacts, team] = await Promise.all([getContacts(), getSalesTeam()]);
  return (
    <>
      <CrmNav active="consultas" total={total} mailing={user.role === "SUPERADMIN"} />
      <div id="consultas" className="admin-page-heading">
        <div>
          <span>Formulario de contacto</span>
          <h1>Consultas de la web</h1>
          <p>
            Abrí una consulta para asignar un responsable, anotar el avance y programar el próximo contacto.
          </p>
        </div>
        <a className="button button--primary" href="/admin/agenda">
          Ver citas
        </a>
      </div>
      <section className="admin-card admin-card--flush">
        <CrmTable contacts={contacts} team={team} />
      </section>
    </>
  );
}
