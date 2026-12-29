import { CalendarDays, ClipboardList, ContactRound, MessagesSquare } from "lucide-react";
import s from "./crm.module.css";

export function CrmNav({
  active,
  total,
}: {
  active: "inscritos" | "directorio" | "consultas";
  total?: number | null;
}) {
  return (
    <nav aria-label="Secciones del CRM" className={s.tabs}>
      <a href="/admin/crm/inscritos" aria-current={active === "inscritos" ? "page" : undefined}>
        <ClipboardList />
        <span>
          Inscritos al formulario<small>GDC Celebration</small>
        </span>
        {total != null && <b>{total.toLocaleString("es-AR")}</b>}
      </a>
      <a href="/admin/crm" aria-current={active === "directorio" ? "page" : undefined}>
        <ContactRound />
        <span>
          Contactos<small>Todos los orígenes</small>
        </span>
      </a>
      <a href="/admin/crm?vista=consultas" aria-current={active === "consultas" ? "page" : undefined}>
        <MessagesSquare />
        <span>
          Consultas<small>Asignación y seguimiento</small>
        </span>
      </a>
      <a href="/admin/agenda">
        <CalendarDays />
        <span>
          Citas<small>Abrir agenda</small>
        </span>
      </a>
    </nav>
  );
}
