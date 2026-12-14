"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, Globe2, Layers, MousePointerClick, RefreshCcw, Repeat, UserCheck, UserRound, UsersRound } from "lucide-react";
import type { Journey, Visitor, VisitGroup, VisitReport } from "../../../lib/visitor-types";
import "./visits.css";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});
const countries = new Intl.DisplayNames(["es"], { type: "region" });
function country(code: string) { return code ? countries.of(code) || code : ""; }
const formatNumber = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

async function reportRequest<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  if ([401, 403].includes(response.status)) throw new Error("Se requiere una sesión de administración. Vuelve a iniciar sesión.");
  if (!response.ok) throw new Error("No se pudieron cargar las estadísticas. Comprueba la conexión con la base de datos.");
  return response.json();
}

function Totals({ report }: { report: VisitReport }) {
  const stats = [
    { Icon: UsersRound, label: "Visitantes", count: report.visitors },
    { Icon: MousePointerClick, label: "Sesiones", count: report.sessions },
    { Icon: Eye, label: "Páginas vistas", count: report.views },
    { Icon: Repeat, label: "Recurrentes", count: report.returning },
    { Icon: UserCheck, label: "Registrados", count: report.identified },
    { Icon: UserRound, label: "Anónimos", count: report.visitors - report.identified },
    { Icon: Globe2, label: "Países", count: report.countries },
    { Icon: Layers, label: "Páginas por sesión", count: report.sessions ? report.views / report.sessions : 0 },
  ];
  return <dl className="va-metrics">{stats.map(({ Icon, label, count }) =>
    <div key={label}><dt><Icon aria-hidden="true" size={18} />{label}</dt><dd>{formatNumber.format(count)}</dd></div>)}</dl>;
}

function Ranking({ title, groups, empty }: { title: string; groups: VisitGroup[]; empty: string }) {
  const max = Math.max(1, ...groups.map(entry => entry.count));
  return <section><h2>{title}</h2>{groups.length === 0 ? <p>{empty}</p> :
    <ol className="va-ranking">{groups.map(({ label, count }) => <li key={label}>
      <span title={label}>{label || "Directo"}</span>
      <span className="va-rail" aria-hidden="true"><span style={{ width: (count / max) * 100 + "%" }} /></span>
      <b>{formatNumber.format(count)}</b>
    </li>)}</ol>}
  </section>;
}

function Activity({ days }: { days: VisitGroup[] }) {
  const highest = Math.max(1, ...days.map(day => day.count));
  return <section><h2>Actividad diaria</h2><p>Vistas por día · hora argentina</p>
    <ol className="va-days">{days.map(({ label, count }) => {
      const date = label.slice(8) + "/" + label.slice(5, 7);
      const description = date + " · " + count + " vistas";
      return <li key={label} title={description} aria-label={description}>
        <b>{count}</b><span style={{ height: (count / highest) * 110 + "px" }} /><small>{date}</small>
      </li>;
    })}</ol>
  </section>;
}

