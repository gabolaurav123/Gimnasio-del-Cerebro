"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MailCheck,
  MailQuestion,
  MessageCircle,
  RefreshCw,
  Search,
  Timer,
  X,
} from "lucide-react";
import { base, reminderSchedule, title } from "../../../../lib/celebration/event";
import { date, download, label, mailLabel, mailStatus, type Person } from "../../celebration2027/registrations";
import { request, errorMessage } from "../../tools/request";
import { CrmNav } from "../CrmNav";
import s from "../crm.module.css";

type Result = { rows: Person[]; ready: boolean; admin: boolean; open: boolean };
const size = 25;
const formUrl = base + "/inscripcion";
const reminders = reminderSchedule();
const groups = [
  ["all", "Inscripciones", ClipboardList],
  ["accepted", "Correo aceptado", MailCheck],
  ["waiting", "En espera", Timer],
  ["review", "Para revisar", MailQuestion],
] as const;
type Group = (typeof groups)[number][0];
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
function group(r: Person): Group {
  if (mailStatus(r) === "accepted") return "accepted";
  if (["pending", "processing"].includes(mailStatus(r))) return "waiting";
  return "review";
}
function statuses(r: Person) {
  switch (mailStatus(r)) {
    case "accepted":
      return "Resend aceptó el correo. La entrega en el buzón se comprueba en Resend.";
    case "processing":
      return "El servicio está procesando el correo.";
    case "pending":
      return "La confirmación está en la cola de envío.";
    case "skipped":
      return "El sistema omitió el envío por una baja o para evitar un duplicado.";
    case "failed":
      return "El proveedor rechazó el envío. Revisá el registro en Resend.";
    case "expired":
      return "Terminó el plazo de envío de la confirmación.";
    default:
      return "No hay un resultado confirmado. Revisá Resend antes de reenviar.";
  }
}

