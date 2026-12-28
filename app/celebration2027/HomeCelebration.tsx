"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Clock3, X } from "lucide-react";
import { useCampaignOrigin } from "./origin";
import { end, motto, phase, start, startsAt, title } from "../../lib/celebration/event";
import { YouTube } from "./Shell";
import s from "./HomeCelebration.module.css";

const landing = "/celebration2027";

export function HomeCelebration({ initial }: { initial: number }) {
  const [stage, setStage] = useState(() => phase(initial));
  const dialog = useRef<HTMLDialogElement>(null);
  const banner = useRef<HTMLAnchorElement>(null);
  const active = stage !== "after";
  const live = stage === "live";
  useCampaignOrigin(active);

  const label = live ? "Acceder al vivo" : "Inscribirme gratis";

  useEffect(() => {
    if (!active) return;
    let timer: number;
    const update = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      setStage(phase(now));
      if (now < end) {
        const next = now < start ? start : end;
        timer = window.setTimeout(update, Math.min(next - now, 2_147_483_647));
      }
    };
    const id = window.requestAnimationFrame(update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.cancelAnimationFrame(id);
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active]);

  useEffect(() => {
    const el = dialog.current;
    if (!active || !el) return;
    function open() {
      if (el?.isConnected && !el.open && Date.now() < end) {
        el.showModal();
        el.querySelector("h2")?.focus({ preventScroll: true });
      }
    }
    const onReturn = (event: PageTransitionEvent) => {
      if (event.persisted) open();
    };
    const onBackdrop = (event: MouseEvent) => {
      if (event.target === el) el.close();
    };
    open();
    el.addEventListener("click", onBackdrop);
    window.addEventListener("pageshow", onReturn);
    return () => {
      el.removeEventListener("click", onBackdrop);
      window.removeEventListener("pageshow", onReturn);
      el.close();
    };
  }, [active]);

  if (!active) return null;

  return (
    <>
      <dialog
        ref={dialog}
        className={s.invite}
        aria-labelledby="celebration-title"
        aria-describedby="celebration-when"
        onClose={(e) => {
          if (!e.currentTarget.open) banner.current?.focus({ preventScroll: true });
        }}
      >
        <div className={s.poster}>
          <button
            type="button"
            className={s.close}
            aria-label="Cerrar invitación"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden="true" size={20} />
          </button>
          <div className={s.sky}>
            <div className={s.brand}>
              <img src="/celebration/gdc.webp" alt="" width={40} height={40} />
              Gimnasio del Cerebro presenta
            </div>
            <h2 id="celebration-title" tabIndex={-1}>
              GDC <span>Celebration</span>
              <small>2026 — 2027</small>
            </h2>
          </div>
          <div className={s.details}>
            <p className={s.motto}>{motto}</p>
            <p className={s.host}>Con la Dra. Marisa Cardozo y amigos</p>
            <div className={s.date} id="celebration-when">
              <time dateTime={startsAt}>
                <CalendarDays />
                30 de diciembre de 2026
              </time>
              <span>
                <Clock3 />
                12:00 Colombia · 14:00 Argentina
              </span>
            </div>
            <div className={s.stream}>
              <YouTube />
              {live ? "En vivo ahora" : "En vivo por YouTube"} · 2 horas
            </div>
            <a href={live ? landing + "/acceso" : landing + "/inscripcion"} className={s.action}>
              {label} <ArrowRight aria-hidden="true" size={20} />
            </a>
            <div className={s.links}>
              <a href={landing}>Ver el programa</a>
              <a href="/login?mode=register">Crear cuenta GDC</a>
            </div>
            <button type="button" className={s.continue} onClick={() => dialog.current?.close()}>
              Seguir al inicio
            </button>
          </div>
        </div>
      </dialog>
      <a ref={banner} href={live ? landing + "/acceso" : landing + "#inscripcion"} className={s.strip}>
        <span className={s.inner}>
          <span className={s.summary}>
            <b>{title}</b>
            <span>{live ? "En vivo ahora" : "30 de diciembre"} · YouTube</span>
          </span>
          <span className={s.action}>
            {label} <ArrowRight aria-hidden="true" size={17} />
          </span>
        </span>
      </a>
    </>
  );
}
