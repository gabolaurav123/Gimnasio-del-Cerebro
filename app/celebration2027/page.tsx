import type { Metadata } from "next";
import {
  AudioLines,
  Award,
  BookOpen,
  Brain,
  CalendarDays,
  ChevronDown,
  CircleDot,
  Clock3,
  Flower2,
  Gift,
  Heart,
  Mic2,
  Music2,
  Plus,
  Share2,
  Wind,
  Wine,
  Globe2,
  ArrowDown,
} from "lucide-react";
import { base, end, endsAt, motto, shareRecording, startsAt, stream, title } from "../../lib/celebration/event";
import { getMedia } from "../../lib/celebration/store";
import { guests, questions, replayQuestions } from "./people";
import { Brand, Star, Footer, YouTube } from "./Shell";
import { Action, Agenda, Animated, Countdown, OpenAgenda, Orbit, GuestDeck, Times, Video } from "./Experience";
import { Registration } from "./Registration";
import s from "./event.module.css";

export const dynamic = "force-dynamic";
const description =
  "GDC Celebration del 30 de diciembre de 2026. Música, meditación y filosofía con la Dra. Marisa Cardozo y amigos. Acceso gratuito por YouTube.";
const cover = "https://gimnasiodelcerebro.com/celebration/celebration-2027.jpg";
export const metadata: Metadata = {
  title: { absolute: title + " · Evento gratuito" },
  description,
  alternates: { canonical: base },
  openGraph: {
    title: motto,
    description: "GDC Celebration · 30 de diciembre de 2026 · Acceso gratuito por YouTube",
    url: base,
    type: "website",
    locale: "es_AR",
    images: [{ url: cover, width: 1200, height: 630, alt: title + " · " + motto }],
  },
  twitter: { card: "summary_large_image", title, description, images: [cover] },
};
const schema = {
  "@context": "https://schema.org",
  "@type": "Event",
  name: title,
  url: base,
  image: cover,
  description,
  startDate: startsAt,
  endDate: endsAt,
  eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
  location: { "@type": "VirtualLocation", url: base + "/acceso" },
  isAccessibleForFree: true,
  organizer: { "@type": "Organization", name: "Gimnasio del Cerebro", url: "https://gimnasiodelcerebro.com/" },
  performer: { "@type": "Person", name: "Dra. Marisa Cardozo" },
};
const activities = [
  [Wind, "Respiración consciente"],
  [Flower2, "Meditación budista"],
  [BookOpen, "Filosofía y sabiduría"],
  [Music2, "Música y canto en vivo"],
  [AudioLines, "Experiencias sonoras"],
  [CircleDot, "Baño de gong"],
  [Heart, "Conexión con nuestra esencia"],
  [Award, "Reconocimientos especiales"],
  [Gift, "Sorteos y regalos"],
  [Brain, "Presentación GDC 2027"],
  [Mic2, "Himno colectivo"],
  [Wine, "Gran brindis internacional"],
] as const;
export default async function Celebration() {
  const media = await getMedia();
  const now = new Date().getTime();
  const replay = now >= end;
  const action = { initial: now, video: media.video };
  return (
    <main className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <Animated />
      <section className={s.hero} id="portada">
        <picture className={s.earth}>
          <source media="(max-width:700px)" srcSet="/celebration/amanecer-small.webp" />
          <img src="/celebration/amanecer.webp" alt="" width="1860" height="846" fetchPriority="high" />
        </picture>
        <div className={s.stars} aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <span
              key={i}
              style={{
                top: ((i * 61 + 7) % 84) + "%",
                left: ((i * 43 + 18) % 97) + "%",
                animationDelay: -i * 1.7 + "s",
              }}
            >
              <Star />
            </span>
          ))}
        </div>
        <header className={s.header}>
          <div className={s.wrap}>
            <Brand />
            <nav aria-label="Celebration">
              <a href="#invitados">Invitados</a>
              <OpenAgenda nav />
              {replay ? <a href="#experiencia">Experiencias</a> : <a href="#horarios">Horarios</a>}
              <a href="#preguntas">Preguntas</a>
            </nav>
            <Action place="top" {...action} />
          </div>
        </header>
        <div className={s.heroContent + " " + s.wrap}>
          <div className={s.heroText}>
            <div className={s.present}>
              <span />
              Gimnasio del Cerebro presenta
            </div>
            <h1>
              <span className={s.gdc}>GDC</span> <span className={s.celebrate}>Celebration</span>{" "}
              <span className={s.year}>
                <Star />
                2026 <span /> 2027
                <Star />
              </span>
            </h1>
            <p className={s.motto}>Juntos hacia la Nueva Humanidad</p>
            <p className={s.host}>
              Dra. Marisa Cardozo <span>y amigos</span>
            </p>
            <div className={s.details}>
              <span>
                <CalendarDays />
                30 de diciembre de 2026
              </span>
              <span>
                <YouTube />
                {replay ? "Grabación en YouTube" : media.video ? (
                  <a href={stream(media.video)} className={s.stream} target="_blank" rel="noreferrer">
                    En vivo por YouTube ↗
                  </a>
                ) : "En vivo por YouTube"}
              </span>
              {!replay && <span><Clock3 />2 horas</span>}
            </div>
            <div className={s.actions}>
              <Action {...action} />
              <OpenAgenda />
            </div>
            <p className={s.micro}>
              <Globe2 size={14} /> {replay ? "Acceso gratuito" : "Evento internacional"} <b>·</b> {replay ? "Sin inscripción" : "Inscripción gratuita"}
            </p>
          </div>
          <a href={replay ? "#invitados" : "#horarios"} className={s.discover} aria-label={replay ? "Conocer a los invitados" : "Descubrir los horarios"}>
            <ArrowDown size={21} />
          </a>
        </div>
      </section>
      {replay ? (
        <section className={s.counter} id="inscripcion">
          <div className={s.wrap} id="horarios">
            <div className={s.counterIntro}>
              <Star />
              <h2>Gracias por celebrar <i>con nosotros.</i></h2>
            </div>
            <a className={s.secondary} href={shareRecording} target="_blank" rel="noreferrer">
              <Share2 size={18} /> Compartir por WhatsApp
            </a>
          </div>
        </section>
      ) : (
        <>
          <Countdown initial={now} />
          <Registration now={now} />
        </>
      )}
      <div className={s.flow}>
        {!replay && <Times />}
        <section className={s.letter}>
          <div className={s.wrap}>
            <div className={s.portrait} data-reveal="">
              <img
                src="/celebration/marisa.webp"
                alt="Dra. Marisa Cardozo"
                loading="lazy"
                width={810}
                height={1149}
              />
              <div>
                <strong>Dra. Marisa Cardozo</strong>
                <span>Fundadora del Gimnasio del Cerebro</span>
              </div>
              {media.invitation && <Video id={media.invitation} />}
            </div>
            <div className={s.story} data-reveal="90">
              <span className={s.kicker}>{replay ? "La invitación original de Marisa" : "Una invitación de Marisa"}</span>
              <h2>
                Si alguna vez fuiste parte de nuestra historia, <i>este encuentro también es para vos.</i>
              </h2>
              <p>
                Quizás hace tiempo que no nos vemos. Quizás alguna vez entrenaste con nosotros, participaste de
                un taller, una consulta, una formación o una experiencia que dejó una huella en tu vida.
              </p>
              <p>
                Hoy queremos volver a encontrarnos. Queremos agradecerte por haber sido parte del camino del
                Gimnasio del Cerebro y compartir con vos una nueva etapa de nuestra misión.
              </p>
              <p>
                Y si todavía no nos conocés, queremos darte la bienvenida. Este encuentro está abierto a quienes
                desean vivir con mayor conciencia, desarrollar sus capacidades y construir una humanidad más
                comprensiva, responsable y amorosa.
              </p>
              <p>No importa desde qué lugar del mundo nos acompañes. Hoy nos une un mismo propósito.</p>
              <b>¡Celebremos juntos la vida!</b>
            </div>
          </div>
        </section>
        <section id="invitados" className={s.guests}>
          <div className={s.wrap}>
            <div className={s.titles} data-reveal="">
              <span className={s.kicker}>Nuestros invitados internacionales</span>
              <h2>
                Diferentes caminos, <i>un mismo propósito</i>
              </h2>
              <blockquote>
                “He reunido a grandes amigos que admiro profundamente por el servicio que realizan a la
                humanidad. Desde diferentes culturas, disciplinas y lugares del planeta, compartiremos nuestros
                talentos, conocimientos y experiencias para celebrar juntos el comienzo de una nueva etapa.”
                <cite>Dra. Marisa Cardozo</cite>
              </blockquote>
            </div>
            <GuestDeck count={guests.length}>
              {guests.map(([image, name, place, bio, talk], i) => (
                <article key={image} data-reveal={(i % 3) * 58}>
                  <div className={s.headshot}>
                    <img
                      loading="lazy"
                      width={170}
                      height={170}
                      src={"/celebration/" + image + ".webp"}
                      alt={name}
                      data-guest={image}
                    />
                  </div>
                  <small>{place}</small>
                  <h3>{name}</h3>
                  <p>{bio}</p>
                  <strong>{talk}</strong>
                </article>
              ))}
            </GuestDeck>
            <p className={s.moderator}>
              <Mic2 size={23} />
              <span>
                <b>Heydi</b> · Presentadora y moderadora del encuentro, líder de los neuroentrenadores del
                Gimnasio del Cerebro.
              </span>
            </p>
          </div>
        </section>
        <section className={s.experience} id="experiencia">
          <div className={s.wrap}>
            <div className={s.titles} data-reveal="">
              <span className={s.kicker}>Una experiencia compartida</span>
              <h2>
                {replay ? <>Así vivimos <i>la celebración</i></> : <>¿Qué vamos a vivir <i>durante estas dos horas?</i></>}
              </h2>
              <p>
                Te invitamos a respirar, escuchar, reflexionar, cantar, participar, agradecer y celebrar.
                Preparate para cultivar la presencia, compartir sabiduría y renovar tu intención de vivir con
                más conciencia.
              </p>
            </div>
            <div className={s.activities}>
              {activities.map(([Icon, label], i) => (
                <div key={label} data-reveal={(i % 3) * 50}>
                  <Icon strokeWidth={1.4} />
                  {label}
                </div>
              ))}
            </div>
            <Agenda replay={replay} />
            <div className={s.center}>
              <Action {...action} place="again" />
            </div>
          </div>
        </section>
        <section className={s.honors}>
          <div className={s.wrap}>
            <div className={s.award} data-reveal="">
              <Award size={46} strokeWidth={1.3} />
              <span className={s.kicker}>Reconocimiento internacional GDC 2026</span>
              <h2>Legado Schmedling</h2>
              <i>Filosofía de vida, camino hacia la Nueva Humanidad</i>
              <p>
                Honramos una filosofía que nos invita a transformar el conocimiento en comprensión, la
                comprensión en sabiduría y la sabiduría en una manera consciente de vivir.
              </p>
              <Star />
            </div>
            <div className={s.recognition} data-reveal="90">
              <h3>Honrar a quienes hacen posible el camino</h3>
              <p>
                Con gratitud reconocemos a quienes contribuyeron al crecimiento, la
                organización y la evolución del Gimnasio del Cerebro.
              </p>
              <p>
                A nuestro equipo, neuroentrenadores, Neuro Ascensores, colaboradores y a toda nuestra comunidad,
                gracias. Ningún gran propósito se construye en soledad.
              </p>
            </div>
          </div>
        </section>
        <section className={s.gifts}>
          <div className={s.wrap} data-reveal="">
            <div>
              <span className={s.kicker}>Sorteos y regalos</span>
              <h2>
                Celebremos <i>compartiendo</i>
              </h2>
              <p>
                {replay
                  ? "El programa incluyó tres momentos de sorteos para la comunidad. La participación ya finalizó."
                  : "Habrá tres momentos de sorteos durante la celebración. La participación es gratuita y sin obligación de compra."}
              </p>
            </div>
            <div className={s.prizes}>
              <p>
                <Gift />
                Neuroconstelaciones Holográficas y Constelá tu casa
              </p>
              <p>
                <Gift />
                Autohipnosis I y II
              </p>
              <p>
                <Gift />
                Cartas 5 pasos, 9 retos y el libro Transforma tu biocomputadora
              </p>
              {!replay && <small>Premios previstos. Cantidades y bases sujetas a confirmación de la organización.</small>}
            </div>
          </div>
        </section>
        <section className={s.future}>
          <div className={s.wrap}>
            <div data-reveal="">
              <span className={s.kicker}>La nueva etapa del GDC · 2027</span>
              <h2>
                El futuro <i>se entrena.</i>
              </h2>
              <p>
                Durante generaciones aprendimos a entrenar nuestro cuerpo. Ahora necesitamos aprender a entrenar
                nuestras capacidades humanas.
              </p>
              <p>
                La Dra. Marisa Cardozo propone un gimnasio de capacidades humanas para que el desarrollo
                personal sea una práctica constante, progresiva y consciente.
              </p>
              <p>La Nueva Humanidad necesita seres humanos preparados para construirla.</p>
              <strong>Entrená tu cerebro. Transformá tu manera de vivir.</strong>
            </div>
            <Orbit />
          </div>
        </section>
        <Action place="sticky" {...action} />
      </div>
      <section id="preguntas" className={s.faq}>
        <div className={s.wrap}>
          <div>
            <span className={s.kicker}>{replay ? "Sobre la grabación" : "Antes del encuentro"}</span>
            <h2>
              Preguntas <i>frecuentes</i>
            </h2>
            <a href="/contacto">
              ¿Tenés otra pregunta? <ChevronDown size={18} />
            </a>
          </div>
          <div>
            {(replay ? replayQuestions : questions).map(([q, a], i) => (
              <details key={q} open={i === 0}>
                <summary>
                  {q}
                  <Plus size={21} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <div className={s.closing}>
        <Star />
        <p>
          {replay ? "Gracias por compartir este encuentro." : "No vamos a celebrar solamente el final de un año."}
          <br />
          <i>{replay ? "Sigamos juntos hacia la Nueva Humanidad." : "Vamos a celebrar el comienzo de una nueva manera de vivir."}</i>
        </p>
        <Action {...action} place="again" />
      </div>
      <Footer />
    </main>
  );
}
