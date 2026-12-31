import { ArrowUpRight, CirclePlay, Radio } from "lucide-react";
import { motto, phase, title } from "../../lib/celebration/event";
import s from "./Promo.module.css";
export function CelebrationLink({ now }: { now: number }) {
  const stage = phase(now);
  const replay = stage === "after";
  const Icon = replay ? CirclePlay : Radio;
  return (
    <a className={s.banner} href="/celebration2027">
      <Icon size={19} aria-hidden="true" />
      <span>
        <small>30 de diciembre de 2026 · {replay ? "Grabación en YouTube" : "En vivo por YouTube"}</small>
        <b>{title}</b>
        <strong>{motto}</strong>
      </span>
      <span>{replay ? "Reviví el evento" : stage === "live" ? "Acceder al vivo" : "Inscribirme gratis"}</span>
      <ArrowUpRight size={18} aria-hidden="true" />
    </a>
  );
}