function JourneyDetails({ id, days }: { id: string; days: number }) {
  const [rows, setRows] = useState<Journey[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    reportRequest<{ journey: Journey[] }>("/api/admin/visitantes?days=" + days + "&visitor=" + encodeURIComponent(id), controller.signal)
      .then(result => { if (!controller.signal.aborted) setRows(result.journey); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [id, days]);
  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p role="status">Cargando recorrido…</p>;
  return <div className="va-detail">
    <strong>Recorrido · hasta 100 vistas recientes</strong>
    {!rows.length && <p>No hay vistas en el período.</p>}
    <ol>{rows.map((row, position) => <li key={row.at + "-" + position}>
      <time dateTime={row.at}>{dateFormat.format(new Date(row.at))}</time>
      <b>{row.path}</b><span>{row.device}</span><span>{row.referrer || "Directo"}</span>
    </li>)}</ol>
  </div>;
}

function DirectoryRow({ visitor, days }: { visitor: Visitor; days: number }) {
  const [expanded, setExpanded] = useState(false);
  const label = "Visitante " + visitor.id.slice(0, 8).toUpperCase();
  const location = [visitor.city, visitor.region, country(visitor.country)].filter(Boolean).join(", ");
  return <>
    <tr>
      <td data-label="Visitante"><b>{label}</b><small>{visitor.identified ? "Registrado" : "Anónimo"}</small></td>
      <td data-label="Ubicación">{location || "Sin ubicación"}</td>
      <td data-label="Actividad"><b>{visitor.views === 1 ? "1 vista" : visitor.views + " vistas"}</b>
        <small>{visitor.sessions === 1 ? "1 sesión" : visitor.sessions + " sesiones"} · {visitor.device}</small></td>
      <td data-label="Primera visita">{dateFormat.format(new Date(visitor.first))}</td>
      <td data-label="Última visita">{dateFormat.format(new Date(visitor.last))}</td>
      <td data-label="Última página"><b>{visitor.path}</b><small>{visitor.referrer || "Directo"}</small></td>
      <td><button type="button" aria-expanded={expanded} aria-label={(expanded ? "Cerrar recorrido de " : "Ver recorrido de ") + label} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Cerrar" : "Ver recorrido"} <ChevronDown size={14} aria-hidden="true" />
      </button></td>
    </tr>
    {expanded && <tr className="va-detail-row"><td colSpan={7}><JourneyDetails id={visitor.id} days={days} /></td></tr>}
  </>;
}

export function VisitDashboard() {
  const [days, setDays] = useState(14);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; report?: VisitReport; error?: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const key = [days, page, refresh].join("-");
  const data = loaded?.key === key ? loaded : null;
  const report = data?.report;

  useEffect(() => {
    const controller = new AbortController();
    reportRequest<VisitReport>("/api/admin/visitantes?days=" + days + "&page=" + page, controller.signal)
      .then(value => { if (!controller.signal.aborted) setLoaded({ key, report: value }); })
      .catch(cause => { if (!controller.signal.aborted) setLoaded({ key, error: cause.message }); });
    return () => controller.abort();
  }, [days, page, key]);

  const lastPage = report ? Math.ceil(report.visitors / report.pageSize) : 0;
  function paginate(next: number) {
    setPage(next);
    heading.current?.focus();
  }
  return <div className="va-dashboard">
    <div className="va-title"><h1>Visitantes</h1>
      <div><label><CalendarDays size={16} aria-hidden="true" /><select aria-label="Período del informe" value={days} onChange={event => { setDays(Number(event.target.value)); setPage(1); }}>
        {[7, 14, 30, 90].map(value => <option key={value} value={value}>Últimos {value} días</option>)}
      </select></label><button type="button" disabled={!data} onClick={() => setRefresh(value => value + 1)}><RefreshCcw size={15} aria-hidden="true" />Actualizar</button></div>
    </div>
    <p>Visitas con permiso para estadísticas. Cada navegador cuenta una vez y abre otra sesión tras 30 minutos de inactividad.</p>
    {data?.error && <p role="alert">{data.error}</p>}
    {!data && <p role="status">Cargando estadísticas…</p>}
    {report && <>
      <Totals report={report} />
      {!report.views ? <section className="va-empty"><h2>Aún no hay visitas en este período</h2><p>Cuando alguien permita las estadísticas y navegue en la web, verás su recorrido aquí.</p></section> :
        <div className="va-insights">
          <Activity days={report.activity} />
          <Ranking title="Visitantes por país" groups={report.locations.map(row => ({ ...row, label: country(row.label) }))} empty="No hay datos de ubicación para este período." />
          <Ranking title="Páginas más vistas" groups={report.pages} empty="Aún no hay vistas." />
          <Ranking title="Sesiones por origen" groups={report.sources} empty="Aún no hay sesiones." />
        </div>}
    </>}
    <div className="va-directory" hidden={!report?.views}>
      <h2 tabIndex={-1} ref={heading}>Directorio de visitantes</h2>
      {report && <>
        <p>{report.visitors === 1 ? "1 visitante" : report.visitors + " visitantes"} · Las fechas corresponden al período seleccionado.</p>
        <div className="va-overflow"><table><thead><tr>{["Visitante", "Ubicación", "Actividad", "Primera visita", "Última visita", "Última página", "Detalle"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{report.directory.map(visitor => <DirectoryRow key={visitor.id} visitor={visitor} days={days} />)}</tbody></table></div>
        {(lastPage > 1 || page > 1) && <div className="va-pager">
          <button type="button" disabled={page === 1} onClick={() => paginate(page - 1)}><ChevronLeft size={15} aria-hidden="true"/>Anterior</button>
          <span>Página {page} de {lastPage}</span>
          <button type="button" disabled={page >= lastPage} onClick={() => paginate(page + 1)}>Siguiente<ChevronRight size={15} aria-hidden="true"/></button>
        </div>}
      </>}
    </div>
    <p className="va-credit">Ubicación aproximada, cuando está disponible. <a href="https://db-ip.com/" target="_blank" rel="noopener noreferrer">Geolocalización por DB-IP</a></p>
  </div>;
}
