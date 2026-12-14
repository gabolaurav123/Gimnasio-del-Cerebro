"use client";

import { useState, type FormEvent } from "react";
import type { StockRow } from "../../db/inventory";
import { StatusBadge } from "./AdminUI";

function Item({row, canEdit, onSave}:{row:StockRow;canEdit:boolean; onSave:(next:number|null)=>void}) {
  const total = row.total;
  const [notice,setNotice] = useState("");
  const [pending,setPending] = useState(false);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = new FormData(event.currentTarget).get("quantity");
    const next = quantity === "" ? null : Number(quantity);
    setPending(true);
    try {
      const response = await fetch("/api/admin/inventario/" + row.id, {method:"PATCH", headers:{"content-type":"application/json"}, body:JSON.stringify({total:next, previous:total})});
      if (!response.ok) {setNotice((await response.json() as {error:string}).error);return;}
      onSave(next);
      setNotice("Guardado");
    } catch { setNotice("No fue posible guardar el cambio."); }
    finally { setPending(false); }
  }
  const remaining = total === null ? "Sin límite" : total > row.sold ? total - row.sold : "Agotado";
  return <tr>
    <td><strong>{row.name}</strong><StatusBadge status={row.status}/></td>
    <td>{row.sold}</td><td><strong>{remaining}</strong></td>
    <td>{canEdit ? <form className="stock-control" onSubmit={save}>
      <input type="number" step="1" min={row.sold} max={100000000} defaultValue={total ?? ""} placeholder="Sin límite" aria-label={"Total de " + row.name} name="quantity" onChange={()=>setNotice("")} disabled={pending}/>
      <button className="button button--small button--primary" disabled={pending}>Guardar</button>
      {notice && <span role="status">{notice}</span>}
    </form> : total ?? "Sin límite"}</td>
  </tr>;
}

export function InventoryManager({rows,canEdit}:{rows:StockRow[];canEdit:boolean}) {
  const [query,setQuery] = useState("");
  const [stock,setStock] = useState(rows);
  const visible = stock.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="admin-card__heading"><div><h2>Existencias de productos</h2>
      <p>{canEdit ? "El total incluye las unidades ya vendidas. Para productos sin límite, deja la cantidad vacía." : "Solo administración puede modificar las cantidades."}</p></div></div>
    <div className="workspace-controls"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar un producto" aria-label="Buscar un producto"/></div>
    {visible.length ? <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Producto</th><th>Vendido</th><th>Disponible</th><th>Total acumulado</th></tr></thead>
      <tbody>{visible.map(row=><Item key={row.id} row={row} canEdit={canEdit} onSave={total=>setStock(items=>items.map(entry=>entry.id === row.id ? {...entry,total} : entry))}/>)}</tbody>
    </table></div> : <p>No hay productos para mostrar.</p>}
  </>;
}
