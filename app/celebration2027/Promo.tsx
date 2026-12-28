import { ArrowUpRight, Radio } from "lucide-react";
import { end, start } from "../../lib/celebration/event";
import s from "./Promo.module.css";
export function CelebrationLink() {
  const now = new Date().getTime();
  if (now >= end) return null;
  const live = now >= start;
  return (
    <a className={s.banner} href="/celebration2027">
      <Radio size={19} aria-hidden="true" />
      <span>
        <small>30 de diciembre de 2026 · En vivo por YouTube</small>
        <b>GDC Celebration 2026–2027</b>
        <strong>Juntos hacia la Nueva Humanidad</strong>
      </span>
      <span>{live ? "Acceder al vivo" : "Inscribirme gratis"}</span>
      <ArrowUpRight size={18} aria-hidden="true" />
    </a>
  );
}
