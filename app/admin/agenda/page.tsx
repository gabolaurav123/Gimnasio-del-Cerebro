import { getAppointments } from "../../../db/repository";
import { getAppointmentBlocks } from "../../../db/scheduling";
import { requireAdminRole } from "../../../lib/admin-access";

import { AppointmentBlockManager, AppointmentTable } from "../../components/BusinessManager";

export default async function AgendaPage() {
  await requireAdminRole(["SUPERADMIN", "COMERCIAL"]);
  const [appointments, blocks] = await Promise.all([getAppointments(), getAppointmentBlocks()]);
  return <><div className="admin-page-heading"><div><span>Mi jornada</span><h1>Citas y disponibilidad</h1><p>Gestiona las reservas de la agenda pública y define cuándo puedes atender.</p></div><a className="button button--primary" href="/agenda">Ver agenda pública</a></div><section className="admin-card admin-card--flush"><div className="admin-card__heading admin-card__heading--padded"><div><h2>Citas solicitadas</h2><p>Confirma, completa o cancela las solicitudes recibidas.</p></div></div><AppointmentTable appointments={appointments} /></section><section className="admin-card admin-card--flush"><div className="admin-card__heading admin-card__heading--padded"><div><h2>Disponibilidad y turnos bloqueados</h2><p>Los turnos ocupados se cierran automáticamente. Desde aquí puedes bloquear o reabrir rangos manualmente.</p></div></div><AppointmentBlockManager blocks={blocks} /></section></>;
}
