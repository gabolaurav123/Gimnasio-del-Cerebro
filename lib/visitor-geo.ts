import { readFile } from "node:fs/promises";
import { isIP } from "node:net";
import { join } from "node:path";
import { Reader, type CountryResponse } from "mmdb-lib";

let map: Promise<Reader<CountryResponse> | null> | undefined;

function localMap() {
  map ??= readFile(join(process.cwd(), "node_modules", ".cache", "visitor-country", "country.mmdb"))
    .then(bytes => new Reader<CountryResponse>(bytes))
    .catch(() => null);
  return map;
}

function fromHeader(headers: Headers, keys: string[]) {
  for (const key of keys) {
    const value = headers.get(key);
    if (!value || value.length > 180) continue;
    try {
      const text = decodeURIComponent(value).trim();
      if (/^[\p{L}\p{M}\d .'’-]{1,80}$/u.test(text)) return text;
    } catch { continue; }
  }
  return "";
}

export async function approximateLocation(headers: Headers) {
  let country = fromHeader(headers, ["cf-ipcountry", "x-vercel-ip-country", "x-country-code"]).toUpperCase();
  if (!/^[A-Z]{2}$/.test(country) || ["XX", "ZZ"].includes(country)) {
    country = "";
    const forwarded = (headers.get("x-forwarded-for") || "").split(",").slice(-8).reverse();
    const addresses = [headers.get("cf-connecting-ip"), headers.get("x-real-ip"), ...forwarded];
    for (const address of addresses) {
      const ip = address?.trim();
      if (!ip || !isIP(ip)) continue;
      const code = (await localMap())?.get(ip)?.country?.iso_code;
      if (code && /^[A-Z]{2}$/.test(code) && !["XX", "ZZ"].includes(code)) {
        country = code;
        break;
      }
    }
  }
  return {
    country,
    region: fromHeader(headers, ["cf-region", "x-vercel-ip-country-region", "x-geo-region"]),
    city: fromHeader(headers, ["cf-ipcity", "x-vercel-ip-city", "x-geo-city"]),
  };
}
