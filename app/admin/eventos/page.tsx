import { getEvents } from "../../../db/repository";
import { requireAdminRole } from "../../../lib/admin-access";
import { BusinessManager } from "../../components/BusinessManager";
export default async function EventsAdminPage() { const session = await requireAdminRole(["SUPERADMIN", "EDITOR"]); const items = await getEvents(true); return <><div className="admin-page-heading"><div><span>Agenda pública</span><h1>Eventos</h1><p>Publica talleres y encuentros. Los eventos publicados también se muestran en las notificaciones del sitio.</p></div>{session.role === "SUPERADMIN" && <a href="/admin/reto-neurofitness" className="button button--outline">Historial de retos</a>}</div><section className="admin-card admin-card--flush"><BusinessManager kind="events" items={items} /></section></>; }
