import { getTrainings } from "../../../db/repository";
import { ContentManager } from "../../components/AdminUI";
import { requireAdminRole } from "../../../lib/admin-access";
export default async function AdminTrainings() { await requireAdminRole(["SUPERADMIN", "EDITOR"]); const trainings = await getTrainings(true); return <><div className="admin-page-heading"><div><span>Catálogo actual</span><h1>Entrenamientos</h1><p>Organiza los programas, cursos, neuroretos y talleres por categoría y estado.</p></div><a href="/admin/eventos" className="button button--outline">Gestionar eventos</a></div><section className="admin-card admin-card--flush"><ContentManager kind="trainings" trainings={trainings} /></section></>; }
