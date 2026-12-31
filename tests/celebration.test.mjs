import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import * as event from "../lib/celebration/event.ts";
import * as contacts from "../lib/campaigns/contacts.ts";
import * as intake from "../lib/inbox/intake.mjs";
import * as quota from "../lib/campaigns/quota.ts";
import * as crypto from "node:crypto";
import * as phone from "libphonenumber-js/max";
import * as zod from "zod";

const fakeEmail = "test-gdc@example.org";
const data = {
  name: "Persona de prueba",
  email: fakeEmail,
  country: "Colombia",
  relationship: event.relationships[1],
};
async function moduleFor(file, deps) {
  const path = file.endsWith(".tsx") ? "../app/celebration2027/" + file : "../lib/celebration/" + file + ".ts";
  const code = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(code, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const scope = {
    exports: {},
    require(key) {
      assert.ok(key in deps, key);
      return deps[key];
    },
  };
  runInNewContext(outputText, scope);
  return scope.exports;
}
const storeFor = (edition) => moduleFor("store", {
  "./event": edition,
  "node:crypto": crypto,
  "libphonenumber-js/max": phone,
  zod,
  "../campaigns/contacts": contacts,
  "../inbox/intake.mjs": intake,
  "../inbox/site": {},
});
const db = await storeFor(event);
const notice = await moduleFor("notice", { "./event": event });
test("Celebration · la portada y Eventos mantienen el acceso al cerrar la inscripción", async () => {
  const deps = {
    react, "react/jsx-runtime": jsx, "lucide-react": icons,
    "../../lib/celebration/event": event,
    "./origin": { useCampaignOrigin() {} },
    "./Shell": { YouTube: () => null },
    "./HomeCelebration.module.css": { default: {} },
    "./Promo.module.css": { default: {} },
  };
  const { HomeCelebration } = await moduleFor("HomeCelebration.tsx", deps);
  const { CelebrationLink } = await moduleFor("Promo.tsx", deps);
  const home = (initial) => renderToStaticMarkup(react.createElement(HomeCelebration, { initial }));
  assert.match(home(event.start - 1), /Inscribirme gratis/);
  assert.match(home(event.end - 1), /Acceder al vivo/);
  for (const now of [event.end, Date.parse("2030-01-01T00:00:00Z")]) {
    const html = home(now);
    const listing = renderToStaticMarkup(react.createElement(CelebrationLink, { now }));
    assert.match(html, /<dialog/);
    assert.match(html, /<dialog[\s\S]*href="\/celebration2027"[\s\S]*<\/dialog>[\s\S]*href="\/celebration2027"/);
    assert.match(listing, /href="\/celebration2027"/);
    for (const view of [html, listing]) {
      assert.match(view, /Reviví el evento/);
      assert.doesNotMatch(view, /Inscribirme|En vivo|Acceder al vivo|2 horas/i);
    }
  }
  assert.equal(event.recording(""), event.watch("1To_R6Klm6s"));
  assert.equal(event.recording("abcdefg1234"), event.watch("abcdefg1234"));
  assert.ok(new URL(event.shareRecording).searchParams.get("text").includes(event.base));
});
test("GDC Celebration · los 17 momentos cubren el mediodía de Colombia y dos horas completas", () => {
  assert.equal(event.program.length, 17);
  assert.equal(event.end - event.start, 7200000);
  assert.equal(event.phase(event.start - 1), "before");
  assert.equal(event.phase(event.start), "live");
  assert.equal(event.phase(event.end), "after");
  assert.deepEqual(
    event.regions.map(([, , region]) => event.hour(region)),
    ["12:00", "14:00", "18:00", "11:00", "13:00", "14:00", "12:00", "10:00", "12:00"],
  );
  assert.equal(event.hour(event.regions[1][2], event.program.at(-1)[0]), "16:00");
  assert.equal(new URL(event.calendar).searchParams.get("dates"), "20261230T170000Z/20261230T190000Z");
  assert.ok(new URL(event.share).searchParams.get("text").includes(event.base));
});
test("GDC Celebration · inscripción y consentimientos separados", () => {
  const r = db.parseRegistration({ ...data, email: " TEST-gdc@Example.org " });
  assert.equal(r.email, fakeEmail);
  assert.equal(r.remind, false);
  assert.equal(r.news, false);
  for (const bad of [
    { remind: true },
    { phone: "1234" },
    { website: "spam" },
    { news: "false" },
    { email: "notemail" },
    { country: "inventado" },
    { relationship: "-" },
    { name: "<script>" },
  ]) {
    assert.throws(() => db.parseRegistration({ ...data, ...bad }), intake.DirectoryError);
  }
  const w = db.parseRegistration({ ...data, remind: true, phone: "+57 300 123 4567" });
  assert.equal(w.phone, "+573001234567");
  assert.equal(w.news, false);
  return assert.rejects(db.register({}, r, event.end), /finalizó/);
});
test("GDC Celebration · admite enlaces de YouTube sin parámetros y conserva un acceso estable", () => {
  const id = "abcdefg1234";
  for (const uri of [
    "https://youtu.be/" + id + "?si=sample",
    "https://www.youtube.com/live/" + id,
    "https://youtube.com/watch?v=" + id + "&t=23",
  ])
    assert.equal(event.youtubeId(uri), id);
  for (const uri of [
    "http://youtube.com/watch?v=" + id,
    "https://youtube.com.example.org/watch?v=" + id,
    "https://example.org",
    "javascript:void(0)",
    "https://youtube.com/@abc",
  ])
    assert.equal(event.youtubeId(uri), "");
  const mail = notice.confirmation("A&B Luna", fakeEmail, "");
  assert.deepEqual([...mail.to], [fakeEmail]);
  assert.match(mail.html, /A&amp;B/);
  assert.ok(mail.text.includes(event.base + "/acceso"));
  assert.ok(notice.confirmation("Vera", fakeEmail, id).html.includes(event.stream(id)));
});

const zoomSample = "https://us02web.zoom.us/j/12345678901?pwd=Sample_9-Example.1";
test("Celebration · cada recordatorio muestra sus propios horarios, accesos y asunto", () => {
  const [before, live] = event.reminderSchedule();
  assert.equal(before.due, Date.parse("2026-12-30T16:00:00Z"));
  assert.equal(live.due, Date.parse("2026-12-30T17:00:00Z"));
  assert.ok(before.expires < event.start && live.expires <= event.end);
  assert.equal(event.reminderSchedule(event.start, event.start + 1000)[1].expires, event.start + 1000);
  for (const { kind } of [before, live]) {
    const mail = notice.reminder(kind, "A&B Luna", fakeEmail, "abcdefg1234", zoomSample);
    assert.deepEqual([...mail.to], [fakeEmail]);
    assert.match(mail.subject, kind === before.kind ? /en una hora/ : /en vivo/);
    assert.match(mail.html, /A&amp;B/);
    for (const body of [mail.html, mail.text]) {
      assert.match(body, /12:00 Colombia.*14:00 Argentina.*18:00 España/);
      assert.ok(body.includes(zoomSample) && body.includes(event.stream("abcdefg1234")));
    }
    const fallback = notice.reminder(kind, "Ana", fakeEmail, "", "https://invalid.example/");
    assert.ok(!fallback.html.includes("invalid.example") && fallback.html.includes(event.base + "/acceso"));
  }
});
test("Celebration · Zoom y YouTube en las confirmaciones, solo invitaciones de Zoom válidas", () => {
  const live = "1To_R6Klm6s";
  const mail = notice.confirmation("Ejemplo", fakeEmail, live, zoomSample);
  for (const version of [mail.text, mail.html]) {
    assert.ok(version.includes("https://youtube.com/live/1To_R6Klm6s?feature=share"));
    assert.ok(version.includes(zoomSample));
  }
  for (const bad of ["http://zoom.us/j/123456789", "https://zoom.us.example.org/j/123456789",
    "https://zoom.us/j/123456789?next=abc", zoomSample + '" onfocus="bad', "javascript:bad"]) {
    assert.equal(event.meetingLink(bad), "");
    assert.ok(!notice.confirmation("Ejemplo", fakeEmail, live, bad).html.includes("Entrar por Zoom"));
  }
});

// Optional local PostgreSQL integration. The transaction is exercised against an isolated schema
// and both providers are replaced by test doubles. Never use the deployment's DATABASE_URL here.
test(
  "GDC Celebration · inscripción idempotente, etiquetas, bajas, simulación de mensajes y acceso editable",
  { skip: !process.env.CELEBRATION_QA_DATABASE },
  async () => {
    const url = process.env.CELEBRATION_QA_DATABASE;
    assert.equal(new URL(url).hostname, "127.0.0.1");
    const postgres = (await import("postgres")).default;
    const schema = "ce_" + crypto.randomBytes(7).toString("hex");
    const sql = postgres(url, { max: 3, onnotice: () => {}, connection: { search_path: schema } });
    try {
      await sql`CREATE SCHEMA ${sql(schema)}`;
      await db.prepare(sql);
      const now = event.start - 2 * 3600000;
      const r = db.parseRegistration({ ...data, phone: "+573001234567", remind: true, news: true });
      await Promise.all([db.register(sql, r, now), db.register(sql, r, now), db.register(sql, r, now)]);
      const people = await contacts.audience(sql);
      assert.equal(people.length, 1);
      const [contact] = people;
      assert.ok(contact.tags.includes(event.tag));
      assert.equal(contact.waState, "Sin permiso");
      assert.equal(contact.mailState, "Revisar correo");
      assert.equal((await sql`SELECT count(*)::int AS n FROM crm_consents WHERE person=${contact.id} AND channel='email'`)[0].n,1);
      const scheduled = await sql`SELECT * FROM gdc_event_messages`;
      assert.equal(scheduled.length, 5);
      for (const {kind, due, expires} of event.reminderSchedule()) {
        const row = scheduled.find((m) => m.kind === kind);
        assert.equal(row.due.getTime(), due);
        assert.equal(row.expires.getTime(), expires);
      }
      await db.saveSettings(sql, {
        video: "https://youtu.be/abcdefg1234",
        zoom: zoomSample,
        before: "gdc_celebration_previo",
        live: "gdc_celebration_inicio",
        language: "es",
      });
      assert.equal((await db.getSettings(sql)).video, "abcdefg1234");
      assert.equal((await db.getSettings(sql)).zoom, zoomSample);
      const [enrolled] = await db.listRegistrations(sql);
      assert.equal(await db.participantMeeting(sql, fakeEmail, "", now), zoomSample);
      assert.equal(await db.participantMeeting(sql, "", enrolled.id, now), zoomSample);
      assert.equal(await db.participantMeeting(sql, "other@example.org", "no", now), "");
      assert.equal(await db.participantMeeting(sql, fakeEmail, enrolled.id, event.end), "");
      assert.equal(await db.register(sql, r, now), "");
      await assert.rejects(db.saveSettings(sql, { zoom: "https://zoom.us.invalid/j/123456789" }), /Zoom/);
      await sql`INSERT INTO crm_meta(channel,vault,subscribed,verified) VALUES('whatsapp','test',now(),now())`;
      await sql`UPDATE gdc_event_messages SET due=now()-interval '1 min',expires=now()+interval '15 min'
        WHERE kind IN ('email','before','live')`;
      await sql`UPDATE gdc_event_messages SET due=now()+interval '2 hours',expires=now()+interval '3 hours'
        WHERE kind IN ('email-before','email-live')`;
      let ready = false,
        limit = false;
      const keys = [], accepted = [],
        wa = [];
      const queue = await moduleFor("queue", {
        "./store": db,
        "./notice": notice,
        "./event": event,
        "../campaigns/contacts": contacts,
        "../campaigns/quota": quota,
        "../inbox/intake.mjs": intake,
        "../campaigns/email": {
          mailStatus: async () => ({ ready }),
          requireMail: async () => ({ from: "demo@example.org" }),
          deliver: async (_, msg, key) => {
            if (limit) throw new quota.MailWait("daily");
            accepted.push(msg);
            keys.push(key);
            return "delivery-" + accepted.length;
          },
        },
        "../inbox/meta": {
          sendTemplate: async (_, number, name, t) => {
            wa.push([number, t.name]);
          },
        },
      });
      for (let i = 0; i < 3; i++) await queue.tickCelebration(sql);
      assert.equal(wa.length, 2);
      assert.equal(accepted.length, 0);
      ready = true;
      limit = true;
      await queue.tickCelebration(sql);
      assert.equal((await quota.budget(sql)).today, 0);
      limit = false;
      await sql`UPDATE gdc_event_messages SET due=now() WHERE kind='email'`;
      await Promise.all([queue.tickCelebration(sql), queue.tickCelebration(sql)]);
      assert.equal(accepted.length, 1);
      assert.equal(accepted[0].to[0], fakeEmail);
      assert.ok(accepted[0].html.includes(zoomSample));
      assert.equal((await quota.budget(sql)).today, 1);
      const blocked = "baja-ce@example.org";
      await contacts.block(sql, "email", blocked, "Test");
      await db.register(sql, db.parseRegistration({ ...data, email: blocked, news: true }), event.start);
      await sql`UPDATE gdc_event_messages SET due=now(),expires=now()+interval '1 minute' WHERE status='pending' AND kind='email'`;
      await queue.tickCelebration(sql);
      assert.equal(accepted.length, 1);
      assert.equal((await contacts.audience(sql)).find((p) => p.email === blocked).mailState, "Baja");
      assert.equal((await sql`SELECT * FROM gdc_event_messages WHERE status='skipped'`).length, 1);

      // Reissuing a missing link is not another registration or a marketing campaign.
      assert.equal(await db.requestLinks(sql, { email: blocked }, now), "blocked");
      assert.equal(await db.requestLinks(sql, { email: "unregistered@example.org" }, now), "absent");
      await assert.rejects(db.requestLinks(sql, { email: fakeEmail }, event.end), /finalizó/);
      await sql`UPDATE gdc_event_messages SET updated=${new Date(now - 30_000)} WHERE registration=${enrolled.id} AND kind='email'`;
      assert.equal(await db.requestLinks(sql, { email: fakeEmail }, now), "recent");
      await sql`UPDATE gdc_event_messages SET updated=${new Date(now - 180_000)} WHERE registration=${enrolled.id} AND kind='email'`;
      const concurrent = await Promise.all([
        db.requestLinks(sql, { email: fakeEmail.toUpperCase() }, now),
        db.requestLinks(sql, { registration: enrolled.id }, now),
      ]);
      assert.deepEqual(concurrent.sort(), ["pending", "queued"]);
      assert.equal(await db.requestLinks(sql, { email: fakeEmail }, now), "pending");
      await sql`UPDATE gdc_event_messages SET due=now(),expires=now()+interval '1 minute' WHERE status='pending' AND kind LIKE 'email-copy-%'`;
      await Promise.all([queue.tickCelebration(sql), queue.tickCelebration(sql)]);
      assert.equal(accepted.length, 2);
      assert.equal(new Set(keys).size, 2);
      assert.deepEqual([...accepted[1].to], [fakeEmail]);
      assert.ok(accepted[1].text.includes(zoomSample) && accepted[1].html.includes("abcdefg1234"));
      const [confirmed] = (await db.listRegistrations(sql)).filter(p => p.id === enrolled.id);
      assert.equal(confirmed.mail_history.length, 2);
      assert.equal(confirmed.mail_history[0].provider, "delivery-2");
      assert.equal(confirmed.mail_history[0].links, "YouTube + Zoom");
      assert.equal(confirmed.mail_history[1].provider, "delivery-1");
      assert.equal(confirmed.messages.email, "accepted");
      assert.equal(wa.length, 2);
      assert.equal((await quota.budget(sql)).today, 2);

      // Contacts from the import must only appear once they submit the form.
      const source = "preexisting@example.org";
      await sql`INSERT INTO crm_directory(id,name,email,channels,stage,phone,country,notes)
        VALUES('old','Nombre anterior',${source},'Zoho','Cliente','','',''),('other','Otra persona','other@example.org','Zoho','Nuevo','','','')`;
      const submitted = db.parseRegistration({
        ...data,
        email: source,
        name: "Nombre del formulario",
        source: "redes",
      });
      await db.register(sql, submitted, now, async () => "Existente");
      await db.register(sql, submitted, now);
      const rows = await db.listRegistrations(sql);
      assert.equal(rows.length, 3);
      assert.equal(rows.find((r) => r.email === blocked).messages.email, "skipped");
      assert.equal(rows.find((r) => r.email === fakeEmail).messages.email, "accepted");
      const prior = rows.find((r) => r.email === source);
      assert.equal(prior.person, "old");
      assert.equal(prior.name, submitted.name);
      assert.equal(prior.stage, "Cliente");
      assert.equal(prior.source, "redes");
      assert.equal(prior.account_mode, "Existente");
      assert.equal(prior.messages.email, "pending");
      assert.equal(prior.remind, false);
      assert.equal(prior.news, false);
      await sql`DELETE FROM gdc_event_messages WHERE registration=${prior.id}`;
      assert.equal((await db.listRegistrations(sql)).length, 3);
      await sql`UPDATE gdc_registrations SET event='other' WHERE id=${prior.id}`;
      assert.equal((await db.listRegistrations(sql)).length, 2);
    } finally {
      await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
      await sql.end();
    }
  },
);

test(
  "Celebration · los dos recordatorios se envían una sola vez, solo a inscritos y dentro de su horario",
  { skip: !process.env.CELEBRATION_QA_DATABASE },
  async () => {
    const url = process.env.CELEBRATION_QA_DATABASE;
    assert.equal(new URL(url).hostname, "127.0.0.1");
    const postgres = (await import("postgres")).default;
    const schema = "reminders_" + crypto.randomBytes(7).toString("hex");
    const sql = postgres(url, { max: 3, onnotice: () => {}, connection: { search_path: schema } });
    const start = Date.now() + 7200000;
    const end = start + 7200000;
    const upcoming = { ...event, start, end, reminderSchedule: () => event.reminderSchedule(start, end) };
    const store = await storeFor(upcoming);
    const sent = [];
    const queue = await moduleFor("queue", {
      "./store": store, "./notice": notice, "./event": upcoming,
      "../campaigns/contacts": contacts, "../campaigns/quota": quota,
      "../inbox/intake.mjs": intake, "../inbox/meta": {},
      "../campaigns/email": {
        mailStatus: async () => ({ ready: true }),
        requireMail: async () => ({ from: "demo@example.org" }),
        deliver: async (_, msg, key) => {
          sent.push({ msg, key });
          return "provider-" + sent.length;
        },
      },
    });
    const runWorkers = () => Promise.all(Array.from({ length: 3 }, () => queue.tickCelebration(sql)));
    try {
      await sql`CREATE SCHEMA ${sql(schema)}`;
      await store.prepare(sql);
      await store.saveSettings(sql, { video: "https://youtu.be/abcdefg1234", zoom: zoomSample });
      const person = store.parseRegistration(data);
      const id = await store.register(sql, person);
      assert.equal(await store.register(sql, person), "");
      await sql`INSERT INTO crm_directory(id,name,email,channels,stage,phone,country,notes)
        VALUES('crm','Solo CRM','solo-crm@example.org','Zoho','Nuevo','','','')`;
      await runWorkers();
      assert.equal(sent.length, 1);
      assert.equal(sent[0].key, "celebration-" + id);
      const blocked = "baja@example.org";
      await contacts.block(sql, "email", blocked, "Test");
      await store.register(sql, store.parseRegistration({ ...data, email: blocked }));
      // Simulate existing registrations and a server restart, then a second restart.
      await sql`DELETE FROM gdc_event_messages WHERE kind IN ('email-before','email-live')`;
      const past = await storeFor({ ...event, reminderSchedule: () => event.reminderSchedule(0, 1000) });
      await past.prepare(sql);
      assert.equal((await sql`SELECT 1 FROM gdc_event_messages`).length, 2);
      await (await storeFor(upcoming)).prepare(sql);
      await (await storeFor(upcoming)).prepare(sql);
      assert.equal((await sql`SELECT 1 FROM gdc_event_messages`).length, 6);
      await runWorkers();
      assert.equal(sent.length, 1);
      for (const { kind } of upcoming.reminderSchedule()) {
        await sql`UPDATE gdc_event_messages SET due=now(), expires=now()+interval '5 min' WHERE kind=${kind}`;
        await runWorkers();
        const current = sent.at(-1);
        assert.equal(current.key, "celebration-" + id + "-" + kind);
        assert.deepEqual([...current.msg.to], [fakeEmail]);
        assert.ok(current.msg.html.includes(zoomSample) && current.msg.text.includes("abcdefg1234"));
        assert.match(current.msg.subject, kind === "email-before" ? /en una hora/ : /en vivo/);
        await (await storeFor(upcoming)).prepare(sql);
        await runWorkers();
        const list = await store.listRegistrations(sql);
        const entry = list.find((row) => row.id === id);
        assert.equal(entry.mail_history.length, 1);
        assert.equal(entry.messages[kind], "accepted");
        assert.equal(entry.reminder_history[kind].provider, "provider-" + sent.length);
        assert.equal(list.find((r) => r.email === blocked).messages[kind], "skipped");
      }
      assert.equal(sent.length, 3);
      assert.equal((await quota.budget(sql)).today, 3);
      const late = await store.register(sql, store.parseRegistration({ ...data, email: "late@example.org" }), start);
      assert.equal((await sql`SELECT 1 FROM gdc_event_messages WHERE registration=${late}`).length, 1);
      const expired = await store.register(sql, store.parseRegistration({ ...data, email: "expired@example.org" }));
      await sql`UPDATE gdc_event_messages SET due=now()-interval '2 min',expires=now()-interval '1 min'
        WHERE registration=${expired}`;
      await runWorkers();
      assert.equal(sent.length, 3);
      assert.equal((await sql`SELECT 1 FROM gdc_event_messages WHERE status='expired'`).length, 3);
    } finally {
      await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
      await sql.end();
    }
  },
);

test(
  "Cuentas GDC · alta simultánea, permisos, rollback y recuperación de un solo uso",
  { skip: !process.env.CELEBRATION_QA_DATABASE },
  async () => {
    const url = process.env.CELEBRATION_QA_DATABASE;
    assert.equal(new URL(url).hostname, "127.0.0.1");
    const postgres = (await import("postgres")).default;
    const schema = "account_" + crypto.randomBytes(8).toString("hex");
    const sql = postgres(url, { max: 3, onnotice: () => {}, connection: { search_path: schema } });
    const bcrypt = await import("bcryptjs");
    const deps = {
      "node:crypto": crypto,
      bcryptjs: bcrypt,
      zod,
      "../db/repository": { getDatabase: async () => {} },
      "../db/customer-repository": {},
      "./runtime-env": { getRuntimeValues: async () => ({}) },
      "./customer-auth": { issueCustomerSession: async (c) => "session-" + c.id },
      "./campaigns/contacts": contacts,
      "./celebration/store": db,
      "./inbox/intake.mjs": intake,
    };
    const signup = await moduleFor("../customer-onboarding", deps);
    const delivered = [];
    const recovery = await moduleFor("../customer-recovery", {
      ...deps,
      "./customer-onboarding": signup,
      "./campaigns/quota": quota,
      "./campaigns/email": {
        mailStatus: async () => ({ ready: true }),
        requireMail: async () => ({ from: "demo@example.org" }),
        deliver: async (_c, b) => {
          delivered.push(b);
        },
      },
    });
    try {
      await sql`CREATE SCHEMA ${sql(schema)}`;
      await sql`CREATE TABLE users(id text PRIMARY KEY,email text UNIQUE)`;
      await sql`CREATE TABLE customer_users(id text PRIMARY KEY,name text,email text UNIQUE,password_hash text,phone text,country text,active int,terms_version text,terms_accepted_at text,privacy_accepted_at text,updated_at text)`;
      const now = event.start - 3600000;
      const input = {
        ...data,
        acceptedPrivacy: true,
        acceptedTerms: true,
        accountMode: "automatic",
        source: "ig",
        campaign: "celebration",
      };
      const r = db.parseRegistration(input);
      await assert.rejects(signup.accountSetup({ ...input, acceptedPrivacy: false }, r), intake.DirectoryError);
      await assert.rejects(
        signup.accountSetup({ ...input, accountMode: "personal", password: "x" }, r),
        intake.DirectoryError,
      );
      await assert.rejects(signup.accountSetup(input, r, { email: "otro@example.org" }), intake.DirectoryError);
      const accounts = await Promise.all([signup.accountSetup(input, r), signup.accountSetup(input, r)]);
      await Promise.all(accounts.map((a) => db.register(sql, r, now, a.enroll)));
      assert.equal(accounts.filter((a) => a.token()).length, 1);
      for (const table of ["customer_users", "crm_directory"])
        assert.equal((await sql`SELECT 1 FROM ${sql(table)}`).length, 1);
      assert.deepEqual([...(await sql`SELECT kind FROM gdc_event_messages ORDER BY kind`)].map(r => r.kind), ["email", "email-live"]);
      assert.equal((await sql`SELECT 1 FROM crm_consents`).length, 0);
      const [saved] = await sql`SELECT * FROM gdc_registrations`;
      assert.equal(saved.account_mode, "Automática");
      assert.equal(saved.source, "ig");
      assert.equal(saved.campaign, "celebration");
      assert.ok(!("password" in saved));
      const [original] = await sql`SELECT password_hash FROM customer_users`;
      assert.ok(!original.password_hash.startsWith("$2"));
      const password = "Test-" + crypto.randomUUID() + "Aa1";
      const alt = { ...input, accountMode: "personal", password };
      const second = await signup.accountSetup(alt, r);
      await db.register(sql, r, now, second.enroll);
      assert.ok(!second.token());
      assert.equal(
        (await sql`SELECT password_hash FROM customer_users`)[0].password_hash,
        original.password_hash,
      );
      await assert.rejects(signup.openAccount(sql, alt), intake.DirectoryError);
      assert.ok((await signup.openAccount(sql, { ...alt, email: "second@example.org" })).token());
      await assert.rejects(
        db.register(sql, { ...r, email: "rollback@example.org" }, now, async () => {
          throw Error("rollback");
        }),
        /rollback/,
      );
      assert.equal((await sql`SELECT 1 FROM crm_directory WHERE email='rollback@example.org'`).length, 0);
      await recovery.requestRecovery(sql, { email: "other@example.org" });
      assert.equal(await recovery.tickRecovery(sql), false);
      await recovery.requestRecovery(sql, input);
      assert.equal(await recovery.tickRecovery(sql), true);
      assert.equal(delivered.length, 1);
      const token = delivered[0].text.split("#").at(-1);
      const [stored] = await sql`SELECT digest FROM gdc_access_requests`;
      assert.notEqual(token, stored.digest);
      await recovery.resetPassword(sql, { token, password });
      await assert.rejects(recovery.resetPassword(sql, { token, password }), intake.DirectoryError);
      const [user] = await sql`SELECT password_hash FROM customer_users WHERE email=${r.email}`;
      assert.equal(await bcrypt.default.compare(password, user.password_hash), true);
    } finally {
      await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
      await sql.end();
    }
  },
);
