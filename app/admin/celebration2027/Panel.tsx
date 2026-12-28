"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Download, RefreshCw, Save } from "lucide-react";
import { base, relationships, tag, watch } from "../../../lib/celebration/event";
import type { Settings } from "../../../lib/celebration/store";
import s from "./panel.module.css";
type Person = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  relationship: string;
  account_mode: string;
  news: boolean;
  remind: boolean;
  created: string;
  source: string;
  campaign: string;
  medium: string;
  messages: Record<string, string>;
};
type Dashboard = { settings: Settings; rows: Person[]; mail: boolean; whatsapp: boolean };
const statuses: Record<string, string> = {
  accepted: "Aceptado",
  processing: "Procesando",
  pending: "Pendiente",
  unknown: "Por revisar",
  failed: "Rechazado",
  skipped: "Excluido",
  expired: "Vencido",
};
const endpoint = "/api/admin/celebration2027";
const label = (r: Person, k: string) => statuses[r.messages[k]] || "—";
const date = (r: Person) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" }).format(new Date(r.created));
function download(list: Person[]) {
  const lines = [
    [
      "Fecha",
      "Nombre",
      "Correo",
      "WhatsApp",
      "País",
      "Relación",
      "Cuenta",
      "Novedades solicitadas",
      "Recordatorios solicitados",
      "Correo de acceso",
      "Aviso previo",
      "Al inicio",
      "Origen",
      "Medio",
      "Campaña",
      "Etiqueta",
    ],
    ...list.map((r) => [
      date(r),
      r.name,
      r.email,
      r.phone,
      r.country,
      r.relationship,
      r.account_mode || "Anterior",
      r.news ? "Sí" : "No",
      r.remind ? "Sí" : "No",
      label(r, "email"),
      label(r, "before"),
      label(r, "live"),
      r.source,
      r.medium,
      r.campaign,
      tag,
    ]),
  ];
  const file = lines
    .map((row) =>
      row.map((v) => '"' + (/^[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"').join(";"),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + file], { type: "text/csv;charset=utf-8" }));
  a.download = "GDC-Celebration-inscripciones.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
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
        <a className="button button--outline" href={base + "/inscripcion"} target="_blank" rel="noreferrer">
          Formulario directo <ArrowUpRight size={18} />
        </a>
      </div>
      <div className={s.stats}>
        {[
          ["Inscripciones", rows.length],
          ["Exalumnos", rows.filter((r) => r.relationship === relationships[1]).length],
          ["Solicitaron novedades", rows.filter((r) => r.news).length],
          ["Avisos por WhatsApp", rows.filter((r) => r.remind).length],
          ["Correos pendientes", rows.filter((r) => r.messages.email === "pending").length],
        ].map(([k, n]) => (
          <div key={k}>
            <strong>{n}</strong>
            {k}
          </div>
        ))}
      </div>
      <form onSubmit={save} className={s.card}>
        <h2>Acceso y video de invitación</h2>
        <p>
          Podés completar los enlaces por separado. El calendario y las confirmaciones enlazan a{" "}
          <a href="/celebration2027/acceso" target="_blank" rel="noreferrer">
            la página de acceso
          </a>
          , donde aparece el canal oficial mientras falta el vivo.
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
          En <a href="/admin/crm">CRM</a>, buscá el origen GDC Celebration. En{" "}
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
