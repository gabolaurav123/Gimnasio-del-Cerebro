"use client";

import { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import type { Testimonial } from "../../db/repository";
import { SectionEyebrow } from "./SiteChrome";

function getYouTubeId(url: string) {
  try {
    const parsed = new URL(url);
    if (!["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(parsed.hostname)) return null;
    const id = parsed.hostname === "youtu.be" ? parsed.pathname.slice(1) : /^\/(shorts|embed)\//.test(parsed.pathname) ? parsed.pathname.split("/")[2] : parsed.searchParams.get("v");
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function TestimonialStories({ testimonials }: { testimonials: Testimonial[] }) {
  const [active, setActive] = useState<Testimonial | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!active) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const dialog = dialogRef.current;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [active]);

  if (!testimonials.length) return null;
  const activeVideoId = active ? getYouTubeId(active.videoUrl) : null;

  return (
    <section className="stories-section" aria-labelledby="stories-title">
      <div className="shell">
        <div className="stories-heading">
          <div>
            <SectionEyebrow>Experiencias compartidas</SectionEyebrow>
            <h2 id="stories-title">Historias reales.<br /><em>Resultados reales.</em></h2>
          </div>
          <p>Conoce las experiencias publicadas por personas que han participado en los entrenamientos de Gimnasio del Cerebro.</p>
        </div>
        <div className="stories-track">
          {testimonials.map((testimonial, index) => (
            <button className="story-card" type="button" onClick={() => setActive(testimonial)} aria-label={`Reproducir ${testimonial.name}`} key={testimonial.id}>
              <img src={testimonial.thumbnail} alt="" width={540} height={960} loading="lazy" />
              <span className="story-card__shade" />
              <span className="story-card__number">{String(index + 1).padStart(2, "0")}</span>
              <span className="story-card__play"><Play fill="currentColor" /></span>
              <span className="story-card__copy">
                <small>{testimonial.program ?? "Historia real"}</small>
                <strong>{testimonial.name}</strong>
              </span>
            </button>
          ))}
        </div>
      </div>

      {active && (
        <dialog className="video-modal" ref={dialogRef} aria-label={active.name} onCancel={(event) => { event.preventDefault(); setActive(null); }}>
          <div className="video-modal__panel">
            <div className="video-modal__heading">
              <div><span>{active.program ?? "Historia real"}</span><strong>{active.name}</strong></div>
              <button type="button" onClick={() => setActive(null)} aria-label="Cerrar video"><X /></button>
            </div>
            {activeVideoId ? <div className="video-modal__frame">
              <iframe src={`https://www.youtube-nocookie.com/embed/${activeVideoId}?autoplay=1&rel=0`} title={active.name} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            </div> : <p className="video-modal__fallback">Este video no está disponible para reproducir aquí. Puedes cerrar esta ventana y explorar las demás experiencias.</p>}
          </div>
        </dialog>
      )}
    </section>
  );
}
