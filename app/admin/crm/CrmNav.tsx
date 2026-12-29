import { CalendarDays, ClipboardList, ContactRound, MessagesSquare, Mail } from "lucide-react";
import s from "./crm.module.css";

export function CrmNav({
  active,
  total,
  mailing,
}: {
  active: "inscritos" | "directorio" | "consultas";
  total?: number | null;
  mailing?: boolean;
}) {
  return (
    <nav aria-label="Secciones del CRM" className={s.tabs} data-mailing={!!mailing}>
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
      {mailing && <a href="/admin/mailing">
        <Mail /><span>Mailing<small>Enviar desde el CRM</small></span>
      </a>}
    </nav>
  );
}