function PersonRow({ r, canSend, reload }: { r: Person; canSend: boolean; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [working, busy] = useState(false);
  const [notice, setNotice] = useState("");
  const phone = r.phone.replace(/\D/g, "");
  async function sendCopy() {
    if (working || !window.confirm("¿Reenviar los enlaces de Zoom y YouTube solo a " + r.email + "? Se usará un correo del cupo disponible.")) return;
    busy(true);
    setNotice("");
    try {
      await request("directory/inscritos", "POST", { registration: r.id, confirm: true });
      reload();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      busy(false);
    }
  }
  return (
    <li className={s.entry}>
      <button
        className={s.row}
        aria-expanded={open}
        aria-controls={"info-" + r.id}
        onClick={() => setOpen(!open)}
      >
        <span className={s.who}>
          <span aria-hidden="true" className={s.initials}>
            {r.name
              .split(/\s+/)
              .slice(0, 2)
              .map((t) => t[0])
              .join("")}
          </span>
          <span>
            <strong>{r.name}</strong>
            <small>{r.email}</small>
          </span>
        </span>
        <span className={s.location}>
          {r.country}
          <small>{r.phone || "Sin número"}</small>
        </span>
        <span className={s.when}>{date(r)}</span>
        <span className={s.badge} data-group={group(r)}>
          {mailStatus(r) ? label(r, "email") : "Sin registro"}
        </span>
        <ChevronDown aria-hidden="true" className={s.expand} />
      </button>
      <div hidden={!open} id={"info-" + r.id} className={s.detail}>
        <dl>
          <div>
            <dt>Vínculo con el GDC</dt>
            <dd>{r.relationship}</dd>
          </div>
          <div>
            <dt>Cuenta</dt>
            <dd>{r.account_mode || "Sin especificar"}</dd>
          </div>
          <div>
            <dt>Estado en el CRM</dt>
            <dd>{r.stage}</dd>
          </div>
          <div>
            <dt>Novedades por correo</dt>
            <dd>{r.news ? "Solicitadas" : "No solicitadas"}</dd>
          </div>
          <div>
            <dt>Recordatorios por WhatsApp</dt>
            <dd>{r.remind ? "Solicitados" : "No solicitados"}</dd>
          </div>
          {r.remind && (
            <div>
              <dt>WhatsApp previo / al inicio</dt>
              <dd>
                {label(r, "before")} / {label(r, "live")}
              </dd>
            </div>
          )}
          <div>
            <dt>Origen</dt>
            <dd>{r.source || "Sin identificar"}</dd>
          </div>
          <div>
            <dt>Medio</dt>
            <dd>{r.medium || "Sin identificar"}</dd>
          </div>
          <div>
            <dt>Campaña</dt>
            <dd>{r.campaign || "Sin identificar"}</dd>
          </div>
        </dl>
        <p>
          <strong>Correo de confirmación. </strong>
          {statuses(r)}
        </p>
        {r.mail_history?.map((item, i) => (
          <p key={item.updated + i}>
            <strong>{!item.by ? "Confirmación" : item.by === "admin" ? "Reenvío del equipo" : "Reenvío solicitado"}</strong>
            {" · "}{new Date(item.updated).toLocaleString("es-AR")} · {mailLabel(item.status)}
            {item.links && " · " + item.links}
            {item.provider && (
              <> · <a href={"https://resend.com/emails/" + encodeURIComponent(item.provider)} target="_blank" rel="noreferrer">Ver entrega en Resend ↗</a></>
            )}
          </p>
        ))}
        {notice && <p role="alert">{notice}</p>}
        {reminders.map(({ kind, label }) => {
          const item = r.reminder_history?.[kind];
          return (
            <p key={kind}>
              <strong>Correo · {label}</strong>{" · "}
              {item ? (
                <>
                  {mailLabel(item.status)} · {new Date(item.status === "pending" ? item.due : item.updated).toLocaleString("es-AR")}
                  {item.links && " · " + item.links}
                  {item.provider && (
                    <> · <a href={"https://resend.com/emails/" + encodeURIComponent(item.provider)} target="_blank" rel="noreferrer">Ver entrega en Resend ↗</a></>
                  )}
                </>
              ) : "Sin aviso programado"}
            </p>
          );
        })}
        {r.mail_history?.[0]?.by && group(r) === "waiting" && <p role="status">Reenvío en cola. El estado se actualizará en esta ficha.</p>}
        <div className={s.actions}>
          {canSend && mailStatus(r) !== "skipped" && (
            <button type="button" disabled={working || group(r) === "waiting"} onClick={sendCopy}>
              <MailCheck /> {working ? "Solicitando…" : "Reenviar enlaces"}
            </button>
          )}
          <a href={"/admin/crm?contacto=" + encodeURIComponent(r.person)} className={s.primary}>
            Ver ficha del CRM <ArrowUpRight />
          </a>
          <a href={"mailto:" + encodeURIComponent(r.email)}>
            <Mail />
            Escribir correo
          </a>
          {phone && (
            <a href={"https://wa.me/" + phone} rel="noreferrer" target="_blank">
              <MessageCircle />
              Abrir WhatsApp
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export default function Registrations() {
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState("");
  const [revision, refresh] = useState(0);
  const [moreFilters, setMoreFilters] = useState(false);
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [relationship, setRelationship] = useState("");
  const [channel, setChannel] = useState("");
  const [bucket, setBucket] = useState<Group>("all");
  const [oldest, setOldest] = useState(false);
  const [page, setPage] = useState(0);
  const [copied, setCopied] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let disposed = false,
      running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const result = await request<Result>("directory/inscritos");
        if (!disposed) {
          setData(result);
          setError("");
          setUpdated(new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }));
        }
      } catch (err) {
        if (!disposed) setError(errorMessage(err));
      } finally {
        running = false;
        if (!disposed) setLoading(false);
      }
    }
    const id = setTimeout(() => void load(), 0);
    const poll = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      disposed = true;
      clearTimeout(id);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [revision]);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(formUrl);
      setCopied("ok");
    } catch {
      setCopied("manual");
    }
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(""), 6500);
  }
  const { countries, segments, counts, rows } = useMemo(() => {
    const rows = data?.rows || [];
    const countries = [...new Set(rows.map((r) => r.country))].sort((a, b) => a.localeCompare(b, "es"));
    const segments = [...new Set(rows.map((r) => r.relationship))].sort((a, b) => a.localeCompare(b, "es"));
    const counts: Record<Group, number> = { all: rows.length, accepted: 0, waiting: 0, review: 0 };
    for (const r of rows) counts[group(r)]++;
    return { countries, segments, counts, rows };
  }, [data]);
  const visible = useMemo(() => {
    const term = fold(query);
    const digits = /^[+()\d.\s-]+$/.test(query) ? query.replace(/\D/g, "") : "";
    const list = rows.filter(
      (r) =>
        (bucket === "all" || group(r) === bucket) &&
        (!country || r.country === country) &&
        (!relationship || r.relationship === relationship) &&
        (!channel || (channel === "news" ? r.news : r.remind)) &&
        (!term ||
          (digits && r.phone.replace(/\D/g, "").includes(digits)) ||
          fold(
            [
              r.name,
              r.email,
              r.country,
              r.phone,
              r.relationship,
              r.account_mode,
              r.source,
              r.medium,
              r.campaign,
            ].join(" "),
          ).includes(term)),
    );
    return oldest ? list.reverse() : list;
  }, [query, rows, bucket, country, relationship, channel, oldest]);
  const last = Math.max(0, Math.ceil(visible.length / size) - 1),
    current = Math.min(page, last);
  const filtered = !!(country || query || relationship || channel || bucket !== "all");
  function reset() {
    setQuery("");
    setCountry("");
    setRelationship("");
    setBucket("all");
    setChannel("");
    setPage(0);
  }

  return (
    <>
      <CrmNav active="inscritos" total={data?.rows.length} mailing={data?.admin} />
      <section className={s.view} aria-label="Inscripciones de GDC Celebration">
        <div className={s.heading}>
          <div>
            <span>{title}</span>
            <h1>Inscritos al formulario</h1>
            <p>Abrí una ficha para consultar la confirmación y los dos recordatorios por correo.</p>
          </div>
          <div className={s.actions}>
            <button onClick={copy}>
              {copied === "ok" ? <Check /> : <Copy />}
              {copied === "ok" ? "Enlace copiado" : "Copiar enlace del formulario"}
            </button>
            <button className={s.primary} disabled={!visible.length} onClick={() => download(visible)}>
              <Download />
              Exportar CSV{filtered ? " (" + visible.length + ")" : ""}
            </button>
          </div>
        </div>
        {copied === "manual" && (
          <input readOnly aria-label="Enlace para copiar" value={formUrl} onFocus={(e) => e.target.select()} />
        )}
        <div className={s.stats} role="group" aria-label="Filtrar por estado del correo">
          {groups.map(([key, name, Icon]) => (
            <button
              key={key}
              data-group={key}
              aria-pressed={bucket === key}
              onClick={() => {
                setPage(0);
                setBucket(bucket === key ? "all" : key);
              }}
            >
              <Icon />
              <span>
                {name}
                <strong>{data ? counts[key].toLocaleString("es-AR") : "—"}</strong>
              </span>
            </button>
          ))}
        </div>
        {error && (
          <div className={s.warn} role="alert">
            {error} {data && "Se muestran los últimos datos disponibles."}
          </div>
        )}
        {data && !data.ready && (
          <div className={s.warn}>
            Correos pendientes de activación. Las inscripciones ya están guardadas.{" "}
            {data.admin && <a href="/admin/mailing">Revisar Mailing</a>}
          </div>
        )}
        <div className={s.box}>
          <div className={s.tools} data-filters={moreFilters}>
            <label>
              <Search />
              <input
                type="search"
                placeholder="Buscar por nombre, correo o teléfono"
                aria-label="Buscar inscritos"
                value={query}
                onChange={(e) => {
                  setPage(0);
                  setQuery(e.target.value);
                }}
              />
            </label>
            <button
              className={s.toggle}
              aria-expanded={moreFilters}
              onClick={() => setMoreFilters(!moreFilters)}
            >
              Filtros
              {country || relationship || channel
                ? " · " + [country, relationship, channel].filter(Boolean).length
                : ""}
              <ChevronDown />
            </button>
            <select
              aria-label="País"
              value={country}
              onChange={(e) => {
                setPage(0);
                setCountry(e.target.value);
              }}
            >
              <option value="">Todos los países</option>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Relación con el Gimnasio"
              value={relationship}
              onChange={(e) => {
                setPage(0);
                setRelationship(e.target.value);
              }}
            >
              <option value="">Todos los vínculos</option>
              {segments.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Preferencias del formulario"
              value={channel}
              onChange={(e) => {
                setPage(0);
                setChannel(e.target.value);
              }}
            >
              <option value="">Preferencias</option>
              <option value="news">Solicitó novedades</option>
              <option value="remind">Pidió avisos por WhatsApp</option>
            </select>
            <button
              aria-label="Actualizar inscripciones"
              title="Actualizar"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                refresh((r) => r + 1);
              }}
            >
              <RefreshCw />
            </button>
          </div>
          <div className={s.summary}>
            <span role="status">
              {loading ? "Actualizando…" : data ? visible.length + " de " + rows.length + " inscripciones" : ""}
            </span>
            {filtered && (
              <button onClick={reset}>
                <X />
                Limpiar filtros
              </button>
            )}
            <select
              aria-label="Orden de inscripción"
              value={oldest ? "asc" : "desc"}
              onChange={(e) => {
                setOldest(e.target.value === "asc");
                setPage(0);
              }}
            >
              <option value="desc">Más recientes primero</option>
              <option value="asc">Más antiguas primero</option>
            </select>
          </div>
          <div className={s.head} aria-hidden="true">
            <span>Participante</span>
            <span>País y WhatsApp</span>
            <span>Inscripción</span>
            <span>Correo de confirmación</span>
          </div>
          <ul className={s.list}>
            {visible.slice(current * size, (current + 1) * size).map((r) => (
              <PersonRow key={r.id} r={r} canSend={!!data?.admin && data.ready && data.open} reload={() => refresh(n => n + 1)} />
            ))}
          </ul>
          {!error && data && !visible.length && (
            <div className={s.empty}>
              <ClipboardList />
              <strong>{rows.length ? "No hay coincidencias" : "Todavía no hay inscripciones"}</strong>
              {rows.length ? (
                <button onClick={reset}>Ver todos los inscritos</button>
              ) : (
                <a href={formUrl} target="_blank" rel="noreferrer">
                  Abrir el formulario <ExternalLink />
                </a>
              )}
            </div>
          )}
          <div className={s.pagination}>
            <span>{updated ? "Actualizado a las " + updated : ""}</span>
            {last > 0 && (
              <div className={s.actions}>
                <button aria-label="Página anterior" disabled={!current} onClick={() => setPage(current - 1)}>
                  <ChevronLeft />
                </button>
                Página {current + 1} de {last + 1}
                <button
                  aria-label="Página siguiente"
                  disabled={current === last}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
        </div>
        <div className={s.notes}>
          <p>
            Abrí una fila para ver las respuestas y la ficha de contacto. «Aceptado» significa que Resend
            recibió la solicitud de envío. La entrega en el buzón se verifica en Resend.
          </p>
          <p>
            Las preferencias reflejan lo que la persona pidió al inscribirse. Las bajas posteriores se aplican
            al preparar las campañas.
          </p>
          <div>
            <a href={formUrl} target="_blank" rel="noreferrer">
              Ver formulario <ExternalLink />
            </a>
            {data?.admin && (
              <>
                <a href="/admin/celebration2027">Configurar evento</a>
                <a href="/admin/mailing">Abrir Mailing</a>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
