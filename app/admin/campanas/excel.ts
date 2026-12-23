import { strFromU8, unzipSync } from "fflate";

export async function readZoho(file: File) {
  if (!/\.xlsx$/i.test(file.name) || file.size > 8_000_000)
    throw new Error("Elige un Excel .xlsx de Zoho de hasta 8 MB.");
  const wanted = ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"];
  let size = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (!wanted.includes(f.name)) return false;
      size += f.originalSize;
      if (!f.originalSize || size > 20_000_000) throw new Error("La hoja es demasiado grande.");
      return true;
    },
  });
  function xml(name: string) {
    if (!files[name]) throw new Error("No se encontró la primera hoja del Excel.");
    const raw = strFromU8(files[name]);
    if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw new Error("XML no admitido.");
    const d = new DOMParser().parseFromString(raw, "application/xml");
    if (d.querySelector("parsererror")) throw new Error("El archivo está dañado.");
    return d;
  }
  const strings = files[wanted[0]]
    ? Array.from(xml(wanted[0]).querySelectorAll("si"), (n) => n.textContent || "")
    : [];
  const allowed = new Set("A D E F G H I M O R S U Z AA AB AC AD AE AF AG AH AI AJ AK AL AO AP AQ".split(" "));
  const rows = Array.from(xml(wanted[1]).querySelectorAll("sheetData row"), (row) => {
    const result: Record<string, string> = {};
    for (const cell of row.querySelectorAll("c")) {
      const col = (cell.getAttribute("r") || "").replace(/\d/g, "");
      if (!allowed.has(col)) continue;
      if (cell.querySelector("f")) throw new Error("Exporta una hoja sin fórmulas desde Zoho.");
      const val = cell.querySelector("v")?.textContent || "",
        t = cell.getAttribute("t");
      const x = (
        t === "s"
          ? strings[Number(val)] || ""
          : t === "inlineStr"
            ? cell.querySelector("is")?.textContent || ""
            : val
      ).trim();
      if (x) result[col] = x;
    }
    return result;
  }).filter((r) => Object.keys(r).length);
  const header = rows.shift();
  if (
    !header ||
    header.A !== "ID de registro" ||
    header.G !== "Correo electrónico" ||
    header.H !== "Teléfono" ||
    header.O !== "No participación del correo electrónico" ||
    header.AQ !== "WhatsApp Opt Out" ||
    header.AA !== "País/región" ||
    header.M !== "Contact Name" ||
    header.I !== "Fecha de nacimiento" ||
    header.S !== "Hora de cancelación de suscripción"
  )
    throw new Error(
      "La primera hoja debe conservar las columnas de la exportación de Contactos de Zoho, incluidas las bajas.",
    );
  const cutoff = new Date();
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 18);
  for (const row of rows) {
    if (row.I && (!/^\d{4}-\d{2}-\d{2}$/.test(row.I) || row.I > cutoff.toISOString().slice(0, 10)))
      row.review = "true";
    delete row.I;
  }
  return rows;
}
