import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Reader } from "mmdb-lib";

// Download the country map at build time. Visitor addresses stay on this server.
const directory = join(process.cwd(), "node_modules", ".cache", "visitor-country");
const destination = join(directory, "country.mmdb");
const month = new Date();
month.setUTCDate(1);
const previous = await stat(destination).catch(() => null);
if (previous?.mtime.toISOString().slice(0, 7) !== month.toISOString().slice(0, 7)) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const edition = month.toISOString().slice(0, 7);
    const pending = destination + "." + process.pid;
    try {
      const response = await fetch("https://download.db-ip.com/free/dbip-country-lite-" + edition + ".mmdb.gz", {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = gunzipSync(await response.arrayBuffer(), { maxOutputLength: 24 * 1024 * 1024 });
      if (!new Reader(data).get("8.8.8.8")?.country?.iso_code) throw new Error("Archivo sin países");
      await mkdir(directory, { recursive: true });
      await writeFile(pending, data);
      await rename(pending, destination);
      console.info("DB-IP Country Lite " + edition);
      break;
    } catch {
      await rm(pending, { force: true }).catch(() => undefined);
      console.warn("Mapa de países " + edition + " no disponible. Se usarán los datos de ubicación disponibles.");
      month.setUTCMonth(month.getUTCMonth() - 1);
    }
  }
}
