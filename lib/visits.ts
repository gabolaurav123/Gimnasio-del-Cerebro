import { queryVisits } from "./visitor-db";
import { approximateLocation } from "./visitor-geo";
import { isPublicPath, visitorKey } from "./visitor-privacy";
import type { Journey, VisitGroup, VisitReport, Visitor } from "./visitor-types";

const retention = 90;
const pageSize = 20;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const timeZone = "America/Argentina/Buenos_Aires";
let initialized: Promise<void> | undefined;
let nextCleanup = 0;

async function prepare() {
  await queryVisits(`CREATE TABLE IF NOT EXISTS gdc_visits (
    event_id uuid PRIMARY KEY, visitor text NOT NULL, session_id uuid NOT NULL,
    viewed_at timestamptz NOT NULL DEFAULT now(), path text NOT NULL, referrer text NOT NULL,
    country text NOT NULL, region text NOT NULL, city text NOT NULL, device text NOT NULL,
    identified boolean NOT NULL
  )`);
  await queryVisits("CREATE INDEX IF NOT EXISTS gdc_visits_time ON gdc_visits(viewed_at DESC)");
  await queryVisits("CREATE INDEX IF NOT EXISTS gdc_visits_person ON gdc_visits(visitor, viewed_at DESC)");
}

async function ready() {
  initialized ??= prepare().catch(error => { initialized = undefined; throw error; });
  await initialized;
  if (nextCleanup <= Date.now()) {
    nextCleanup = Date.now() + 3_600_000;
    try { await queryVisits("DELETE FROM gdc_visits WHERE viewed_at < now() - interval '90 days'"); }
    catch (error) { nextCleanup = 0; throw error; }
  }
}

export function isAutomated(request: Request) {
  const agent = request.headers.get("user-agent");
  return !agent || /bot|spider|crawler|headless|lighthouse|preview|whatsapp|facebookexternalhit|slurp|monitor|puppeteer/i.test(agent)
    || request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1";
}

function agentLabel(ua: string) {
  const device = /ipad|tablet/i.test(ua) ? "Tablet" : /mobile|iphone|android/i.test(ua) ? "Móvil" : "Computadora";
  const browser = /edg\//i.test(ua) ? "Edge" : /firefox|fxios/i.test(ua) ? "Firefox" : /chrome|crios/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "Otro";
  const os = /iphone|ipad/i.test(ua) ? "iOS" : /android/i.test(ua) ? "Android" : /windows/i.test(ua) ? "Windows" : /mac os/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "";
  return [device, browser, os].filter(Boolean).join(" · ");
}

export async function visitorHash(request: Request) {
  const prefix = visitorKey + "=";
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(prefix))?.slice(prefix.length);
  if (!token || !uuid.test(token)) return null;
  const bytes = new TextEncoder().encode(visitorKey + ":" + token);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
}

// Minute buckets have a global cap so forged IDs cannot grow the map without bound.
let minute = 0;
let accepted = 0;
const buckets = new Map<string, number>();
function withinLimit(visitor: string) {
  const current = Math.floor(Date.now() / 60_000);
  if (current !== minute) {
    minute = current;
    buckets.clear();
    accepted = 0;
  }
  const seen = buckets.get(visitor) ?? 0;
  if (seen >= 60 || accepted >= 1500) return false;
  buckets.set(visitor, seen + 1);
  accepted++;
  return true;
}

export async function recordVisit(request: Request, identify: () => Promise<boolean>) {
  if (isAutomated(request) || /(?:^|;\s*)gdc_admin_session=/.test(request.headers.get("cookie") || "")) return 204;
  const visitor = await visitorHash(request);
  if (!visitor || !request.headers.get("content-type")?.startsWith("application/json")) return 400;
  if (!withinLimit(visitor)) return 429;
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 1500) return 413;
  const input = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!input || typeof input.path !== "string" || !isPublicPath(input.path)
    || typeof input.event !== "string" || typeof input.session !== "string"
    || !uuid.test(input.event) || !uuid.test(input.session) || input.consent !== true) return 400;
  const referrer = typeof input.source === "string" && /^[a-z0-9.-]{1,190}$/i.test(input.source)
    ? input.source.toLowerCase() : "";
  const device = agentLabel(request.headers.get("user-agent") || "");
  const location = await approximateLocation(request.headers);
  const identified = await identify();
  await ready();
  await queryVisits(`INSERT INTO gdc_visits
    (event_id, visitor, session_id, path, referrer, country, region, city, device, identified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::text::boolean) ON CONFLICT (event_id) DO NOTHING`,
    [input.event, visitor, input.session, input.path, referrer, location.country, location.region, location.city, device, String(identified)]);
  return 204;
}

