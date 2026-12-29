"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mail,
  MessageCircle,
  UsersRound,
  FileUp,
  Send,
  Settings2,
  History,
  RefreshCw,
  CheckCircle2,
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  UserRoundX,
  ShieldCheck,
  Plus,
} from "lucide-react";
import type { Contact, Channel } from "../../../lib/campaigns/contacts";
import type { Spec } from "../../../lib/campaigns/jobs";
import { challenge, destinations, renderLetter } from "../../../lib/campaigns/letter";
import { invitation, invitationId } from "../../../lib/campaigns/celebration.mjs";
import { start, tag } from "../../../lib/celebration/event";
import { Monitor, Smartphone, Eye, Download, FilePenLine } from "lucide-react";
import { request, date, errorMessage } from "../tools/request";
import s from "../tools/Tools.module.css";
import c from "./Panel.module.css";

type Job = {
  id: string;
  spec: Spec;
  status: string;
  revision: number;
  note: string;
  updated: string;
  resume_after?: string | null;
  total: number;
  accepted: number;
  pending: number;
  failed: number;
  uncertain: number;
  skipped: number;
  broadcast_id?: string | null;
  submitted?: number;
  report_at?: string | null;
  report_delivered?: number | null;
  bounced: number;
  permanent: number;
  transient: number;
  prepared_count?: number;
};
type Template = { name: string; language: string; preview: string; personal: boolean };
type Dashboard = {
  people: Contact[];
  mail: { ready: boolean; configured?: boolean; checkedAt?: string | null; from: string; reply: string; source: string };
  quota?: { today: number; month: number; daily: number; monthly: number };
  whatsapp: boolean;
  marketing?: {ready:boolean};
  worker: boolean;
  jobs: Job[];
  confirmations?: { total:number; accepted:number; pending:number; skipped:number; issues:number } | null;
};
type Selection = { available: number; count: number; ids: string[] };
type Preview = Selection & { digest: string; excluded: number; sample: { name: string; to: string }[] };
const deliveryLabels:Record<string,string> = {
  submitted:"Incluido en el envío de Resend",pending:"Pendiente",processing:"Procesando",accepted:"Aceptado",
  unknown:"Por verificar",failed:"Rechazado",skipped:"Omitido",
};
type Receipt = {
  digest: string;
  total: number;
  mailOut: number;
  waOut: number;
  review: number;
  created: number;
  matched: number;
  repeated: number;
  email?: number;
  whatsapp?: number;
};
const base: Spec = {
  channel: "email",
  title: "",
  subject: "",
  content: "",
  template: "",
  language: "",
  personal: false,
  country: "",
  source: "",
  stage: "",
  tag: "",
};
const tabs = [
  ["compose", "Crear campaña", Send],
  ["history", "Historial", History],
  ["people", "Destinatarios", UsersRound],
  ["import", "Importar Zoho", FileUp],
  ["settings", "Conexiones", Settings2],
] as const;
type Tab = (typeof tabs)[number][0];
const fmt = (n: number) => n.toLocaleString("es-AR");
const post = <T,>(payload: unknown) => request<T>("campaigns", "POST", payload);
const labels = { email: "Correo", whatsapp: "WhatsApp" };
const states: Record<string, string> = {
  draft: "Borrador",
  running: "En curso",
  assembling: "Preparando el segmento",
  submitting: "Verificar en Resend",
  paused: "En pausa",
  done: "Finalizada",
};
const state = (p: Contact, k: Channel) => (k === "email" ? p.mailState : p.waState);
const active = (p: Contact, k: Channel) => state(p, k) === "Disponible";
const distinct = (items: string[]) =>
  Array.from(new Set(items.filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
const defaultSender = "hola@novedades.gimnasiodelcerebro.com";
const blank = {
  people: [],
  jobs: [],
  worker: false,
  mail: { ready: false, from: "", reply: "", source: "" },
  whatsapp: false,
};
export default function CampaignPanel({ channel }: { channel: Channel }) {
  const isEmail = channel === "email";
  const empty = { ...base, channel, source: isEmail ? "" : "Zoho" };
  const [phone, setPhone] = useState(false);
  const [full, setFull] = useState(false);
  const enlarged = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!full) return;
    const dialog = enlarged.current;
    if (!dialog) return;
    const page = document.documentElement;
    const previous = page.style.overflow;
    dialog.showModal();
    page.style.overflow = "hidden";
    return () => {
      page.style.overflow = previous;
    };
  }, [full]);
  const [edit, setEdit] = useState(!isEmail);
  const started = useRef(false);
  const [data, setData] = useState<Dashboard>(blank);
  const [tab, setTab] = useState<Tab>("compose"),
    [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [spec, setSpec] = useState<Spec>(isEmail ? { ...empty, ...challenge } : empty),
    [current, setCurrent] = useState<Job | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null),
    [confirmed, setConfirmed] = useState(false);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const [testTo, setTestTo] = useState("");
  const [testName, setTestName] = useState("");
  const [marketingKey, setMarketingKey] = useState("");
  const [group, setGroup] = useState<{title:string; members:Map<string,string>} | null>(null);
  const [choices,setChoices] = useState<{ key:string; results:Selection } | null>(null);
  const [file, setFile] = useState<File | null>(null),
    [report, setReport] = useState<Receipt | null>(null);
  const [grants, setGrants] = useState({ email: false, whatsapp: false });
  const rows = useRef<Record<string, string>[]>([]);
  const [mail, setMail] = useState({ from: "", reply: "", token: "" });
  const top = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    const next = await request<Dashboard>("campaigns");
    if (!started.current && channel === "email") {
      const upcoming = next.jobs.find(
        (j) => j.id === invitationId && j.status === "draft" && Date.now() < start,
      );
      const featured = upcoming ?? next.jobs.find(
        (j) => j.spec.channel === "email" && j.status === "draft" && j.spec.template === challenge.template,
      );
      if (featured) {
        setSpec(featured.spec);
        setCurrent(featured);
      }
      started.current = true;
    }
    setData(next);
    setMail({ from: next.mail.from || defaultSender, reply: next.mail.reply, token: "" });
    setLoading(false);
    return next;
  }, [channel]);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        void load().catch((e) => {
          setError(errorMessage(e));
          setLoading(false);
        }),
      0,
    );
    return () => clearTimeout(timer);
  }, [load]);
  const running = data.jobs.some((j) => j.spec.channel === channel && ["running","assembling","submitting"].includes(j.status));
  useEffect(() => {
    if (tab !== "history" || !running || busy) return;
    let live = true;
    const timer = setInterval(() => {
      if (!document.hidden)
        void request<Job[]>("campaigns?view=history")
          .then((jobs) => {
            if (live) setData((old) => ({ ...old, jobs }));
          })
          .catch(() => {
            if (live) setError("No se pudo actualizar el progreso.");
          });
    }, 6000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [tab, running, busy]);
  function go(t: Tab) {
    setTab(t);
    setFull(false);
    setError("");
    setNotice("");
    setConfirmed(false);
    setPreview(null);
    setGroup(null);
    top.current?.scrollIntoView({ block: "start" });
  }
  function openGroup(title:string, members:Map<string,string>) {
    go("people");
    setGroup({title,members});
    setPage(0);
    setFilter("");
    setQuery("");
  }
  function openHistory(j: Job, onlyBounced=false) {
    void perform(async()=>{
      const entries = await request<{person:string|null;status:string;bounce_kind?:string}[]>("campaigns?view=recipients&id="+encodeURIComponent(j.id));
      const visible=entries.filter(r=>r.person && (!onlyBounced || r.bounce_kind));
      openGroup((onlyBounced?"Rebotes · ":"")+j.spec.title, new Map(visible.map(r=>[r.person!,
        r.bounce_kind==="permanent" ? "Rebote permanente" : r.bounce_kind==="transient" ? "Rebote temporal" :
        r.bounce_kind ? "Rebote por verificar" : deliveryLabels[r.status] || "Revisar"])));
    });
  }
  function sendSample() {
    if (!window.confirm("¿Enviar una sola prueba de «"+spec.subject+"» a "+testTo.trim()+"? Se usará un correo del cupo diario.")) return;
    void perform(async()=>{
      const result = await post<{message:string}>({action:"sampleMail",to:testTo.trim(),name:testName,confirm:true,spec:{...spec,title:spec.title.trim() || "Prueba"}});
      setNotice(result.message);
      top.current?.scrollIntoView({block:"start"});
      setData(old=>({...old,quota:old.quota && {...old.quota,today:old.quota.today+1,month:old.quota.month+1}}));
    });
  }
  function marketing(action:"connectMarketing"|"syncMarketing"|"unlinkMarketing") {
    const question = action==="connectMarketing" ? "¿Guardar la clave cifrada de acceso completo y sincronizar las bajas de Resend? No se enviará ninguna campaña." :
      action==="syncMarketing" ? "¿Aplicar al CRM las bajas de Resend? Se mantendrán las bajas anteriores." :
      "¿Desconectar Marketing? Se conservarán las confirmaciones individuales.";
    if(!window.confirm(question))return;
    void perform(async()=>{
      const result=await post<{message:string}>({action,confirm:true,token:action==="connectMarketing"?marketingKey:undefined});
      setMarketingKey("");
      await load();
      setNotice(result.message);
      top.current?.scrollIntoView({block:"start"});
    });
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
      top.current?.scrollIntoView({ block: "start" });
    } finally {
      setBusy(false);
    }
  }
  function change(patch: Partial<Spec>) {
    setSpec((old) => ({ ...old, ...patch }));
    setPreview(null);
    setConfirmed(false);
    setNotice("");
  }
  function compose(job?: Job) {
    setEdit(true);
    setCurrent(job?.status === "draft" ? job : null);
    setSpec(
      job ? { ...job.spec,
        excludeCampaign: isEmail && job.status !== "draft" ? job.id : job.spec.excludeCampaign,
        title: job.status === "draft" ? job.spec.title : ("Copia de " + job.spec.title).slice(0,100) } : empty,
    );
    go("compose");
  }
  function save(review: boolean) {
    void perform(async () => {
      const { id } = await post<{ id: string }>({
        action: "save",
        id: current?.id,
        revision: current?.revision,
        spec,
      });
      const jobs = await request<Job[]>("campaigns?view=history");
      const job = jobs.find((j) => j.id === id);
      if (!job) throw new Error("Actualiza el historial para ver el borrador.");
      setData((old) => ({ ...old, jobs }));
      setCurrent(job);
      setSpec(job.spec);
      setConfirmed(false);
      setPreview(null);
      setPreview(review ? await post<Preview>({ action: "review", id, revision: job.revision }) : null);
      if (review)
        setTimeout(() => document.getElementById("confirmar-campana")?.scrollIntoView({ block: "center" }), 80);
      setNotice(
        review ? "Borrador guardado. Revisa los destinatarios y el mensaje." : "Borrador guardado en Historial.",
      );
    });
  }
  function launch() {
    void perform(async () => {
      if (!current || !preview || !confirmed || !preview.count) return;
      if (
        !window.confirm(
          "¿Enviar «" +
            spec.title +
            "» por " +
            labels[spec.channel] +
            " a " +
            fmt(preview.count) +
            " destinatarios? " +
            (isEmail ? resumeNote : "Esta acción puede generar cargos del proveedor."),
        )
      )
        return;
      await post({
        action: "launch",
        id: current.id,
        revision: current.revision,
        count: preview.count,
        digest: preview.digest,
        confirm: true,
      });
      setSpec(empty);
      setCurrent(null);
      go("history");
      await load();
      setNotice("Campaña en cola. El servidor continuará aunque cierres el panel.");
    });
  }
  async function importFile(commit = false) {
    if (!file) return;
    if (!commit) rows.current = await (await import("./excel")).readZoho(file);
    const result = await post<Receipt>({
      action: commit ? "import" : "preview",
      rows: rows.current,
      digest: report?.digest,
      ...grants,
    });
    setReport(result);
    if (commit) {
      rows.current = [];
      setFile(null);
      setGrants({ email: false, whatsapp: false });
      await load();
      setNotice("Importación verificada. Puedes consultar las fichas en el CRM y en Destinatarios.");
    }
  }
  function permission(p: Contact) {
    const adding = state(p, channel) === "Sin permiso";
    const evidence = adding
      ? window.prompt("Indica cómo y cuándo autorizó " + p.name + " las campañas de " + labels[channel] + ".")
      : "";
    if (adding && !evidence) return;
    if (
      !adding &&
      !window.confirm(
        "¿Dar de baja a " +
          p[channel] +
          " de todas las campañas de " +
          labels[channel] +
          "? El bloqueo se conservará al importar de nuevo.",
      )
    )
      return;
    void perform(async () => {
      await post({
        action: "permission",
        channel,
        mode: adding ? "grant" : "block",
        id: p.id,
        revision: p.revision,
        evidence,
      });
      await load();
      setNotice(adding ? "Permiso registrado." : "Baja registrada.");
    });
  }
  const { people } = data;
  const jobs = data.jobs.filter((j) => j.spec.channel === channel);
  const latest = isEmail && jobs.find(j=>j.broadcast_id && j.status==="done");
  const segment = people.filter(
    (p) =>
      (!spec.country || spec.country === p.country) &&
      (!spec.stage || p.stage === spec.stage) &&
      (!spec.source || p.channels.split(", ").includes(spec.source)) &&
      (!spec.tag || p.tags.split("|").includes(spec.tag)),
  );
  const isInvitation = isEmail && spec.template === invitation.template;
  const bulk = isEmail && spec.delivery==="broadcast";
  const selectionKey = JSON.stringify({source:spec.source,stage:spec.stage,country:spec.country,tag:spec.tag,
    template:spec.template,excludeCampaign:spec.excludeCampaign,limit:spec.limit});
  const needsSelection = isEmail && (isInvitation || !!spec.excludeCampaign);
  useEffect(()=>{
    if (!needsSelection || loading || tab!=="compose") return;
    let live=true;
    const timer = setTimeout(()=>{
      void post<Selection>({action:"selection",spec:{...base,title:"Selección",...JSON.parse(selectionKey)}})
        .then(results=>{if(live)setChoices({key:selectionKey,results})})
        .catch(e=>{if(live)setError(errorMessage(e))});
    },230);
    return ()=>{live=false;clearTimeout(timer)};
  },[selectionKey,needsSelection,loading,tab,people]);
  const filtered = segment.filter((p) =>
    active(p, spec.channel) && !(isInvitation && (p.tags.split("|").includes(tag) || p.channels.split(", ").includes("GDC Celebration"))),
  );
  const activeChoice = preview || (needsSelection && choices?.key===selectionKey ? choices.results : null);
  const pendingSelection = needsSelection && !activeChoice;
  const available = activeChoice?.available ?? filtered.length;
  const chosen = activeChoice?.ids ?? filtered.slice(0,isEmail ? spec.limit : undefined).map(p=>p.id);
  const tooMany = !!(isEmail && spec.limit && spec.limit > available);
  const list = people.filter(
    (p) =>
      (!group || group.members.has(p.id)) &&
      (!filter || state(p, channel) === filter) &&
      [p.name, p.phone, p.email, p.country, p.channels, p.tags, group?.members.get(p.id)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(list.length / 25)),
    pos = Math.min(page, pages - 1);

  const connected = isEmail ? data.mail.ready : data.whatsapp;
  const saved = !mail.token && mail.from === data.mail.from && mail.reply === data.mail.reply;
  const count = chosen.length;
  const daily = data.quota?.daily || 100;
  const remaining = data.quota
    ? Math.max(0, Math.min(daily - data.quota.today, data.quota.monthly - data.quota.month))
    : null;
  const days = count ? 1+Math.ceil(Math.max(0,count-(remaining??daily))/daily) : 0;
  const resumeNote = bulk
    ? "Se enviará una campaña de Resend Marketing. Solo se sincronizarán las direcciones seleccionadas. Las bajas se respetan y el nombre se toma de Resend si está disponible."
    : isInvitation
    ? "Solo se envían invitaciones hasta el inicio del evento. Al comenzar se omiten las pendientes. El cupo se comparte con las confirmaciones."
    : days > 1
    ? "La campaña se enviará en varias tandas automáticas, con un máximo de " + fmt(daily) + " correos por día."
    : "Si se agota el cupo, los correos pendientes se enviarán cuando vuelva a estar disponible.";
  const fields = [
    ["source", "Origen", distinct(["Zoho", ...people.flatMap((p) => p.channels.split(", "))])],
    ["country", "País", distinct(people.map((p) => p.country))],
    ["stage", "Etapa del CRM", distinct(people.map((p) => p.stage))],
    ["tag", "Etiqueta del CRM", distinct(people.flatMap((p) => p.tags.split("|")))],
  ] as const;
  const sample = testName.trim() || "Andrea";
  const html = isEmail ? renderLetter(spec, sample).html : "";
  function download() {
    const a = document.createElement("a");
    const blob = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    a.href = blob;
    a.download = "gimnasio-vista-previa.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(blob), 2000);
  }
  function emailPreview(expanded: boolean) {
    return (
      <>
        <div className={c.mode}>
          <button aria-label="Escritorio" aria-pressed={!phone} onClick={() => setPhone(false)}>
            <Monitor /> Escritorio
          </button>
          <button aria-label="Móvil" aria-pressed={phone} onClick={() => setPhone(true)}>
            <Smartphone /> Móvil
          </button>
          <button onClick={() => (expanded ? enlarged.current?.close() : setFull(true))}>
            <Eye />
            {expanded ? "Cerrar vista" : "Ampliar"}
          </button>
          <button onClick={download} title="Descargar una muestra sin datos del CRM">
            <Download /> HTML de muestra
          </button>
        </div>
        <div className={c.inbox}>
          <b>{render(spec.subject) || "Asunto del correo"}</b>
          <span>{render(spec.preheader || "")}</span>
        </div>
        <div className={c.canvas} data-phone={phone}>
          <iframe
            title={expanded ? "Vista ampliada del correo" : "Vista previa del correo"}
            srcDoc={html}
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
          />
        </div>
      </>
    );
  }
  const metrics = [
    ["Total en el CRM", people.length, UsersRound, ""],
    [
      isEmail ? "Correos habilitados" : "Números habilitados",
      people.filter((p) => active(p, channel)).length,
      isEmail ? Mail : MessageCircle,
      "Disponible",
    ],
    [
      isEmail ? "Bajas de correo" : "Bajas de WhatsApp",
      people.filter((p) => state(p, channel) === "Baja").length,
      UserRoundX,
      "Baja",
    ],
  ] as const;
  const render = (v: string) => v.replaceAll(isEmail ? "{{nombre}}" : "{{1}}", () => sample);
  return (
    <div className={s.tools + " " + c.root} data-site="gym" ref={top}>
      <div className={s.heading}>
        <div>
          <small>Comunicación · CRM</small>
          <h1>{isEmail ? "Mailing" : "Campañas de WhatsApp"}</h1>
          <p>
            {isEmail
              ? "Elige contactos del CRM, envía una prueba y confirma la campaña desde aquí."
              : "Prepara mensajes con plantillas aprobadas en WhatsApp Business."}
          </p>
        </div>
        <div className={s.actions}>
          <a className={c.link} href="/admin/crm">
            <ArrowLeft /> CRM
          </a>
          <button
            disabled={busy}
            onClick={() =>
              void perform(async () => {
                setChoices(null);
                setPreview(null);
                await load();
                setNotice("Datos actualizados.");
              })
            }
          >
            <RefreshCw /> Actualizar
          </button>
        </div>
      </div>
      {loading ? (
        <p role="status">Cargando contactos y permisos…</p>
      ) : (
        <>
          <div className={c.metrics}>
            {metrics.map(([title, value, Icon, f]) => (
              <button
                key={title}
                onClick={() => {
                  setQuery("");
                  setFilter(f);
                  setPage(0);
                  go("people");
                }}
              >
                <span>
                  <Icon /> {title}
                </span>
                <strong>{fmt(value)}</strong>
              </button>
            ))}
          </div>
          {latest && tab==="compose" && <div className={c.followUp}>
            <div>
              <b>{latest.spec.title}</b>
              <span>{fmt(latest.submitted||0)} destinatarios del CRM
                {latest.report_at && latest.report_delivered!=null &&
                  " · "+fmt(latest.report_delivered)+" entregas confirmadas · "+fmt(latest.bounced)+" rebotes · Informe del "+date(latest.report_at)}
              </span>
            </div>
            <button disabled={busy} onClick={()=>go("history")}><History/> Ver historial</button>
          </div>}
          {isEmail && data.confirmations && <div className={c.followUp}>
            <div><b>GDC Celebration · Confirmaciones de inscripción</b>
              <span>{fmt(data.confirmations.total)} inscripciones · {fmt(data.confirmations.accepted)} correos aceptados · {fmt(data.confirmations.pending)} pendientes · {fmt(data.confirmations.skipped)} omitidos
                {!!data.confirmations.issues && " · "+fmt(data.confirmations.issues)+" por revisar"}</span>
            </div>
            <a href="/admin/crm/inscritos" className={c.link}>Ver inscritos <ArrowUpRight /></a>
          </div>}
          <nav className={c.tabs} aria-label={isEmail ? "Mailing" : "Campañas de WhatsApp"}>
            {tabs.map(([id, name, Icon]) => (
              <button key={id} disabled={busy} aria-pressed={tab === id} onClick={() => go(id)}>
                <Icon />
                {id === "compose" && isEmail
                  ? "Diseño del correo"
                  : id === "settings"
                    ? isEmail
                      ? connected ? "Resend · Conectado" : "Conectar Resend"
                      : "Conectar Meta"
                    : id === "history"
                      ? "Borradores e historial"
                      : name}
              </button>
            ))}
          </nav>
          {tab !== "settings" && !connected && (
            <div className={c.alert}>
              <div>
                <strong>{isEmail ? data.mail.configured ? "Pendiente de prueba" : "Resend pendiente" : "WhatsApp Business pendiente"}</strong> · Puedes preparar y guardar
                borradores.
              </div>
              <button onClick={() => go("settings")}>
                Ver pasos <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
      {isEmail && !loading && (
        <details className={c.guide}>
          <summary>Cómo usar Mailing · Guía rápida</summary>
          <ol>
            <li><b>Conecta Resend una sola vez.</b> Guarda el remitente y la clave de solo envío. Prueba la conexión con el simulador. Si ya figura «Conectado», puedes seguir.</li>
            <li><b>Prepara el correo.</b> Elige GDC Celebration, el reto de memoria o una carta nueva. Abre «Editar contenido y botón». Usa <code>{"{{nombre}}"}</code> para el saludo. Comprueba Móvil y Escritorio. Guarda el borrador.</li>
            <li>Envía una prueba a tu correo para comprobar el diseño y los botones. Esta prueba solo llega a la dirección que escribas.</li>
            <li>Usa los filtros del CRM. Puedes elegir una cantidad exacta, excluir un envío anterior y revisar el listado completo. Para otra tanda de la misma campaña, usa «Duplicar» en el historial. El panel excluye el envío original.</li>
            <li><b>Revisa y confirma.</b> «Revisar campaña» guarda el borrador y te permite comprobar los primeros destinatarios. Para iniciar el envío, marca la casilla, pulsa Enviar y confirma el total.</li>
            <li>Consulta «Borradores e historial». Puedes pausar la cola o la preparación de un grupo. Una vez aceptado el envío masivo, revisa las entregas en el informe de Resend.</li>
          </ol>
          <p>GDC prepara los envíos con las fichas del CRM. Resend entrega los correos. Las altas de Celebration reciben su confirmación por separado. Solo entran en las promociones si autorizaron novedades.</p>
        </details>
      )}
      {error && (
        <p role="alert" className={c.error}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className={c.success}>
          {notice}
        </p>
      )}
      {!loading && (
        <fieldset disabled={busy} className={c.fieldset}>
          {tab === "compose" && (
            <div className={isEmail ? c.mailLayout : c.layout}>
              <section className={c.card}>
                <div className={s.bar}>
                  <h2>
                    {isEmail
                      ? current
                        ? "Borrador de correo"
                        : "Nuevo correo"
                      : current
                        ? "Editar borrador"
                        : "Nueva campaña"}
                  </h2>
                  {(spec.title || current) && (
                    <button
                      onClick={() => {
                        if (window.confirm("¿Empezar otra campaña? Los cambios sin guardar se perderán."))
                          compose();
                      }}
                    >
                      <Plus />
                      {isEmail ? "Nuevo correo" : "Nueva"}
                    </button>
                  )}
                </div>
                <label>
                  Nombre interno
                  <input
                    value={spec.title}
                    maxLength={100}
                    placeholder="Ej. Inscripciones de enero"
                    onChange={(e) => change({ title: e.target.value })}
                  />
                </label>
                {isEmail && (
                  <>
                    <label>
                      Diseño
                      <select
                        value={spec.template}
                        onChange={(e) => {
                          if (
                            spec.content &&
                            !window.confirm(
                              "¿Cambiar de diseño y reemplazar los textos del editor? Se conservarán los borradores guardados.",
                            )
                          )
                            return;
                          const clear = { activities: undefined, closing: undefined, challenge: undefined, hint: undefined };
                          if (e.target.value === invitation.template) {
                            change({ ...clear, ...invitation });
                          } else if (e.target.value === challenge.template) {
                            change({ ...clear, ...challenge });
                          } else {
                            change({
                              ...clear,
                              title: "",
                              template: "",
                              content: "",
                              subject: "",
                              headline: "",
                              preheader: "",
                              button: "",
                              destination: "entrenamientos",
                            });
                          }
                          setCurrent(null);
                          setEdit(true);
                        }}
                      >
                        <option value={invitation.template}>GDC Celebration 2026–2027 · Invitación</option>
                        <option value={challenge.template}>Estimulación cerebral · Reto de memoria</option>
                        <option value="">Carta del Gimnasio</option>
                      </select>
                    </label>
                    <label>
                      Asunto
                      <input
                        value={spec.subject}
                        maxLength={150}
                        onChange={(e) => change({ subject: e.target.value })}
                      />
                    </label>
                    <label>
                      Texto de vista previa
                      <input
                        value={spec.preheader || ""}
                        maxLength={155}
                        onChange={(e) => change({ preheader: e.target.value })}
                      />
                    </label>
                    <button className={c.edit} aria-expanded={edit} onClick={() => setEdit(!edit)}>
                      <FilePenLine />
                      {edit ? "Ocultar editor" : "Editar contenido y botón"}
                    </button>
                    {edit && (
                      <>
                        <label>
                          Título visible
                          <input
                            maxLength={95}
                            value={spec.headline || ""}
                            onChange={(e) => change({ headline: e.target.value })}
                          />
                        </label>
                        <label>
                          {spec.template === challenge.template ? "Saludo e instrucciones" : isInvitation ? "Saludo e invitación" : "Mensaje"}
                          <textarea
                            rows={5}
                            value={spec.content}
                            maxLength={15000}
                            onChange={(e) => change({ content: e.target.value })}
                          />
                        </label>
                        <p>
                          Usa <code>{"{{nombre}}"}</code> para personalizar el saludo. El ejemplo usa un nombre
                          ficticio.
                        </p>
                        {isInvitation && (
                          <>
                            <label>
                              Actividades · una por línea
                              <textarea rows={6} maxLength={1200} value={spec.activities ?? invitation.activities}
                                onChange={(e) => change({ activities: e.target.value })} />
                            </label>
                            <label>
                              Despedida
                              <textarea rows={6} maxLength={1600} value={spec.closing ?? invitation.closing}
                                onChange={(e) => change({ closing: e.target.value })} />
                            </label>
                          </>
                        )}
                        {spec.template === challenge.template && (
                          <>
                            <label>
                              Pregunta del reto
                              <textarea
                                rows={4}
                                maxLength={320}
                                value={spec.challenge || ""}
                                onChange={(e) => change({ challenge: e.target.value })}
                              />
                            </label>
                            <label>
                              Segunda ronda
                              <textarea
                                rows={4}
                                maxLength={400}
                                value={spec.hint || ""}
                                onChange={(e) => change({ hint: e.target.value })}
                              />
                            </label>
                          </>
                        )}
                        <label>
                          Texto del botón
                          <input
                            maxLength={55}
                            value={spec.button || ""}
                            onChange={(e) => change({ button: e.target.value })}
                            placeholder="Opcional"
                          />
                        </label>
                        <label>
                          Destino del botón
                          <select
                            disabled={isInvitation}
                            value={isInvitation ? invitation.destination : spec.destination || "entrenamientos"}
                            onChange={(e) => change({ destination: e.target.value as Spec["destination"] })}
                          >
                            {Object.entries(destinations).map(([id, label]) => (
                              <option value={id} key={id}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                  </>
                )}
                {isEmail && <div className={c.sample}>
                  <h3><Mail /> Prueba individual</h3>
                  <label>Enviar una copia a
                    <input type="email" maxLength={254} autoComplete="off" placeholder="tu@correo.com" value={testTo}
                      onChange={e=>setTestTo(e.target.value)} />
                  </label>
                  <label>Nombre de ejemplo
                    <input maxLength={70} value={testName} placeholder="Andrea" onChange={e=>setTestName(e.target.value)} />
                  </label>
                  <button type="button" onClick={sendSample}
                    disabled={!connected||!remaining||!spec.subject.trim()||!spec.content.trim()||!/^[^\s,;@]+@[^\s,;@]+\.[^\s,;@]+$/.test(testTo.trim())}>
                    <Send/> Enviar prueba
                  </button>
                  <small>Solo llega a esa dirección. Usa un correo del cupo diario y no modifica la lista.</small>
                </div>}
                <h3>{isEmail ? "Destinatarios del CRM" : "1. Elige el público"}</h3>
                <div className={c.two}>
                  {fields.map(([key, title, options]) => (
                    <label key={key}>
                      {title}
                      <select value={spec[key]} onChange={(e) => change({ [key]: e.target.value })}>
                        <option value="">Todos</option>
                        {options.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {isEmail && <>
                  <label>Excluir contactos de un envío anterior
                    <select value={spec.excludeCampaign || ""} onChange={e=>change({excludeCampaign:e.target.value || undefined})}>
                      <option value="">Sin exclusiones adicionales</option>
                      {jobs.filter(j=>j.status!=="draft"&&j.total>0).map(j=><option key={j.id} value={j.id}>{j.spec.title} · {fmt(j.total)}</option>)}
                    </select>
                  </label>
                  <label>Cantidad exacta de correos
                    <input type="number" min="1" max="100000" step="1" inputMode="numeric" value={spec.limit??""}
                      placeholder="Todos los habilitados" onChange={e=>change({limit:e.target.value===""?undefined:Math.max(1,Math.min(100000,Math.floor(Number(e.target.value))))})}/>
                  </label>
                  <div className={c.mode}>
                    {[100,300,700].map(n=><button type="button" key={n} aria-pressed={spec.limit===n} onClick={()=>change({limit:n})}>{n}</button>)}
                    <button type="button" aria-pressed={!spec.limit} onClick={()=>change({limit:undefined})}>Todos</button>
                  </div>
                  <label>Modalidad de envío
                    <select value={spec.delivery||"queue"} onChange={e=>change({delivery:e.target.value as Spec["delivery"]})}>
                      <option value="queue">Tandas diarias · Correo individual</option>
                      <option value="broadcast">Campaña masiva · Resend Marketing</option>
                    </select>
                  </label>
                  {bulk && !data.marketing?.ready && <div className={c.quota}>
                    <span>La selección masiva necesita habilitar Marketing. Las tandas diarias ya usan tu conexión de correo.</span>
                    <button onClick={()=>go("settings")}>Ver conexión de Marketing</button>
                  </div>}
                  {bulk && !pendingSelection && count>1000 && <p role="alert" className={c.warning}>Reduce la selección. Marketing Free permite hasta 1.000 contactos almacenados en toda la cuenta.</p>}
                </>}
                <p>{pendingSelection?"Consultando exclusiones…":fmt(available)+" de "+fmt(segment.length)+" fichas disponibles."} Se excluyen bajas, destinos compartidos, datos incompletos y fichas sin permiso.
                  {isEmail && " También se omiten los correos de prueba, los que necesitan revisión y los rebotes permanentes."}
                  {isInvitation && " También se excluyen los inscritos y quienes ya recibieron esta invitación o están en su cola."}
                </p>
                {isEmail && !pendingSelection && <>
                  {tooMany && <p className={c.warning} role="alert">Hay {fmt(available)} disponibles. Reduce la cantidad o cambia los filtros.</p>}
                  <button type="button" disabled={!count} onClick={()=>openGroup("Selección para la campaña",new Map(chosen.map(id=>[id,"Seleccionado"])))}>
                    <UsersRound /> Ver {fmt(count)} contactos seleccionados
                  </button>
                </>}
                {!isEmail && <h3>2. Prepara el mensaje</h3>}
                {!isEmail && (
                  <>
                    <p>
                      Usa una plantilla de marketing aprobada por Meta. Incluye en el cuerpo «Responde BAJA para
                      salir» y, si quieres, <code>{"{{1}}"}</code> para el nombre.
                    </p>
                    <button
                      disabled={!data.whatsapp}
                      onClick={() =>
                        void perform(async () => {
                          const result = await request<Template[]>("campaigns?view=templates");
                          setTemplates(result);
                          if (!result.length)
                            setNotice("No se encontraron plantillas compatibles. Abre Conectar Meta.");
                        })
                      }
                    >
                      <RefreshCw /> Cargar plantillas de Meta
                    </button>
                    <label>
                      Plantilla e idioma
                      <select
                        value={spec.template + "|" + spec.language}
                        onChange={(e) => {
                          const t = templates.find((x) => x.name + "|" + x.language === e.target.value);
                          if (t)
                            change({
                              template: t.name,
                              language: t.language,
                              personal: t.personal,
                              content: t.preview,
                            });
                        }}
                      >
                        <option value="|">Selecciona una plantilla</option>
                        {templates.map((t) => (
                          <option key={t.name + t.language} value={t.name + "|" + t.language}>
                            {t.name} · {t.language}
                          </option>
                        ))}
                      </select>
                    </label>
                    {spec.template && (
                      <p>
                        {spec.template} · {spec.language}
                      </p>
                    )}
                  </>
                )}
                <div className={s.actions}>
                  <button onClick={() => save(false)} disabled={!spec.title.trim()}>
                    Guardar borrador
                  </button>
                  <button
                    className={s.primary}
                    disabled={
                      !spec.title.trim() || tooMany || pendingSelection ||
                      !spec.content.trim() ||
                      (isEmail
                        ? !spec.subject.trim() || (spec.template === challenge.template && !spec.challenge?.trim())
                        : !spec.template)
                    }
                    onClick={() => save(true)}
                  >
                    Revisar campaña <ChevronRight />
                  </button>
                </div>
              </section>
              <aside className={c.card + " " + c.preview}>
                <div className={s.bar}>
                  <h2>Vista previa</h2>
                  <span className={c.badge} data-ok={connected}>
                    {connected ? "Configurado" : isEmail && data.mail.configured ? "Falta la prueba" : "Sin conectar"}
                  </span>
                </div>
                <div className={c.count}>
                  <strong>{pendingSelection?"…":fmt(count)}</strong> destinatarios por {labels[spec.channel]}
                </div>
                {isEmail ? (
                  <>
                    {bulk?<div className={c.quota}>
                      <b>Resend Marketing · Hasta 1.000 contactos almacenados</b>
                      <span>La capacidad incluye los contactos anteriores. El panel comprueba las bajas y el cupo antes de preparar el envío. Las confirmaciones conservan su cupo diario.</span>
                    </div>:<div className={c.quota}>
                      <b>Resend Free · {remaining === null ? fmt(daily) + " al día" : "Hasta " + fmt(remaining) + " de " + fmt(daily) + " disponibles hoy"}</b>
                      {isInvitation ? (
                        <span>Las confirmaciones también usan este cupo. Las invitaciones se detienen el 30 de diciembre a las 12:00 de Colombia. Si el cupo se agota, parte del público puede quedar fuera. <a href="https://resend.com/settings/usage" target="_blank" rel="noreferrer">Ver consumo en Resend</a></span>
                      ) : count > 0 && <span>Al menos {days} {days === 1 ? "día" : "días"} con el cupo completo</span>}
                    </div>}
                    {emailPreview(false)}
                    {full && (
                      <dialog
                        ref={enlarged}
                        className={c.full}
                        onClose={() => setFull(false)}
                        aria-label="Vista previa ampliada del correo"
                      >
                        {emailPreview(true)}
                      </dialog>
                    )}
                    <p>Cada destinatario recibirá su propio enlace de baja.</p>
                  </>
                ) : (
                  <>
                    <div className={c.mock} data-channel="whatsapp">
                      <strong>WhatsApp Business</strong>
                      <div>{render(spec.content) || "Tu mensaje aparecerá aquí."}</div>
                    </div>
                    <p>Ejemplo con un nombre ficticio. Los mensajes son individuales.</p>
                  </>
                )}
                {preview && (
                  <>
                    <h3 id="confirmar-campana">{isEmail ? "Confirma los destinatarios" : "3. Confirma el público"}</h3>
                    <p>{fmt(preview.excluded)} exclusiones en el segmento. Primeros destinos</p>
                    <ul>
                      {preview.sample.map((x) => (
                        <li key={x.to}>
                          {x.name} · {x.to}
                        </li>
                      ))}
                    </ul>
                    {isEmail && data.mail.from && <p>Desde {data.mail.from}</p>}
                    {isEmail && <p>{resumeNote} Cada baja se comprueba antes del envío individual.</p>}
                    {isEmail && !connected && <button onClick={() => go("settings")}>Completar conexión de Resend</button>}
                    {!data.worker && <p>El servicio de envíos aún no está activo.</p>}
                    <label className={c.check}>
                      <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                      Revisé el mensaje, los permisos y el número de destinatarios.
                    </label>
                    <button
                      className={s.primary}
                      disabled={!data.worker || !connected || !confirmed || !preview.count || tooMany || (bulk&&(!data.marketing?.ready||count>1000))}
                      onClick={launch}
                    >
                      <Send /> Enviar a {fmt(preview.count)} personas
                    </button>
                  </>
                )}
                <details>
                  <summary>Cómo funciona el envío</summary>
                  <p>
                    Filtra la lista de destinatarios. Guarda o revisa el borrador. Solo al confirmar el envío se
                    inicia la campaña. Consulta el progreso o pausa la cola en Historial. Las bajas se comprueban
                    antes de cada envío.
                  </p>
                </details>
              </aside>
            </div>
          )}
          {tab === "history" && (
            <section className={c.card}>
              <div className={s.bar}>
                <h2>Historial y borradores</h2>
                <button onClick={() => compose()}>
                  <Plus />
                  Nueva campaña
                </button>
              </div>
              <p>
                Los mensajes aceptados por el proveedor aún pueden rebotar. El servidor procesa la cola aunque
                cierres esta pestaña. Las pausas afectan a los mensajes pendientes.
              </p>
              {!jobs.length && (
                <div className={c.none}>
                  Todavía no hay campañas en este canal. Guarda tu primer borrador en el editor.
                </div>
              )}
              {jobs.map((j) => (
                <article key={j.id} className={c.job}>
                  <div>
                    <span className={c.badge} data-ok={j.status === "done"}>
                      {j.status === "running" && j.resume_after ? "Esperando cupo" : states[j.status]}
                    </span>
                    <h3>{j.spec.title}</h3>
                    <p>
                      {labels[j.spec.channel]} · {date(j.updated)} ·{" "}
                      {[j.spec.source, j.spec.country, j.spec.tag, j.spec.stage].filter(Boolean).join(" · ") ||
                        "Todos los contactos"}
                    </p>
                    {j.status==="assembling" && <p>{fmt(j.prepared_count||0)} de {fmt(j.total)} contactos preparados en Resend</p>}
                    {j.broadcast_id ? <div className={c.external}>
                      <strong>{j.status==="done"?fmt(j.submitted||0)+" incluidos · "+fmt(j.skipped)+" omitidos":"Resultado por confirmar"} · Resend Broadcasts</strong>
                      <a href={"https://resend.com/broadcasts/"+j.broadcast_id} target="_blank" rel="noreferrer">Informe en Resend <ArrowUpRight /></a>
                      {j.report_at && j.report_delivered!=null && <div className={c.delivery}>
                        <span><b>{fmt(j.report_delivered)}</b> entregas confirmadas</span>
                        <span><b>{fmt(j.bounced)}</b> rebotes</span>
                        <span><b>{fmt(Math.max(0,(j.submitted||0)-j.bounced-j.report_delivered))}</b> sin confirmar</span>
                        <small>Entregas verificadas el {date(j.report_at)}. Las cifras pueden cambiar en Resend.</small>
                      </div>}
                      {j.bounced>0 && <span>{fmt(j.permanent)} rebotes permanentes · {fmt(j.transient)} temporales
                        {j.bounced>j.permanent+j.transient && " · "+fmt(j.bounced-j.permanent-j.transient)+" por revisar"}. Se excluyen las direcciones con rebote permanente.</span>}
                    </div> : j.status !== "draft" && (
                      <>
                        <progress value={j.total - j.pending - j.uncertain} max={j.total || 1} />
                        <p>
                          {j.total} previstos · {j.accepted} aceptados · {j.pending} pendientes · {j.skipped}{" "}
                          omitidos · {j.failed} rechazados · {j.uncertain} por confirmar
                        </p>
                      </>
                    )}
                    {j.note && <p className={j.resume_after && j.status === "running" ? c.quota : c.error}>
                      {j.note} {j.resume_after && j.status === "running" && <>Próximo intento automático el {date(j.resume_after)}.</>}
                    </p>}
                    <details>
                      <summary>Ver mensaje</summary>
                      <div className={c.message}>
                        {j.spec.subject || j.spec.template}
                        {"\n"}
                        {j.spec.template === invitation.template && isEmail ? renderLetter(j.spec, sample).text : j.spec.content}
                      </div>
                    </details>
                  </div>
                  <div className={s.actions}>
                    {isEmail && j.total>0 && <button onClick={()=>openHistory(j)}><UsersRound/> Ver destinatarios</button>}
                    {isEmail && j.bounced>0 && <button onClick={()=>openHistory(j,true)}>Ver rebotes ({fmt(j.bounced)})</button>}
                    {isEmail && j.broadcast_id && j.status==="done" && data.marketing?.ready &&
                      <button disabled={busy} onClick={()=>void perform(async()=>{
                        if(!window.confirm("¿Actualizar las bajas y los rebotes de Resend? Las direcciones con rebote permanente quedarán excluidas de las campañas."))return;
                        const result=await post<{bounces:number}>({action:"syncRejections",id:j.id,confirm:true});
                        await load();
                        setNotice("Bajas actualizadas. "+fmt(result.bounces)+" rebotes registrados.");
                      })}><RefreshCw/> Actualizar bajas y rebotes</button>}
                    <button onClick={() => compose(j)}>{j.status === "draft" ? "Editar" : "Duplicar"}</button>
                    {isEmail && j.status==="paused" && !j.broadcast_id && j.pending>0 &&
                      <button disabled={busy} onClick={()=>void perform(async()=>{
                        if(!window.confirm("¿Cerrar la campaña y omitir los "+fmt(j.pending)+" correos pendientes? Se conservará el historial y podrás preparar otra lista."))return;
                        await post({action:"stopPending",id:j.id,revision:j.revision,confirm:true});
                        await load();
                      })}>Cancelar pendientes</button>}
                    {["running", "paused","assembling"].includes(j.status) && (
                      <button
                        onClick={() =>
                          void perform(async () => {
                            const resume = j.status === "paused";
                            if (
                              resume &&
                              !window.confirm(
                                "¿Continuar solo con los mensajes pendientes de esta campaña? Los rechazados o inciertos no se repetirán.",
                              )
                            )
                              return;
                            await post({
                              action: resume ? "resume" : "pause",
                              id: j.id,
                              revision: j.revision,
                              confirm: true,
                            });
                            await load();
                          })
                        }
                      >
                        {j.status === "paused" ? "Reanudar" : "Pausar"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}
          {tab === "people" && (
            <section className={c.card}>
              <div className={s.bar}>
                <h2>{group ? group.title : "Destinatarios y permisos"}</h2>
                <a className={c.link} href="/admin/crm">
                  Editar fichas <ArrowUpRight />
                </a>
              </div>
              {group && <div className={c.followUp}>
                <span>{fmt(list.length)} fichas del CRM · Datos y permisos actuales</span>
                <button onClick={()=>go("compose")}><ArrowLeft/> Volver al correo</button>
                <button onClick={()=>go("history")}>Historial</button>
                <button onClick={()=>go("people")}>Todos los contactos</button>
              </div>}
              <p>
                Los permisos son individuales. Si cambias el dato en el CRM, confirma otra vez el permiso. Una baja
                bloquea ese destino en todas las listas del canal.
              </p>
              <div className={c.filters}>
                <label>
                  Buscar
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(0);
                    }}
                    placeholder="Nombre, país, Zoho, contacto…"
                  />
                </label>
                <label>
                  Estado
                  <select
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="">Todos</option>
                    {[
                      "Disponible",
                      "Baja",
                      "Sin permiso",
                      "Compartido",
                      "Sin dato",
                      ...(!isEmail ? ["Revisar número"] : ["Rebote permanente","Revisar correo"]),
                    ].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className={c.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th>Persona</th>
                      <th>{labels[channel]}</th>
                      <th>Origen</th>
                      <th>Estado</th>
                      <th>Permiso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.slice(pos * 25, pos * 25 + 25).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.name || "Sin nombre"}</strong>
                          <small>{p.country}</small>
                          {group && <small>{group.members.get(p.id)}</small>}
                        </td>
                        <td>{p[channel] || (channel === "whatsapp" ? p.phone : "") || "—"}</td>
                        <td>
                          {p.channels}
                          <small>{p.tags.replaceAll("|", " · ")}</small>
                        </td>
                        <td>
                          <span className={c.badge} data-ok={active(p, channel)}>
                            {state(p, channel)}
                          </span>
                        </td>
                        <td>
                          {active(p, channel) || state(p, channel) === "Sin permiso" ? (
                            <button onClick={() => permission(p)}>
                              {active(p, channel) ? "Dar de baja" : "Registrar permiso"}
                            </button>
                          ) : state(p, channel) === "Baja" ? (
                            "Bloqueado"
                          ) : (
                            "Revisar en CRM"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={s.bar}>
                <p>
                  {fmt(list.length)} fichas · Página {pos + 1} de {pages}
                </p>
                <div className={s.actions}>
                  <button aria-label="Anterior" disabled={!pos} onClick={() => setPage(pos - 1)}>
                    <ChevronLeft />
                  </button>
                  <button aria-label="Siguiente" disabled={pos + 1 >= pages} onClick={() => setPage(pos + 1)}>
                    <ChevronRight />
                  </button>
                </div>
              </div>
            </section>
          )}
          {tab === "import" && (
            <section className={c.card}>
              <h2>Importar contactos desde Zoho</h2>
              <p>
                Usa el Excel original de Contactos, con la primera hoja en español y las columnas de baja. Hasta
                5.000 filas por archivo. Las fichas ya vinculadas conservan sus ediciones. Los permisos nuevos
                requieren confirmación y las bajas siempre se conservan.
              </p>
              <label>
                Archivo .xlsx
                <input
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] || null);
                    setReport(null);
                    rows.current = [];
                  }}
                />
              </label>
              <p>
                Se procesan en el navegador únicamente los campos necesarios. No se copian el documento de identidad
                ni la fecha de nacimiento al CRM.
              </p>
              {[channel].map((k) => (
                <label key={k} className={c.check}>
                  <input
                    type="checkbox"
                    checked={grants[k]}
                    onChange={(e) => {
                      setGrants({ ...grants, [k]: e.target.checked });
                      setReport(null);
                    }}
                  />
                  Confirmo la autorización para {labels[k]} de las personas sin baja y con datos válidos.
                </label>
              ))}
              <button disabled={!file} onClick={() => void perform(() => importFile())}>
                <FileUp /> Analizar sin importar
              </button>
              {report && (
                <div className={c.receipt}>
                  <h3>{report.email === undefined ? "Resumen previo" : "Importación completada"}</h3>
                  <p>
                    {fmt(report.total)} fichas · {report.created} nuevas · {report.matched} coincidencias ·{" "}
                    {report.repeated} ya importadas
                  </p>
                  <p>
                    {isEmail ? report.mailOut : report.waOut} bajas de {labels[channel]} · {report.review} fichas
                    para revisar
                  </p>
                  {report.email === undefined ? (
                    <button
                      className={s.primary}
                      disabled={!file}
                      onClick={() => void perform(() => importFile(true))}
                    >
                      Confirmar importación
                    </button>
                  ) : (
                    <p>
                      {isEmail ? report.email : report.whatsapp} destinos habilitados para {labels[channel]}.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
          {tab === "settings" && (
            <div className={c.settings}>
              {isEmail ? (
                <section className={c.card}>
                  <div className={s.bar}>
                    <h2>
                      <Mail /> Correo con Resend
                    </h2>
                    <span className={c.badge} data-ok={data.mail.ready}>
                      {data.mail.ready ? "Conectado" : data.mail.configured ? "Falta la prueba" : "Pendiente"}
                    </span>
                  </div>
                  <div className={c.quota}>
                    <b>Resend Free · Uso de Mailing</b>
                    {data.quota && <span>Hoy {fmt(data.quota.today)} / {fmt(data.quota.daily)} · Mes {fmt(data.quota.month)} / {fmt(data.quota.monthly)}</span>}
                  </div>
                  <p>El contador incluye pruebas y envíos en curso de este panel. El día se renueva a medianoche UTC.
                    Otros usos de la cuenta pueden reducir el cupo. <a href="https://resend.com/settings/usage" target="_blank" rel="noreferrer">Ver uso en Resend</a></p>
                  {data.mail.checkedAt && <p>Última prueba aceptada el {date(data.mail.checkedAt)} desde {data.mail.from}.</p>}
                  <ol>
                    <li>Abre <a href="https://resend.com/domains" target="_blank" rel="noreferrer">Dominios de Resend</a>.
                      Busca <b>novedades.gimnasiodelcerebro.com</b> y comprueba que figure como <b>Verified</b>.
                      Si sigue pendiente, publica los registros de envío indicados en la zona DNS de DonWeb y solicita la verificación.</li>
                    <li>En <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer">API keys</a>, crea
                      una clave con permiso <b>Sending access</b> para ese subdominio. Completa el remitente y pega la clave en este formulario.</li>
                    <li>Pulsa <b>Guardar conexión</b> y luego <b>Probar conexión</b>. La prueba consume un correo del cupo y va al simulador oficial de Resend. Ningún contacto del CRM la recibe.</li>
                  </ol>
                  <label>
                    Remitente verificado
                    <input
                      type="email"
                      placeholder={defaultSender}
                      value={mail.from}
                      onChange={(e) => setMail({ ...mail, from: e.target.value })}
                    />
                  </label>
                  <label>
                    Recibir respuestas en (opcional)
                    <input
                      type="email"
                      value={mail.reply}
                      onChange={(e) => setMail({ ...mail, reply: e.target.value })}
                    />
                  </label>
                  <p>Para recibir respuestas, indica una casilla que ya uses. Verificar un subdominio de envío no crea un buzón.</p>
                  <label>
                    Clave de Resend
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder={data.mail.configured ? "Dejar vacío para conservar la clave" : "re_…"}
                      value={mail.token}
                      onChange={(e) => setMail({ ...mail, token: e.target.value })}
                    />
                  </label>
                  <div className={s.actions}>
                    <button
                      className={s.primary}
                      onClick={() =>
                        void perform(async () => {
                          const r = await post<{ message: string }>({ action: "mail", ...mail });
                          await load();
                          setNotice(r.message);
                          top.current?.scrollIntoView({ block: "start" });
                        })
                      }
                    >
                      <ShieldCheck />
                      Guardar conexión
                    </button>
                    <button
                      disabled={!saved || !data.mail.configured}
                      onClick={() => {
                        if (!window.confirm("¿Probar el remitente guardado con delivered@resend.dev? Se usará un correo de la cuota. La prueba no se envía a tus contactos.")) return;
                        void perform(async () => {
                          try {
                            const r = await post<{ message: string }>({ action: "verifyMail", confirm: true });
                            setNotice(r.message);
                          } finally {
                            await load();
                            top.current?.scrollIntoView({ block: "start" });
                          }
                        });
                      }}
                    >
                      <Send /> Probar conexión
                    </button>
                    {data.mail.source === "Panel" && (
                      <button
                        onClick={() =>
                          void perform(async () => {
                            if (window.confirm("¿Quitar la clave del panel y volver a los ajustes de Seenode?")) {
                              await post({ action: "clearMail", confirm: true });
                              await load();
                            }
                          })
                        }
                      >
                        Desconectar
                      </button>
                    )}
                  </div>
                  <details>
                    <summary>Configurar desde Seenode</summary>
                    <p>
                      En Gimnasio-del-Cerebro → Entornos, guarda MAILING_API_KEY como secreto y define MAILING_FROM
                      y, si hace falta, MAILING_REPLY_TO. Despliega de nuevo. La configuración guardada aquí tiene
                      prioridad y se cifra en el servidor.
                    </p>
                  </details>
                  <div className={c.sample}>
                    <h3>Marketing · Campañas masivas</h3>
                    <p>Esta conexión separada permite preparar un segmento de Resend con la selección del CRM. El plan gratuito admite 1.000 contactos en total. GDC no contrata ampliaciones ni elimina contactos para hacer espacio.</p>
                    {data.marketing?.ready ? <>
                      <strong>Marketing conectado</strong>
                      <div className={s.actions}>
                        <button onClick={()=>marketing("syncMarketing")}>Sincronizar bajas</button>
                        <button onClick={()=>marketing("unlinkMarketing")}>Desconectar Marketing</button>
                      </div>
                    </> : <>
                      <ol>
                        <li>Conecta y prueba primero el remitente individual.</li>
                        <li>Si administras la cuenta y autorizas este acceso, crea una clave separada en <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer">Resend</a> con permiso Full access. Este permiso da acceso a toda la cuenta, incluidos dominios, claves y contactos.</li>
                        <li>Guárdala aquí. Se cifra en el servidor. Revisa el público en «Diseño del correo» y elige la modalidad masiva. Solo se envía después de confirmar.</li>
                      </ol>
                      <label>Clave para Resend Marketing
                        <input type="password" autoComplete="new-password" value={marketingKey} onChange={e=>setMarketingKey(e.target.value)} />
                      </label>
                      <button disabled={!connected || !marketingKey.trim()} onClick={()=>marketing("connectMarketing")}>Conectar Marketing</button>
                    </>}
                  </div>
                </section>
              ) : (
                <section className={c.card}>
                  <div className={s.bar}>
                    <h2>
                      <MessageCircle /> WhatsApp Business
                    </h2>
                    <span className={c.badge} data-ok={data.whatsapp}>
                      {data.whatsapp ? "Vinculado" : "Pendiente"}
                    </span>
                  </div>
                  <ol>
                    <li>
                      Abre <a href="/admin/meta">Conectar con Meta</a> y elige WhatsApp. Vincula la cuenta de
                      empresa, el número y la aplicación con los permisos de mensajería y administración de
                      WhatsApp.
                    </li>
                    <li>
                      Verifica el webhook y activa la suscripción a mensajes. El chat por QR sirve para
                      conversaciones individuales. Las campañas usan la API de Meta.
                    </li>
                    <li>
                      Crea en{" "}
                      <a
                        href="https://business.facebook.com/wa/manage/message-templates/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp Manager
                      </a>{" "}
                      una plantilla de marketing de texto, sin archivos ni enlaces dinámicos. Puedes usar una vez{" "}
                      <code>{"{{1}}"}</code> para el nombre. Incluye «Responde BAJA para salir» en el cuerpo.
                    </li>
                    <li>
                      Cuando esté aprobada, vuelve a Crear campaña y pulsa «Cargar plantillas de Meta». Revisa el
                      idioma y los destinatarios antes de confirmar.
                    </li>
                  </ol>
                  <a className={s.primary} href="/admin/meta">
                    Conectar con Meta <ArrowUpRight />
                  </a>
                  <div className={c.receipt}>
                    <h3>
                      <CheckCircle2 /> Gestión de bajas
                    </h3>
                    <p>
                      Una respuesta BAJA o STOP al número conectado bloquea ese número para campañas futuras.
                      También puedes registrar una baja desde Destinatarios.
                    </p>
                  </div>
                </section>
              )}
            </div>
          )}
        </fieldset>
      )}
      {busy && (
        <p role="status" className={c.working}>
          Procesando…
        </p>
      )}
    </div>
  );
}
