import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as letter from "../lib/campaigns/letter.ts";
import * as contacts from "../lib/campaigns/contacts.ts";
import * as quota from "../lib/campaigns/quota.ts";
import * as intake from "../lib/inbox/intake.mjs";

const sample = {
  A: "zcrm_10000001",
  M: "Ejemplo",
  H: "573001234567",
  AA: "COLOMBIA",
  O: "false",
  AQ: "false",
  G: "USER@Example.com",
  AG: "Completo",
  AF: "No realizado",
};
test("Zoho normaliza sin copiar identidad ni fecha de nacimiento", () => {
  const r = contacts.prepare({ ...sample, I: "1990-01-01", Y: "dato reservado" });
  assert.equal(r.phone, "+573001234567");
  assert.equal(r.email, "user@example.com");
  assert.equal(r.country, "Colombia");
  assert.equal(r.tags, "Neurofitness Active");
  assert.equal(r.mailOut || r.waOut || r.review, false);
  assert.doesNotMatch(JSON.stringify(r), /reservado|1990|zcrm_/);
});
test("Bajas y datos dudosos en Zoho se detectan incluso si cambia una columna", () => {
  assert.throws(() => contacts.prepare({ ...sample, O: "" }));
  assert.equal(contacts.prepare({ ...sample, O: "true" }).mailOut, true);
  assert.equal(contacts.prepare({ ...sample, S: "2026-03-20" }).mailOut, true);
  assert.equal(contacts.prepare({ ...sample, AQ: "true" }).waOut, true);
  assert.equal(contacts.prepare({ ...sample, review: "true" }).review, true);
  assert.equal(contacts.prepare({ ...sample, AL: "Revisar" }).review, true);
  assert.equal(contacts.phoneNumber("315", "Colombia"), "");
  assert.equal(contacts.phoneNumber("3001234567", ""), "");
  assert.equal(contacts.phoneNumber("3001234567", "Colombia"), "+573001234567");
  assert.equal(
    contacts.fingerprint("whatsapp", "+5491134567890"),
    contacts.fingerprint("whatsapp", "+541134567890"),
  );
  assert.equal(contacts.isStop("  BAJA! "), true);
  assert.equal(contacts.isStop("¿Cuándo baja el precio?"), false);
});
test("No transfiere autorización a otra dirección, ni envía a teléfonos compartidos", async () => {
  const entry = { ...contacts.prepare(sample), id: "1" };
  const second = { ...entry, id: "2", email: "other@example.org" };
  const grants = [
    { person: "1", channel: "email", target: contacts.fingerprint("email", entry.email) },
    { person: "1", channel: "whatsapp", target: contacts.fingerprint("whatsapp", entry.phone) },
  ];
  const blocks = [];
  const sql = async ([q]) =>
    q.includes("crm_consents") ? grants : q.includes("crm_suppressions") ? blocks : [entry, second];
  let [row] = await contacts.audience(sql);
  assert.equal(row.mailState, "Disponible");
  assert.equal(row.waState, "Compartido");
  blocks.push(grants[0]);
  [row] = await contacts.audience(sql);
  assert.equal(row.mailState, "Baja");
  entry.email = "changed@example.org";
  [row] = await contacts.audience(sql);
  assert.equal(row.mailState, "Sin permiso");
});
async function isolated(file, deps, scope = {}) {
  const source = await readFile(new URL("../lib/campaigns/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const target = {
    exports: {},
    require: (key) => {
      assert.ok(key in deps, key);
      return deps[key];
    },
    ...scope,
  };
  runInNewContext(outputText, target);
  return target.exports;
}
test("Resend envía un único destino con baja individual, HTML escapado e idempotencia simulada", async () => {
  const calls = [];
  const m = await isolated(
    "email",
    { "../inbox/intake.mjs": intake, "../inbox/meta": {}, "./contacts": contacts, "./letter": letter, "./quota": quota },
    {
      process: { env: { MAILING_FROM: "news@example.org", MAILING_API_KEY: "re_dummy_only_for_testing" } },
      AbortSignal,
      fetch: async (url, options) => {
        calls.push({ url, options });
        return Response.json({ id: "demo" });
      },
    },
  );
  const id = "f".repeat(64);
  await m.sendEmail(
    async ([query]) => query.includes("resend-check") ? [{ updated: "verified" }] : [],
    "one@example.org",
    "<Ana>",
    "Hola {{nombre}}",
    "Hola {{nombre}}\n<script>x</script>",
    id,
  );
  assert.equal(calls.length, 1);
  const body = JSON.parse(calls[0].options.body);
  assert.deepEqual(body.to, ["one@example.org"]);
  assert.match(body.html, /&lt;Ana&gt;/);
  assert.doesNotMatch(body.html, /<script>/);
  assert.ok(body.text.includes("https://gimnasiodelcerebro.com/api/campanas/baja?t=" + id));
  assert.ok(body.headers["List-Unsubscribe"].includes(id));
  assert.equal(body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(calls[0].options.headers["Idempotency-Key"]);
});
test("Una revisión fija mensaje, canal y destinatarios, y excluye bajas", async () => {
  const jobs = await isolated("jobs", {
    "../inbox/intake.mjs": intake,
    "../inbox/meta": {},
    "./contacts": contacts,
    "./email": {},
    "./quota": quota,
    "node:crypto": await import("node:crypto"),
    zod: await import("zod"),
  });
  const p = {
    id: "p1",
    revision: 1,
    country: "Argentina",
    channels: "Zoho",
    mailState: "Disponible",
    waState: "Sin permiso",
    email: "qa@example.com",
  };
  const spec = { source: "Zoho", channel: "email", country: "Argentina", content: "Hola" };
  const list = [p, { ...p, id: "p2", mailState: "Baja" }, { ...p, id: "p3", channels: "Web" }];
  const first = jobs.review(list, spec);
  assert.equal(first.count, 1);
  assert.notEqual(jobs.review(list, { ...spec, content: "Cambio" }).digest, first.digest);
  assert.equal(jobs.review(list, { ...spec, channel: "whatsapp" }).count, 0);
  p.revision++;
  assert.notEqual(jobs.review(list, spec).digest, first.digest);
});

test("El correo del reto conserva el diseño y solo activa la baja personal en el envío", () => {
  const spec = { ...letter.challenge };
  const draft = letter.renderLetter(spec, "Andrea");
  assert.match(letter.renderLetter(spec, " ").text, /Hola, mente curiosa\./);
  const live = letter.renderLetter(spec, "<Ana>", "https://gimnasiodelcerebro.com/api/campanas/baja?t=demo");
  for (const rendered of [draft, live]) {
    assert.match(rendered.html, /reto-memoria\.jpg/);
    assert.match(rendered.html, /https:\/\/gimnasiodelcerebro\.com\/entrenamientos/);
    assert.ok(rendered.html.includes(spec.preheader));
    assert.ok(rendered.text.includes(spec.challenge));
    assert.ok(rendered.text.includes(spec.hint));
    assert.ok(!rendered.html.includes("{{nombre}}"));
  }
  assert.ok(!draft.html.includes("/api/campanas/baja"));
  assert.ok(live.html.includes("baja?t=demo"));
  assert.ok(live.html.includes("&lt;Ana&gt;"));
  assert.ok(!live.html.includes("<Ana>"));
});
test("El editor escapa los textos y restringe el destino del botón al sitio", () => {
  const bad = letter.renderLetter(
    {
      ...letter.challenge,
      headline: "<script>bad</script>",
      destination: "https://example.invalid",
      hint: "<img src=x onerror=alert(1)>",
    },
    "Demo",
  );
  assert.doesNotMatch(bad.html, /<script>|<img src=x|example\.invalid/);
  const basic = letter.renderLetter({ content: "Hola", subject: "Normal" }, "María");
  assert.doesNotMatch(basic.html, /reto-memoria|AHORA, SIN MIRAR/);
});

test("Mailing solo se habilita para la combinación probada y nunca verifica con un contacto real", async () => {
  const env = { MAILING_FROM: "news@example.org", MAILING_API_KEY: "re_dummy_only_for_testing" };
  const requests = [];
  let proof;
  const sql = async ([query], value) => {
    if (query.includes("SELECT updated")) return proof === value ? [{ updated: "now" }] : [];
    if (query.includes("INSERT") && query.includes("resend-check")) proof = value;
    return [];
  };
  sql.begin = (action) => action(sql);
  const m = await isolated(
    "email",
    {
      "../inbox/intake.mjs": intake, "../inbox/meta": {}, "./contacts": contacts,
      "./letter": letter, "./quota": { ...quota, claim: async () => "2026-12-10" },
    },
    {
      process: { env }, AbortSignal,
      fetch: async (url, options) => {
        assert.equal(url, "https://api.resend.com/emails");
        requests.push(JSON.parse(options.body));
        return Response.json({ id: "sim" });
      },
    },
  );
  await assert.rejects(m.requireMail(sql), /Prueba la conexión/);
  assert.equal((await m.mailStatus(sql)).configured, true);
  await m.verifyMail(sql);
  assert.equal((await m.mailStatus(sql)).ready, true);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].to, ["delivered@resend.dev"]);
  assert.ok(!requests[0].html && !requests[0].headers);
  env.MAILING_FROM = "changed@example.org";
  assert.equal((await m.mailStatus(sql)).ready, false);
  env.MAILING_FROM = "news@example.org";
  env.MAILING_API_KEY = "re_another_dummy_for_testing";
  await assert.rejects(m.requireMail(sql), /Prueba la conexión/);
});

test("Los límites diarios y mensuales de Free conservan las tandas y las pruebas tienen espera", async () => {
  const claim = (today_used, month_used, recent = false) =>
    quota.claim(async () => [{ today_used, month_used, recent, day: "2026-12-10" }], true);
  assert.equal(await claim(99, 2999), "2026-12-10");
  assert.equal((await claim(100, 100)).reason, "daily");
  assert.equal((await claim(0, 3000)).reason, "monthly");
  assert.equal((await claim(1, 1, true)).reason, "rate");
  assert.equal(quota.fromLimit("monthly_quota_exceeded", null).reason, "monthly");
  assert.equal(quota.fromLimit("daily_quota_exceeded", null).reason, "daily");
  assert.equal(quota.fromLimit("rate_limit_exceeded", "180").seconds, 180);
  assert.equal(quota.fromLimit("rate_limit_exceeded", "1").seconds, 30);
});
