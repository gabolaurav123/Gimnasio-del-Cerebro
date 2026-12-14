import { requireAdminRole } from "../../../lib/admin-access";
import { getInventory } from "../../../db/inventory";
import { InventoryManager } from "../../components/InventoryManager";

export default async function InventoryPage() {
  const user = await requireAdminRole(["SUPERADMIN", "COMERCIAL"]);
  return <>
    <div className="admin-page-heading"><div><span>Catálogo y ventas</span><h1>Inventario</h1>
      <p>Cada pago verificado descuenta una unidad. Los reembolsos la devuelven al inventario.</p></div>
      <a className="button button--primary" href="/admin/pagos">Ver ventas</a></div>
    <section className="admin-card"><InventoryManager rows={await getInventory()} canEdit={user.role === "SUPERADMIN"}/></section>
  </>;
}
