import { getDatabase } from "./repository";

export type StockRow = {id:string; name:string; status:string; total:number|null; sold:number};
type ItemType = "PRODUCT" | "TRAINING" | "EVENT" | "OTHER";

export async function getInventory() {
  const db = await getDatabase();
  const rows = await db.prepare(`SELECT p.id, p.name, p.status, p.stock_total AS total,
    COUNT(s.id) AS sold FROM products p LEFT JOIN payments s ON s.item_type = 'PRODUCT'
    AND s.item_id = p.id AND s.status = 'VERIFIED'
    WHERE p.deleted_at IS NULL GROUP BY p.id, p.name, p.status, p.stock_total ORDER BY p.name`
  ).all<StockRow>();
  return rows.results.map(row => ({ ...row, sold: Number(row.sold) }));
}

// Compare the previous total to avoid overwriting another administrator's adjustment.
export async function setStock(id:string, total:number|null, previous:number|null) {
  const db = await getDatabase();
  const row = await db.prepare(`UPDATE products SET stock_total = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND deleted_at IS NULL AND COALESCE(stock_total, -1) = ?
    AND (SELECT COUNT(*) FROM payments WHERE item_id = products.id AND item_type = 'PRODUCT' AND status = 'VERIFIED') <= ?
    RETURNING id`).bind(total, id, previous ?? -1, total ?? 2147483647).first();
  return Boolean(row);
}

export async function hasStock(id:string) {
  const db = await getDatabase();
  return Boolean(await db.prepare(`SELECT id FROM products WHERE id = ? AND deleted_at IS NULL AND
    (stock_total IS NULL OR stock_total > (SELECT COUNT(*) FROM payments WHERE item_id = products.id AND item_type = 'PRODUCT' AND status = 'VERIFIED'))`).bind(id).first());
}

export async function paymentCatalog() {
  const db = await getDatabase();
  const { results } = await db.prepare(`SELECT id, name, 'PRODUCT' AS type FROM products WHERE deleted_at IS NULL
    UNION ALL SELECT id, name, 'TRAINING' AS type FROM trainings WHERE deleted_at IS NULL
    UNION ALL SELECT id, title AS name, 'EVENT' AS type FROM events WHERE deleted_at IS NULL ORDER BY name`
  ).all<{id:string; name:string; type:ItemType}>();
  return results;
}
