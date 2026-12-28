import { ArrowUpRight } from "lucide-react";
import s from "./event.module.css";
export function Brand() {
  return (
    <a className={s.brand} href="/" aria-label="Gimnasio del Cerebro · Inicio">
      <img width="58" height="58" alt="" src="/celebration/gdc.webp" />
      <span>
        Gimnasio<small>del Cerebro</small>
      </span>
    </a>
  );
}
export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.wrap}>
        <Brand />
        <span>© 2026 Gimnasio del Cerebro</span>
        <a href="/privacidad">Privacidad</a>
        <a href="/contacto">
          Contacto <ArrowUpRight size={15} />
        </a>
      </div>
    </footer>
  );
}
export function Star() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      <path d="M16 0Q17.7 14.4 32 16Q17.7 17.6 16 32Q14.3 17.6 0 16Q14.3 14.4 16 0Z" />
    </svg>
  );
}
export function YouTube() {
  return (
    <svg width="27" height="22" viewBox="0 0 28 20" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M4 1Q14-.1 24 1Q27 1.5 27.5 5Q28.2 10 27.5 15Q27 18.5 24 19Q14 20 4 19Q1 18.5 .5 15Q-.2 10 .5 5Q1 1.5 4 1ZM11 5.6v8.8l7.6-4.4z"
      />
    </svg>
  );
}
