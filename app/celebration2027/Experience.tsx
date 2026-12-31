"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Globe2,
  Play,
  Check,
  Copy,
  CalendarPlus,
  Share2,
  Video as Meeting,
  Download,
  Mail,
  ArrowUpRight,
} from "lucide-react";
import {
  base,
  calendar,
  end,
  hour,
  phase,
  program,
  recording,
  regions,
  share,
  start,
  stream,
  watch,
} from "../../lib/celebration/event";
import { Star, YouTube } from "./Shell";
import s from "./event.module.css";

function useClock(initial: number) {
  const [now, setNow] = useState(initial);
  const finished = now >= end;
  useEffect(() => {
    if (finished) return;
    const update = () => setNow(Date.now());
    const id = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [finished]);
  return now;
}
function useLocal() {
  const [zone, setZone] = useState("");
  useEffect(() => {
    const f = requestAnimationFrame(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"));
    return () => cancelAnimationFrame(f);
  }, []);
  return zone;
}

export function Animated() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || !("IntersectionObserver" in window)) return;
    const sections = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            const el = e.target as HTMLElement;
            el.animate(
              [
                { opacity: 0, transform: "translateY(24px)" },
                { opacity: 1, transform: "none" },
              ],
              {
                duration: 680,
                delay: Number(el.dataset.reveal) || 0,
                easing: "cubic-bezier(.21,.72,.2,1)",
                fill: "backwards",
              },
            );
            observer.unobserve(el);
          }
      },
      { rootMargin: "0px 0px -4%" },
    );
    sections.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
  return null;
}
export function Action({
  initial,
  video = "",
  place = "main",
}: {
  initial: number;
  video?: string;
  place?: "top" | "main" | "sticky" | "again";
}) {
  const state = phase(useClock(initial));
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (place !== "sticky") return;
    function position() {
      const target = document.getElementById("inscripcion"),
        hero = document.getElementById("portada");
      setVisible(
        !!target &&
          !!hero &&
          hero.getBoundingClientRect().bottom < 50 &&
          target.getBoundingClientRect().bottom < 0,
      );
    }
    position();
    window.addEventListener("scroll", position, { passive: true });
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
    };
  }, [place]);
  if (place === "sticky" && !visible) return null;
  const link = (
    <a
      href={state === "after" ? recording(video) : state === "before" ? "#inscripcion" : "/celebration2027/acceso"}
      target={state === "after" ? "_blank" : undefined}
      rel={state === "after" ? "noreferrer" : undefined}
      className={place === "top" ? s.headerButton : place === "sticky" ? s.float : s.cta}
    >
      {state === "after"
        ? place === "top" ? "Ver en YouTube" : "Ver la grabación"
        : state === "live"
          ? "Acceder al vivo"
          : place === "top"
            ? "Inscribirme gratis"
            : "Quiero participar gratis"}
      {place === "top" ? <ArrowUpRight size={17} /> : <ArrowRight size={21} />}
    </a>
  );
  return place === "sticky" ? <div className={s.dock}>{link}</div> : link;
}
export function Countdown({ initial }: { initial: number }) {
  const now = useClock(initial),
    state = phase(now);
  const t = Math.max(0, Math.floor((start - now) / 1000));
  return (
    <div className={s.counter}>
      <div className={s.wrap}>
        <div className={s.counterIntro}>
          <Star />
          <h2>
            {state === "before" ? (
              <>
                Cada vez más cerca
                <br />
                <i>de reencontrarnos</i>
              </>
            ) : state === "live" ? (
              "Ya estamos en vivo"
            ) : (
              "Gracias por celebrar con nosotros"
            )}
          </h2>
        </div>
        {state === "before" ? (
          <div className={s.time} role="timer" aria-label="Cuenta regresiva">
            {[Math.floor(t / 86400), Math.floor(t / 3600) % 24, Math.floor(t / 60) % 60, t % 60].map((n, i) => (
              <div key={i}>
                <b key={n}>{String(n).padStart(2, "0")}</b>
                <span>{["Días", "Horas", "Minutos", "Segundos"][i]}</span>
              </div>
            ))}
          </div>
        ) : (
          <a href="/celebration2027/acceso" className={s.cta}>
            Ir a YouTube <ArrowUpRight />
          </a>
        )}
        <a className={s.worldLink} href="#horarios">
          <Globe2 size={19} /> Horarios por país <ChevronDown size={17} />
        </a>
      </div>
    </div>
  );
}
export function Times() {
  const zone = useLocal();
  return (
    <section className={s.times} id="horarios">
      <div className={s.wrap} data-reveal="">
        <div className={s.titles}>
          <span className={s.kicker}>Miércoles 30 de diciembre</span>
          <h2>
            Un encuentro, <i>muchos lugares</i>
          </h2>
          <p className={s.local}>
            {zone && (
              <>
                <Globe2 size={17} /> En tu zona horaria, de {hour(zone)} a {hour(zone, 120)} ·{" "}
                {zone.split("/").pop()?.replaceAll("_", " ")}
              </>
            )}
          </p>
        </div>
        <div className={s.places}>
          {regions.map(([code, name, region]) => (
            <div key={name}>
              <img width={25} height={18} src={"/celebration/" + code + ".svg"} loading="lazy" alt="" />
              <span>{name}</span>
              <b>{hour(region)}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Video({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  if (open)
    return (
      <iframe
        className={s.video}
        src={
          "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&cc_load_policy=1&cc_lang_pref=es&rel=0"
        }
        title="Invitación de la Dra. Marisa Cardozo"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    );
  return (
    <button className={s.play} onClick={() => setOpen(true)}>
      <Play size={18} fill="currentColor" /> Ver la invitación de Marisa
    </button>
  );
}
export function Agenda({ replay = false }: { replay?: boolean }) {
  const local = useLocal();
  const [zone, setZone] = useState("");
  const agenda = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const openLinkedAgenda = () => {
      if (location.hash === "#programa" && agenda.current) {
        agenda.current.open = true;
        agenda.current.scrollIntoView();
      }
    };
    openLinkedAgenda();
    window.addEventListener("hashchange", openLinkedAgenda);
    return () => window.removeEventListener("hashchange", openLinkedAgenda);
  }, []);
  return (
    <details className={s.agenda} id="programa" ref={agenda}>
      <summary>
        <span>{replay ? "Programa original" : "Programa oficial"}</span>
        <small>{program.length} momentos{!replay && " · 2 horas"}</small>
        <ChevronDown />
      </summary>
      <div className={s.selectTime}>
        <label htmlFor="schedule">Ver horarios de</label>
        <select id="schedule" value={zone} onChange={(e) => setZone(e.target.value)}>
          <option value="">Colombia y Argentina</option>
          {local && <option value={local}>Mi zona horaria</option>}
          {regions.map(([, name, tz]) => (
            <option key={tz} value={tz}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <table>
        <thead>
          <tr>
            {zone ? (
              <th scope="col">Hora</th>
            ) : (
              <>
                <th scope="col">
                  <span>Colombia</span>
                  <abbr title="Colombia">CO</abbr>
                </th>
                <th scope="col">
                  <span>Argentina</span>
                  <abbr title="Argentina">AR</abbr>
                </th>
              </>
            )}
            <th scope="col">Actividad</th>
          </tr>
        </thead>
        <tbody>
          {program.map(([minute, name]) => (
            <tr key={minute}>
              <td>{hour(zone || regions[0][2], minute)}</td>
              {!zone && <td>{hour(regions[1][2], minute)}</td>}
              <td>{name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
const capacities = [
  ["Autoconciencia", "Reconocer lo que sentimos y cómo influye en nuestras decisiones."],
  ["Atención", "Elegir dónde ponemos el foco y practicar cómo volver a él."],
  ["Autogestión", "Hacer una pausa y elegir cómo responder a una emoción."],
  ["Aprendizaje", "Convertir lo que descubrimos en una práctica cotidiana."],
  ["Adaptabilidad", "Explorar alternativas cuando cambian las circunstancias."],
  ["Convivencia", "Escuchar a los demás y construir acuerdos, incluso en la diferencia."],
];
export function Orbit() {
  const [choice, select] = useState(0);
  return (
    <div className={s.orbitBox}>
      <div className={s.orbit}>
        <svg viewBox="0 0 400 320" aria-hidden="true">
          <circle cx="200" cy="160" r="129" />
          <path d="M200 31v258M85 95l230 130M85 225l230-130" />
        </svg>
        <div>
          GDC<small>2027</small>
        </div>
        {capacities.map(([name], i) => (
          <button key={name} type="button" aria-pressed={choice === i} onClick={() => select(i)}>
            {name}
          </button>
        ))}
      </div>
      <p aria-live="polite" key={choice}>
        {capacities[choice][1]}
      </p>
    </div>
  );
}
export function OpenAgenda({ nav = false }: { nav?: boolean }) {
  if (nav)
    return (
      <a href="#programa" onClick={() => document.getElementById("programa")?.setAttribute("open", "")}>
        Programa
      </a>
    );
  return (
    <a
      href="#programa"
      className={s.secondary}
      onClick={() => {
        document.getElementById("programa")?.setAttribute("open", "");
      }}
    >
      Ver programa <ChevronDown size={17} />
    </a>
  );
}
function RecoverLinks({ enrolled }: { enrolled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = new FormData(event.currentTarget).get("email");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/celebration2027/recuperar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }), signal: AbortSignal.timeout(15000),
      });
      const data = await response.json() as { ok?: boolean; error?: string };
      if (response.ok && data?.ok) setDone(true);
      else setError(data?.error || "No pudimos procesar tu solicitud. Probá de nuevo en unos minutos.");
    } catch {
      setError("No pudimos comprobar el reenvío. Revisá tu conexión. También podés entrar directamente por YouTube.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={s.recover} open={!enrolled} id="recuperar">
      <summary><Mail size={18} /> ¿No te llegó el correo? Recuperá tus enlaces</summary>
      <p>Usá el mismo correo con el que te inscribiste. Revisá también Spam y Promociones.</p>
      {done ? (
        <p role="status">Si te inscribiste con <strong>{address}</strong> y tu correo está habilitado, revisá tu bandeja en unos minutos. Esperá dos minutos entre solicitudes.{" "}
          <button onClick={() => setDone(false)}>Revisar el correo ingresado</button>
        </p>
      ) : (
        <form method="post" onSubmit={recover} action="/api/celebration2027/recuperar">
          <label>Correo de inscripción
            <input required type="email" value={address} onChange={event => setAddress(event.target.value)} autoComplete="email" name="email" maxLength={180} placeholder="nombre@ejemplo.com" />
          </label>
          <button disabled={busy} type="submit">{busy ? "Consultando…" : "Reenviar enlaces"}</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <small>Si el problema continúa, <a href="/contacto">contactá al equipo de GDC</a>.</small>
    </details>
  );
}

export function AccessTools({ video, zoom, initial, thanks }: { video: string; zoom: string; initial: number; thanks: boolean }) {
  const [copied, setCopied] = useState("");
  const now = useClock(initial);
  const zone = useLocal();
  if (now >= end) return (
    <>
      <p>El encuentro del 30 de diciembre de 2026 quedó grabado. Podés verlo gratis, sin inscripción.</p>
      <a className={s.cta} href={recording(video)} target="_blank" rel="noreferrer">
        <YouTube /> Ver la grabación <ArrowUpRight />
      </a>
    </>
  );
  return (
    <>
      <div className={s.accessHours}>
        <strong>Miércoles 30 de diciembre de 2026</strong>
        <span>12:00 Colombia · 14:00 Argentina · 18:00 España peninsular</span>
        {zone && (
          <span>
            En tu horario · {hour(zone)} – {hour(zone, 120)}
          </span>
        )}
      </div>
      {video ? (
        <a className={s.cta} href={stream(video)} target="_blank" rel="noreferrer">
          <YouTube />
          Acceder al evento en YouTube
          <ArrowUpRight />
        </a>
      ) : (
        <>
          <p>
            El enlace del vivo todavía no se publicó. Guardá el acceso en tu calendario. Cuando esté disponible, lo vas a encontrar aquí.
          </p>
          <a className={s.cta} href={watch("")} target="_blank" rel="noreferrer">
            <YouTube /> Ir al canal de YouTube <ArrowUpRight />
          </a>
        </>
      )}
      {now < end && (
        <>
          {zoom ? (
            <>
              <a className={s.meeting} href={zoom} target="_blank" rel="noreferrer">
                <Meeting size={19} /> Entrar por Zoom <ArrowUpRight size={18} />
              </a>
              <small>Ya podés entrar sin esperar el correo. Guardá el enlace de Zoom para tu uso personal.</small>
              <a className={s.saveAccess} download="GDC-Celebration-accesos.txt"
                href={"data:text/plain;charset=utf-8," + encodeURIComponent([
                  "GDC Celebration · 30 de diciembre de 2026",
                  "12:00 Colombia · 14:00 Argentina · 18:00 España peninsular",
                  "YouTube", stream(video), "Zoom · Acceso personal, no compartir", zoom, "Horarios", base + "/acceso",
                ].join("\r\n"))}>
                <Download size={16} /> Guardar mis enlaces
              </a>
            </>
          ) : video && (
            <div className={s.zoomChoices}>
              <a href="/login?next=/celebration2027/acceso">Ingresar con mi cuenta para ver Zoom <ArrowUpRight size={16} /></a>
              <a href="/celebration2027/inscripcion">Completar la inscripción <ArrowUpRight size={16} /></a>
            </div>
          )}
          {video && <RecoverLinks enrolled={!!zoom} />}
          <div className={s.tools}>
            <a href={calendar} target="_blank" rel="noreferrer">
              <CalendarPlus size={18} /> Google Calendar
            </a>
            <a href="/celebration2027/calendar.ics" download>
              <Download size={18} /> Apple y Outlook (.ics)
            </a>
            <a href={share} target="_blank" rel="noreferrer">
              <Share2 size={18} /> Invitar por WhatsApp
            </a>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(base);
                  setCopied("Enlace copiado");
                } catch {
                  setCopied(base);
                }
              }}
            >
              {copied === "Enlace copiado" ? <Check size={17} /> : <Copy size={17} />} Copiar invitación
            </button>
          </div>
          <small role="status">{copied}</small>
        </>
      )}
      {thanks && <p>Gracias por ser parte de este camino hacia la Nueva Humanidad.</p>}
    </>
  );
}
export function RegistrationGate({ initial, children }: { initial: number; children: ReactNode }) {
  const now = useClock(initial);
  return now < end ? (
    <>
      {now >= start && (
        <a href="/celebration2027/acceso" className={s.cta}>
          Acceder al vivo <ArrowUpRight />
        </a>
      )}
      {children}
    </>
  ) : (
    <div className={s.titles}>
      <h2>
        Gracias por <i>acompañarnos</i>
      </h2>
      <p>Las inscripciones finalizaron el 30 de diciembre.</p>
      <Action initial={initial} />
    </div>
  );
}

export function GuestDeck({ children, count }: { children: ReactNode; count: number }) {
  const deck = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  function move(step: number) {
    const area = deck.current;
    if (!area) return;
    const card = area.children[index + step] as HTMLElement;
    if (card)
      area.scrollTo({
        left: card.offsetLeft - (area.children[0] as HTMLElement).offsetLeft,
        behavior: window.matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth",
      });
  }
  return (
    <>
      <div className={s.controls}>
        <button type="button" aria-label="Invitado anterior" onClick={() => move(-1)} disabled={!index}>
          <ArrowLeft size={20} />
        </button>
        <span aria-live="polite">
          {index + 1} de {count}
        </span>
        <button
          type="button"
          aria-label="Invitado siguiente"
          onClick={() => move(1)}
          disabled={index === count - 1}
        >
          <ArrowRight size={20} />
        </button>
      </div>
      <div
        className={s.grid}
        ref={deck}
        onScroll={(event) => {
          const area = event.currentTarget;
          const stride =
            (area.children[1] as HTMLElement).offsetLeft - (area.children[0] as HTMLElement).offsetLeft;
          if (stride > 0)
            setIndex(
              area.scrollLeft + area.clientWidth >= area.scrollWidth - 2
                ? count - 1
                : Math.max(0, Math.min(count - 1, Math.round(area.scrollLeft / stride))),
            );
        }}
      >
        {children}
      </div>
    </>
  );
}
