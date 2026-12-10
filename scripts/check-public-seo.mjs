import assert from "node:assert/strict";

// Read-only integration check: validates emitted HTML, not source-code patterns.
// node scripts/check-public-seo.mjs http://localhost:3000 https://public-origin.example
const base = new URL(process.argv[2] || "http://localhost:3000").origin;
const origin = new URL(process.argv[3] || base).origin;
const decode = (value) => value.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((match) => [match[1], decode(match[2])]));
}
async function read(path) {
  const response = await fetch(base + path, { signal: AbortSignal.timeout(20_000), redirect: "manual" });
  assert.equal(response.status, 200, `${path}: HTTP 200`);
  return response.text();
}
const cases = [
  ["/entrenamientos/neurofitness-active", "Neurofitness Active", "website"],
  ["/blog/autodescubrirnos-para-reconocer-quienes-somos", "Autodescubrirnos para reconocer quiénes somos", "article"],
  ["/productos/gorro-gimnasio-del-cerebro", "BioShield by KIRYUS™", "website"],
];
for (const [path, title, type] of cases) {
  const html = await read(path);
  const meta = [...html.matchAll(/<meta\b[^>]*>/g)].map((match) => attributes(match[0]));
  const links = [...html.matchAll(/<link\b[^>]*>/g)].map((match) => attributes(match[0]));
  assert.equal(decode(html.match(/<title>(.*?)<\/title>/s)?.[1] || ""), `${title} · Gimnasio del Cerebro`, `${path}: título específico`);
  assert.equal(links.find((item) => item.rel === "canonical")?.href, origin + path, `${path}: canonical absoluto`);
  assert.equal(meta.find((item) => item.property === "og:url")?.content, origin + path, `${path}: URL al compartir`);
  assert.equal(meta.find((item) => item.property === "og:type")?.content, type, `${path}: tipo de contenido`);
  assert.ok(meta.find((item) => item.name === "description")?.content?.length > 20, `${path}: descripción disponible`);
  assert.ok(meta.find((item) => item.property === "og:image")?.content?.startsWith("http"), `${path}: imagen de compartir absoluta`);
}
for (const [path, title] of [
  ["/agenda", "Agenda tu cita"], ["/asociados", "Asociados"], ["/blog", "Blog"],
  ["/contacto", "Contacto"], ["/eventos", "Eventos"], ["/productos", "Productos"],
  ["/nosotros", "Nosotros"], ["/entrenamientos/cursos", "Cursos"],
  ["/entrenamientos/neuroretos", "Neuroretos"], ["/entrenamientos/programas", "Programas"],
  ["/entrenamientos/talleres", "Talleres"],
]) {
  const html = await read(path);
  assert.equal(decode(html.match(/<title>(.*?)<\/title>/s)?.[1] || ""), `${title} · Gimnasio del Cerebro`, `${path}: marca una sola vez en el título`);
}
const login = await read("/login");
const loginMeta = [...login.matchAll(/<meta\b[^>]*>/g)].map((match) => attributes(match[0]));
assert.match(loginMeta.find((item) => item.name === "robots")?.content || "", /noindex/, "Acceso privado excluido del índice");
assert.ok((await read("/robots.txt")).includes(`Sitemap: ${origin}/sitemap.xml`), "Sitemap absoluto en robots");
for (const path of ["/entrenamientos/recurso-qa-inexistente", "/blog/recurso-qa-inexistente", "/productos/recurso-qa-inexistente"]) {
  assert.equal((await fetch(base + path, { signal: AbortSignal.timeout(20_000), redirect: "manual" })).status, 404, `${path}: no publica contenido inexistente`);
}
console.log("SEO público: títulos, canonical, Open Graph, descripciones, imágenes, acceso noindex, robots y 404 verificados por HTTP.");
