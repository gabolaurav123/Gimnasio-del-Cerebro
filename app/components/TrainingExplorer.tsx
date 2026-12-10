"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import type { Training } from "../../db/repository";
import { trainingBelongsTo, trainingCategories, type TrainingCategoryKey } from "../../lib/training-categories";
import { TrainingCard } from "./PublicUI";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function TrainingExplorer({ trainings }: { trainings: Training[] }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState<TrainingCategoryKey | "todos">("todos");
  const filtered = useMemo(() => trainings.filter((training) =>
    (category === "todos" || trainingBelongsTo(training, category)) &&
    normalize(`${training.name} ${training.acronym} ${training.shortDescription}`).includes(normalize(deferredQuery))
  ), [trainings, category, deferredQuery]);
  const hasFilters = Boolean(query) || category !== "todos";

  return <section className="training-explorer" id="catalogo" aria-labelledby="catalog-title">
    <div className="shell">
      <div className="training-explorer__heading"><div><span className="eyebrow">Encuentra tu recorrido</span><h2 id="catalog-title">Todos los entrenamientos,<br /><em>en un solo lugar.</em></h2></div><p>Busca por nombre o tema. Consulta el contenido de cada propuesta y elige con información clara.</p></div>
      <div className="training-explorer__tools">
        <label className="training-search"><Search size={19} aria-hidden="true" /><span className="sr-only">Buscar entrenamientos por nombre o tema</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre, tema o entrenamiento" autoComplete="off" /></label>
        <div className="training-filters" role="group" aria-label="Filtrar por formato"><button type="button" aria-pressed={category === "todos"} onClick={() => setCategory("todos")}>Todos <span>{trainings.length}</span></button>{trainingCategories.map((item) => <button type="button" aria-pressed={category === item.key} onClick={() => setCategory(item.key)} key={item.key}>{item.label}<span>{trainings.filter((training) => trainingBelongsTo(training, item.key)).length}</span></button>)}</div>
      </div>
      <div className="training-explorer__results"><p role="status" aria-live="polite">{filtered.length} {filtered.length === 1 ? "entrenamiento disponible" : "entrenamientos disponibles"}</p>{hasFilters && <button type="button" onClick={() => { setQuery(""); setCategory("todos"); }}><X size={15} />Limpiar filtros</button>}</div>
      {filtered.length ? <div className="training-grid">{filtered.map((training, index) => <TrainingCard training={training} index={index} key={training.id} />)}</div> : <div className="empty-state"><Search aria-hidden="true" /><h3>{hasFilters ? "Probemos con otro recorrido" : "Estamos preparando nuevas propuestas"}</h3><p>{hasFilters ? "No hay entrenamientos que coincidan con esta búsqueda. Puedes cambiar el tema o explorar todos los formatos." : "Puedes consultar al equipo para conocer las próximas opciones."}</p>{hasFilters && <button className="button button--primary" type="button" onClick={() => { setQuery(""); setCategory("todos"); }}>Ver todos los entrenamientos</button>}</div>}
      <div className="catalog-guidance"><div><strong>¿No sabes por dónde empezar?</strong><p>Cuéntanos qué te interesa y te orientamos entre las propuestas disponibles.</p></div><a className="button button--outline" href="/contacto">Pedir orientación <ArrowRight size={17} /></a></div>
    </div>
  </section>;
}
