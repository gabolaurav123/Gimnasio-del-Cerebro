import { ArrowUpRight, Radio } from "lucide-react";
import { end, start } from "../../lib/celebration/event";
import s from "./Promo.module.css";
export function CelebrationLink({ full = false }: { full?: boolean }) {
  const now = new Date().getTime();
  if (now >= end) return null;
  const live = now >= start;
  return (
    <a className={full ? s.banner : s.pill} href="/celebration2027">
      <Radio size={19} aria-hidden="true" />
      <span>
        {full && <small>30 de diciembre de 2026 · En vivo por YouTube</small>}
        <b>GDC Celebration 2026–2027</b>
        {full && <strong>Juntos hacia la Nueva Humanidad</strong>}
        {!full && <span> · {live ? "En vivo" : "30 dic"}</span>}
      </span>
      {full && <span>{live ? "Acceder al vivo" : "Inscribirme gratis"}</span>}
      <ArrowUpRight size={18} aria-hidden="true" />
    </a>
  );
}
