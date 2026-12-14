import { getProducts } from "../../../db/repository";
import { requireAdminRole } from "../../../lib/admin-access";
import { BusinessManager } from "../../components/BusinessManager";
export default async function ProductsAdminPage() { const session = await requireAdminRole(["SUPERADMIN", "EDITOR"]); const items = await getProducts(true); return <><div className="admin-page-heading"><div><span>Catálogo comercial</span><h1>Productos</h1><p>Crea, edita y publica productos. Los descuentos se muestran en las notificaciones del sitio.</p></div>{session.role === "SUPERADMIN" && <a className="button button--outline" href="/admin/inventario">Ver inventario</a>}</div><section className="admin-card admin-card--flush"><BusinessManager kind="products" items={items} /></section></>; }
