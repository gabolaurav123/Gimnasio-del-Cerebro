"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Download, RefreshCw, Save } from "lucide-react";
import { base, end, hour, recording, relationships, reminderSchedule, start, tag, watch } from "../../../lib/celebration/event";
import type { budget } from "../../../lib/campaigns/quota";
import type { Settings } from "../../../lib/celebration/store";
import s from "./panel.module.css";
import { type Person, download, date, label, mailStatus } from "./registrations";
type Dashboard = {
  settings: Settings;
  rows: Person[];
  mail: boolean;
  whatsapp: boolean;
  now: number;
  budget: Awaited<ReturnType<typeof budget>>;
};
const endpoint = "/api/admin/celebration2027";
const reminders = reminderSchedule();
const utcDay = (instant: number) => Math.floor(instant / 86_400_000);

function ReminderReport({ data }: { data: Dashboard }) {
  const { rows, now, budget: limit } = data;
  const closed = now >= end;
  const available = Math.max(0, Math.min(limit.daily - limit.today, limit.monthly - limit.month));
  const reports = reminders.map(({ label, kind, due, expires }) => {
    const states = rows.map((r) => r.messages[kind]).filter(Boolean);
    const pending = states.filter((status) => status === "pending" && now < expires).length;
    const active = states.filter((status) => status === "processing").length;
    const accepted = states.filter((status) => status === "accepted").length;
    return { kind, label, due, pending, active, accepted, other: states.length - pending - active - accepted };
  });
  const pendingToday = reports.reduce((sum, r) => sum + (utcDay(now) === utcDay(r.due) ? r.pending : 0), 0);
  return (
    <section className={s.card} aria-labelledby="email-reminders">
      <h2 id="email-reminders">Recordatorios por correo</h2>
      <p>
        {closed
          ? "El encuentro terminó. No se envían avisos retroactivos."
          : "Cada aviso se programa para quienes se inscriben antes de esa hora. Se respetan las bajas."}
        {" "}La confirmación de inscripción se envía por separado.
      </p>
      <div className={s.fields}>
        {reports.map(({ kind, label, due, pending, active, accepted, other }) => {
          const offset = (due - start) / 60_000;
          return (
            <div key={kind} className={s.reminder}>
              <strong>{label}</strong>
              <p>{hour("America/Bogota", offset)} Colombia · {hour("America/Argentina/Buenos_Aires", offset)} Argentina</p>
              <p>{accepted} aceptados por Resend · {pending} pendientes{active > 0 && " · " + active + " en proceso"}</p>
              {other > 0 && <p>{other} con otro estado. Revisá el detalle en Inscripciones.</p>}
            </div>
          );
        })}
      </div>
      <p>
        El cupo de correo se comparte con las demás funciones del sitio. Hoy quedan {available} de {limit.daily} envíos
        según el contador interno (UTC). <a href="/admin/mailing">Revisar Mailing</a>
      </p>
      {!closed && !data.mail && <p role="alert">Activá el remitente en Mailing para habilitar los avisos.</p>}
      {!closed && pendingToday > available && (
        <p role="alert">Hay {pendingToday} avisos pendientes para hoy. El cupo disponible es insuficiente.</p>
      )}
    </section>
  );
}
export default function Panel() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [message, notify] = useState(""),
    [query, search] = useState(""),
    [segment, filter] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch(endpoint, { cache: "no-store" });
      if (!r.ok) throw Error();
      setData((await r.json()) as Dashboard);
    } catch {
      notify("No pudimos cargar las inscripciones. Actualizá la página o volvé a ingresar.");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    notify("");
    const input = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) throw Error(body.error || "Revisá los campos.");
      await load();
      notify("Configuración guardada. Los enlaces ya están disponibles en la página del evento.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }
  if (!data) return <p role="status">{message || "Cargando inscripciones…"}</p>;
  const { settings, rows } = data;
  const closed = data.now >= end;
  const visible = rows.filter(
    (r) =>
      (!segment || r.relationship === segment) &&
      [r.name, r.account_mode, r.country, r.email, r.phone, r.source, r.campaign]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className={s.panel}>
      <div className="admin-page-heading">
        <div>
          <span>30 dic · 12:00 Colombia · 14:00 Argentina</span>
          <h1>GDC Celebration</h1>
        </div>
        <a className="button button--outline" href={base} target="_blank" rel="noreferrer">
          Ver landing <ArrowUpRight size={18} />
        </a>
        <a className="button button--outline" href={closed ? recording(settings.video) : base + "/inscripcion"} target="_blank" rel="noreferrer">
          {closed ? "Ver grabación" : "Formulario directo"} <ArrowUpRight size={18} />
        </a>
      </div>
      <div className={s.stats}>
        {[
          ["Inscripciones", rows.length],
          ["Exalumnos", rows.filter((r) => r.relationship === relationships[1]).length],
          ["Solicitaron novedades", rows.filter((r) => r.news).length],
          ["Avisos por WhatsApp", rows.filter((r) => r.remind).length],
          ["Confirmaciones pendientes", rows.filter((r) => mailStatus(r) === "pending").length],
        ].map(([k, n]) => (
          <div key={k}>
            <strong>{n}</strong>
            {k}
          </div>
        ))}
      </div>
      <ReminderReport data={data} />
      <form onSubmit={save} className={s.card}>
        <h2>Acceso y video de invitación</h2>
        <p>
          El vivo de YouTube es público. Solo los participantes reciben el enlace de Zoom por correo y en{" "}
          <a href="/celebration2027/acceso" target="_blank" rel="noreferrer">
            la página de acceso
          </a>
          . La sala de Zoom se oculta al finalizar el encuentro.
        </p>
        <div className={s.fields}>
          <label>
            Transmisión en YouTube
            <input
              name="video"
              type="url"
              defaultValue={settings.video ? watch(settings.video) : ""}
              placeholder="https://www.youtube.com/live/…"
            />
          </label>
          <label>
            Reunión de Zoom para inscriptos
            <input
              name="zoom"
              type="url"
              autoComplete="off"
              defaultValue={settings.zoom}
              placeholder="https://us02web.zoom.us/j/…"
            />
          </label>
          <label>
            Invitación de Marisa con subtítulos
            <input
              name="invitation"
              type="url"
              defaultValue={settings.invitation ? watch(settings.invitation) : ""}
              placeholder="https://youtu.be/…"
            />
          </label>
        </div>
        <p>
          <b>Correo de confirmación · {data.mail ? "Conectado" : "Pendiente de conexión"}</b> ·{" "}
          <a href="/admin/mailing">Abrir Mailing</a>
          <br />
          Las confirmaciones se envían desde Resend al activarse el remitente, según el cupo disponible y hasta
          el cierre del evento. Las bajas se respetan.
        </p>
        <details>
          <summary>
            Recordatorios por WhatsApp · {data.whatsapp ? "Meta conectado" : "Falta conectar Meta"}
          </summary>
          <p>
            Usá <a href="/admin/meta">WhatsApp Business en Meta</a> y dos plantillas aprobadas para este evento
            sin variables, con acceso a {base}/acceso e instrucciones de baja. Indicá los nombres exactos y el
            idioma. Dejá un campo vacío para desactivar ese recordatorio. Meta puede cobrar por mensaje.
          </p>
          <div className={s.fields}>
            <label>
              Una hora antes
              <input name="before" defaultValue={settings.before} placeholder="gdc_celebration_previo" />
            </label>
            <label>
              Al comienzo
              <input name="live" defaultValue={settings.live} placeholder="gdc_celebration_inicio" />
            </label>
            <label>
              Idioma de las plantillas
              <input name="language" defaultValue={settings.language} placeholder="es" />
            </label>
          </div>
          <p>
            Solo se programan avisos para quienes pidieron recordatorios al inscribirse. El aviso previo vence
            15 minutos antes del inicio y el segundo a los 20 minutos de comenzado el evento.
          </p>
        </details>
        <div className={s.actions}>
          <button disabled={saving}>
            <Save size={17} /> Guardar configuración
          </button>
          <span role="status">{message}</span>
        </div>
      </form>
      <div className={s.card}>
        <h2>
          Inscripciones · {visible.length} de {rows.length}
        </h2>
        <p>
          Abrí <a href="/admin/crm/inscritos">Inscritos al formulario en el CRM</a> para ver los datos y el estado del correo. En{" "}
          <a href="/admin/mailing">Mailing</a> usá la etiqueta {tag} o «Interés GDC 2027». Los permisos para
          novedades son independientes de la inscripción.
        </p>
        <div className={s.actions}>
          <input
            type="search"
            placeholder="Nombre, correo, país u origen"
            aria-label="Buscar inscripciones"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select aria-label="Filtrar por relación" value={segment} onChange={(e) => filter(e.target.value)}>
            <option value="">Todas las relaciones</option>
            {relationships.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <button onClick={() => void load()}>
            <RefreshCw size={16} /> Actualizar
          </button>
          <button disabled={!visible.length} onClick={() => download(visible)}>
            <Download size={16} /> Exportar CSV
          </button>
        </div>
        <div className={s.scroll}>
          <table>
            <thead>
              <tr>
                {[
                  "Fecha",
                  "Participante",
                  "País",
                  "Relación",
                  "Cuenta",
                  "WhatsApp",
                  "Novedades",
                  "Confirmación",
                  "Correo 1 h antes",
                  "Correo al inicio",
                  "Avisos de WhatsApp",
                  "Origen",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{date(r)}</td>
                  <td>
                    <b>{r.name}</b>
                    <br />
                    {r.email}
                  </td>
                  <td>{r.country}</td>
                  <td>{r.relationship}</td>
                  <td>{r.account_mode || "Anterior"}</td>
                  <td>{r.phone || "—"}</td>
                  <td>{r.news ? "Solicitadas" : "—"}</td>
                  <td>{label(r, "email")}</td>
                  <td>{label(r, "email-before")}</td>
                  <td>{label(r, "email-live")}</td>
                  <td>{r.remind ? label(r, "before") + " / " + label(r, "live") : "—"}</td>
                  <td>{[r.source, r.medium, r.campaign].filter(Boolean).join(" · ") || "Directo"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p>
            {rows.length
              ? "No hay resultados con estos filtros."
              : "Acá vas a ver las inscripciones cuando se complete el primer formulario."}
          </p>
        )}
        <p>
          «Aceptado» indica recepción por el proveedor. Revisá los casos «Por revisar» antes de reenviar para
          evitar duplicados.
        </p>
      </div>
    </section>
  );
}