export async function forgetVisitor(request: Request) {
  const visitor = await visitorHash(request);
  if (!visitor) return;
  await ready();
  await queryVisits("DELETE FROM gdc_visits WHERE visitor = ?", [visitor]);
}

export function reportParams(url: string) {
  const params = new URL(url).searchParams;
  const requested = Number(params.get("days"));
  const page = Number(params.get("page"));
  return {
    days: [7, 14, 30, retention].includes(requested) ? requested : 14,
    page: Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1,
    id: params.get("visitor") || "",
  };
}

export async function getVisitReport(url: string): Promise<VisitReport | { journey: Journey[] }> {
  const { days, page, id } = reportParams(url);
  await ready();
  const start = "((now() AT TIME ZONE '" + timeZone + "')::date - (?::int - 1)) AT TIME ZONE '" + timeZone + "'";
  const date = "viewed_at >= " + start;
  const range = [String(days)];
  if (id) {
    if (!/^[0-9a-f]{64}$/.test(id)) return { journey: [] };
    const journey = await queryVisits<Journey>(`SELECT path, viewed_at AS at, referrer, device FROM gdc_visits
      WHERE ${date} AND visitor = ? ORDER BY viewed_at DESC LIMIT 100`, [...range, id]);
    return { journey };
  }
  const group = `SELECT visitor, count(*)::int AS views, count(DISTINCT session_id)::int AS sessions,
      min(viewed_at) AS first, max(viewed_at) AS last, bool_or(identified) AS identified
    FROM gdc_visits WHERE ${date} GROUP BY visitor`;
  const [summary, activity, locations, pages, sources, directory] = await Promise.all([
    queryVisits<Pick<VisitReport, "visitors" | "sessions" | "views" | "returning" | "identified" | "countries">>(`
      SELECT count(*)::int AS visitors, coalesce(sum(sessions),0)::int AS sessions,
      coalesce(sum(views),0)::int AS views, count(*) FILTER (WHERE sessions > 1)::int AS returning,
      count(*) FILTER (WHERE identified)::int AS identified,
      (SELECT count(DISTINCT country)::int FROM gdc_visits WHERE ${date} AND country <> '') AS countries
      FROM (${group}) AS people`, [...range, ...range]),
    queryVisits<VisitGroup>(`
      WITH days AS (SELECT (now() AT TIME ZONE '${timeZone}')::date - generate_series(0, ?::int - 1) AS day),
      totals AS (SELECT (viewed_at AT TIME ZONE '${timeZone}')::date AS day, count(*)::int AS views
        FROM gdc_visits WHERE ${date} GROUP BY 1)
      SELECT day::text AS label, coalesce(views, 0) AS count FROM days LEFT JOIN totals USING (day) ORDER BY day`, [...range, ...range]),
    queryVisits<VisitGroup>(`SELECT country AS label, count(DISTINCT visitor)::int AS count FROM gdc_visits
      WHERE ${date} AND country <> '' GROUP BY country ORDER BY count DESC, label LIMIT 7`, range),
    queryVisits<VisitGroup>(`SELECT path AS label, count(*)::int AS count FROM gdc_visits
      WHERE ${date} GROUP BY path ORDER BY count DESC, label LIMIT 7`, range),
    queryVisits<VisitGroup>(`SELECT referrer AS label, count(DISTINCT (visitor, session_id))::int AS count FROM gdc_visits
      WHERE ${date} GROUP BY referrer ORDER BY count DESC, label LIMIT 7`, range),
    queryVisits<Visitor>(`WITH people AS (${group} ORDER BY last DESC, visitor LIMIT ${pageSize} OFFSET ?::int)
      SELECT people.visitor AS id, people.identified, people.views, people.sessions, people.first, people.last,
        recent.path, recent.referrer, recent.device, recent.country, recent.region, recent.city
      FROM people CROSS JOIN LATERAL (
        SELECT * FROM gdc_visits WHERE visitor=people.visitor ORDER BY viewed_at DESC LIMIT 1
      ) AS recent ORDER BY people.last DESC, people.visitor`, [...range, String((page - 1) * pageSize)]),
  ]);
  return { ...summary[0], activity, locations, pages, sources, directory, pageSize };
}
