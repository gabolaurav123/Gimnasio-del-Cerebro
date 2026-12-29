"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  UsersRound,
} from "lucide-react";
import { request, errorMessage, date } from "./request";
import s from "./Tools.module.css";
import crm from "../crm/crm.module.css";

const columns = {
  name: "Nombre",
  email: "Correo",
  phone: "Teléfono",
  country: "País",
  notes: "Otros datos",
  stage: "Estado",
  channels: "Origen",
  celebration: "GDC Celebration",
  updated: "Actualizado",
};
const fields = ["name", "email", "phone", "country", "notes"] as const;
const limits = { name: 140, email: 254, phone: 30, country: 70, notes: 1500 };
const stages = ["Nuevo", "En seguimiento", "Cliente", "Cerrado"];
type Column = keyof typeof columns;
type Row = Record<Column, string> & { id: string; revision: number };
type Page = { rows: Row[]; admin: boolean; next: boolean; more: boolean };
const empty: Row = {
  id: "",
  revision: 0,
  name: "",
  email: "",
  phone: "",
  country: "",
  notes: "",
  stage: "Nuevo",
  channels: "Manual",
  celebration: "",
  updated: "",
};
const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const size = 25;

function excel(rows: Row[]) {
  const quote = (text: string) =>
    '"' + (/^[\s]*[=+\-@\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
  const content = [
    Object.values(columns),
    ...rows.map((r) => (Object.keys(columns) as Column[]).map((k) => (k === "updated" ? date(r[k]) : r[k]))),
  ];
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + content.map((line) => line.map(quote).join(";")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "contactos-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function Contacts({
  gym = false,
  follow = true,
  target = "",
  fresh = false,
}: {
  gym?: boolean;
  follow?: boolean;
  target?: string;
  fresh?: boolean;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [admin, setAdmin] = useState(false);
  const [sort, setSort] = useState<Column>("updated");
  const [desc, setDesc] = useState(true);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState(fresh ? "Nuevo" : "");
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Cargando contactos…");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        let result = await request<Page>(target ? "directory?id=" + encodeURIComponent(target) : "directory");
        for (let round = 0; result.more && !signal?.aborted && round < 50; round++)
          result = await request<Page>("directory");
        let list = result.rows;
        for (let n = 1; result.next && !signal?.aborted; n++) {
          result = await request<Page>("directory?page=" + n);
          list = list.concat(result.rows);
        }
        if (signal?.aborted) return;
        setLoaded(true);
        setAdmin(result.admin);
        setRows([...new Map(list.map((r) => [r.id, r])).values()]);
        setError("");
        setStatus(
          result.more
            ? "Hay más consultas para sincronizar. Pulsa Actualizar."
            : "Actualizado a las " +
                new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
        );
      } catch (e) {
        if (!signal?.aborted) {
          setError(errorMessage(e));
          setStatus("");
        }
      }
    },
    [target],
  );
  useEffect(() => {
    const controller = new AbortController();
    const start = setTimeout(() => void load(controller.signal), 0);
    return () => {
      controller.abort();
      clearTimeout(start);
    };
  }, [load]);
  useEffect(() => {
    if (draft || busy) return;
    const controller = new AbortController();
    const timer = setInterval(
      () => {
        if (!document.hidden) void load(controller.signal);
      },
      target ? 60000 : 300000,
    );
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [load, draft, busy, target]);
  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  const sources = useMemo(() => [...new Set(rows.flatMap((row) => row.channels.split(", ")))].sort(), [rows]);
  const filtered = useMemo(() => {
    const collation = new Intl.Collator("es", { numeric: true });
    const term = fold(q);
    const digits = /^[+()\d.\s-]+$/.test(q) ? q.replace(/\D/g, "") : "";
    return rows
      .filter(
        (r) =>
          (!stage || stage === r.stage) &&
          (!source || r.channels.split(", ").includes(source)) &&
          (!term ||
            (digits && r.phone.replace(/\D/g, "").includes(digits)) ||
            fold(
              [
                r.name,
                r.email,
                r.country,
                r.notes,
                r.phone,
                r.phone.replace(/\D/g, ""),
                r.channels,
                r.celebration,
              ].join(" "),
            ).includes(term)),
      )
      .sort((a, b) => (desc ? -1 : 1) * collation.compare(a[sort], b[sort]));
  }, [rows, stage, source, q, sort, desc]);
  const last = Math.max(0, Math.ceil(filtered.length / size) - 1);
  const pos = Math.min(page, last);
  const list = filtered.slice(pos * size, (pos + 1) * size);
  if (draft && !draft.id) list.unshift(empty);
  function edit(row: Row, field?: string) {
    if (draft || busy) return;
    setDraft({ ...row });
    setError("");
    requestAnimationFrame(() => {
      document.getElementById("crm-" + (field || "name"))?.focus();
    });
  }
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    setError("");
    try {
      if (draft.id) {
        const result = await request<{ row: Row }>("directory", "PATCH", draft);
        setRows((prev) => prev.map((r) => (r.id === draft.id ? { ...r, ...result.row } : r)));
      } else {
        await request("directory", "POST", draft);
        setPage(0);
        setQ("");
        setStage("");
        setSource("");
        setSort("updated");
        setDesc(true);
        await load();
      }
      setDraft(null);
      setStatus("Contacto guardado");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(r: Row) {
    if (
      !window.confirm(
        "¿Eliminar la ficha de " +
          (r.name || r.email || r.phone) +
          "? " +
          (r.celebration ? "También se eliminarán su inscripción en GDC Celebration y sus avisos. " : "") +
          "Se conservan las consultas, citas y conversaciones originales. No se puede deshacer.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await request("directory", "DELETE", { id: r.id, revision: r.revision });
      setRows((prev) => prev.filter((x) => x.id !== r.id));
      setStatus("Ficha eliminada");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const locked = Boolean(draft || busy || !loaded);
  return (
    <div className={s.tools} data-site={gym ? "gym" : "kiryus"}>
      <div className={s.heading}>
        <div>
          <small>CRM · Directorio</small>
          <h1>{target ? "Ficha del contacto" : "Contactos"}</h1>
          <p>
            {target
              ? "Los cambios se guardan en el CRM. La inscripción conserva las respuestas originales."
              : "Elegí una celda para editar. Usá Tab para avanzar y Enter para guardar."}
          </p>
        </div>
        <div className={s.actions}>
          {target ? (
            <a className={s.primary} href="/admin/crm/inscritos">
              Volver a inscritos
            </a>
          ) : (
            <>
              <button disabled={locked} className={s.primary} onClick={() => edit(empty)}>
                <Plus />
                Nuevo contacto
              </button>
              <button disabled={locked || !filtered.length} onClick={() => excel(filtered)}>
                <Download />
                Exportar CSV
              </button>
            </>
          )}
        </div>
      </div>
      {!target && (
        <>
          <div className={s.stats + " " + crm.stages}>
            {[
              ["Todos", rows.length],
              ...stages.map((name) => [name, rows.filter((r) => r.stage === name).length]),
            ].map(([name, count], i) => (
              <button
                type="button"
                disabled={locked}
                key={name}
                aria-pressed={(stage || "Todos") === name}
                onClick={() => {
                  setStage(i ? String(name) : "");
                  setPage(0);
                }}
              >
                <span>{name}</span>
                <strong>{loaded ? count : "—"}</strong>
              </button>
            ))}
          </div>
        </>
      )}
      <section className={s.box}>
        {!target && (
          <div className={s.bar + " " + crm.searchbar}>
            <label className={s.search}>
              <Search />
              <input
                disabled={locked}
                type="search"
                aria-label="Buscar contactos"
                placeholder="Nombre, correo, país o teléfono"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <select
              disabled={locked}
              aria-label="Filtrar por origen"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Todos los orígenes</option>
              {sources.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button
              disabled={!!draft || busy || (!loaded && !error)}
              onClick={async () => {
                setBusy(true);
                await load();
                setBusy(false);
              }}
            >
              <RefreshCw />
              Actualizar
            </button>
            {(q || stage || source) && (
              <button
                disabled={locked}
                onClick={() => {
                  setQ("");
                  setSource("");
                  setStage("");
                  setPage(0);
                }}
              >
                <X />
                Limpiar filtros
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        {draft && (
          <div className={s.editbar}>
            <strong>{draft.id ? "Editando ficha" : "Nuevo contacto"}</strong>
            <button onClick={() => void save()} className={s.primary} disabled={busy}>
              <Check />
              Guardar
            </button>
            <button
              onClick={() => {
                setDraft(null);
                setError("");
              }}
              disabled={busy}
            >
              <X />
              Cancelar
            </button>
          </div>
        )}
        <div
          className={target ? crm.single : s.scroller + " " + crm.directory}
          role="region"
          aria-label="Tabla de contactos. Desplázate para ver todas las columnas."
        >
          <table className={s.sheet}>
            <thead>
              <tr>
                <th scope="col">Acciones</th>
                {(Object.keys(columns) as Column[]).map((k) => (
                  <th key={k} scope="col" aria-sort={k === sort ? (desc ? "descending" : "ascending") : "none"}>
                    <button
                      disabled={locked}
                      onClick={() => {
                        setSort(k);
                        setDesc(sort === k ? !desc : false);
                        setPage(0);
                      }}
                    >
                      {columns[k]}
                      {k === sort && (desc ? <ArrowDown /> : <ArrowUp />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const editing = r.id === draft?.id;
                return (
                  <tr
                    key={r.id}
                    data-active={editing}
                    onKeyDown={(e) => {
                      if (editing && !busy) {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void save();
                        }
                        if (e.key === "Escape") {
                          setDraft(null);
                          setError("");
                        }
                      }
                    }}
                  >
                    <td data-label="Acciones">
                      <div className={s.icons}>
                        {editing ? (
                          <button
                            title="Guardar"
                            aria-label="Guardar fila"
                            disabled={busy}
                            onClick={() => void save()}
                          >
                            <Check />
                          </button>
                        ) : (
                          <>
                            <button
                              title="Editar"
                              aria-label="Editar ficha"
                              disabled={locked}
                              onClick={() => edit(r)}
                            >
                              <Pencil />
                            </button>
                            {r.phone && (
                              <a
                                title="Abrir WhatsApp"
                                aria-label="Abrir WhatsApp"
                                href={"https://wa.me/" + r.phone.replace(/\D/g, "")}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MessageCircle />
                              </a>
                            )}
                            {r.email && (
                              <a
                                title="Escribir correo"
                                aria-label="Escribir correo"
                                href={"mailto:" + encodeURIComponent(r.email)}
                              >
                                <Mail />
                              </a>
                            )}
                            {admin && (
                              <button
                                disabled={locked}
                                title="Eliminar"
                                aria-label="Eliminar ficha"
                                onClick={() => void remove(r)}
                              >
                                <Trash2 />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    {fields.map((k) => (
                      <td key={k} data-label={columns[k]}>
                        {editing ? (
                          <input
                            autoComplete="off"
                            id={"crm-" + k}
                            aria-label={columns[k]}
                            maxLength={limits[k]}
                            placeholder={k === "phone" ? "+54…" : columns[k]}
                            value={draft[k]}
                            disabled={busy}
                            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                          />
                        ) : (
                          <button
                            className={s.cell}
                            title={r[k] || "Editar " + columns[k]}
                            disabled={locked}
                            onClick={() => edit(r, k)}
                          >
                            {r[k] || "—"}
                          </button>
                        )}
                      </td>
                    ))}
                    <td data-label="Estado">
                      {editing ? (
                        <select
                          id="crm-stage"
                          aria-label="Estado del contacto"
                          value={draft.stage}
                          disabled={!draft.id || busy}
                          onChange={(e) => setDraft({ ...draft, stage: e.target.value })}
                        >
                          {stages.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      ) : (
                        <button
                          disabled={locked}
                          className={s.pill}
                          data-stage={r.stage}
                          onClick={() => edit(r, "stage")}
                        >
                          {r.stage}
                        </button>
                      )}
                    </td>
                    <td data-label="Origen">{r.channels}</td>
                    <td data-label="GDC Celebration">{r.celebration || "—"}</td>
                    <td data-label="Actualizado">{r.updated ? date(r.updated) : "Ahora"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loaded && !error && (
          <p className={s.bar} role="status">
            Cargando contactos…
          </p>
        )}
        {!list.length && !error && loaded && (
          <div className={s.empty}>
            <UsersRound />
            <strong>
              {target
                ? "No se encontró esta ficha"
                : rows.length
                  ? "Sin coincidencias"
                  : "Todavía no hay contactos"}
            </strong>
            <p>
              {target
                ? "Volvé al listado y actualizalo."
                : rows.length
                  ? "Probá otro filtro."
                  : "Agrega una ficha o espera una consulta de los canales vinculados."}
            </p>
          </div>
        )}
        <div className={s.bar}>
          <span>
            {target
              ? "Ficha del CRM"
              : filtered.length +
                " de " +
                rows.length +
                " contactos · Página " +
                (pos + 1) +
                " de " +
                (last + 1)}
          </span>
          <span role="status">{status}</span>
          {!target && (
            <div className={s.actions}>
              <button aria-label="Anterior" disabled={locked || !pos} onClick={() => setPage(pos - 1)}>
                <ChevronLeft />
              </button>
              <button aria-label="Siguiente" disabled={locked || pos === last} onClick={() => setPage(pos + 1)}>
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
      </section>
      {!target && (
        <>
          <p className={s.help}>
            El estado del contacto es independiente del seguimiento de sus consultas. Para ver las respuestas
            originales de GDC Celebration, abrí Inscritos al formulario.
          </p>
          <div className={s.links}>
            {follow && (
              <a href={gym ? "/admin/crm?vista=consultas" : "/admin/consultas"}>Seguimiento de consultas</a>
            )}
            {admin && (
              <>
                <a href="/admin/whatsapp">Chat de WhatsApp</a>
                <a href="/admin/meta">Vincular Meta</a>
                <a href="/admin/mailing">Mailing</a>
                <a href="/admin/campanas">Campañas de WhatsApp</a>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
