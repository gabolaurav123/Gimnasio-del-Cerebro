import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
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
  const code = await readFile(new URL("../lib/celebration/" + file + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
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
const db = await moduleFor("store", {
  "./event": event,
  "node:crypto": crypto,
  "libphonenumber-js/max": phone,
  zod,
  "../campaigns/contacts": contacts,
  "../inbox/intake.mjs": intake,
  "../inbox/site": {},
});
const notice = await moduleFor("notice", { "./event": event });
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
  assert.ok(notice.confirmation("Vera", fakeEmail, id).html.includes(event.watch(id)));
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
      assert.equal(contact.mailState, "Disponible");
      assert.equal((await sql`SELECT * FROM gdc_event_messages`).length, 3);
      await db.saveSettings(sql, {
        video: "https://youtu.be/abcdefg1234",
        before: "gdc_celebration_previo",
        live: "gdc_celebration_inicio",
        language: "es",
      });
      assert.equal((await db.getSettings(sql)).video, "abcdefg1234");
      await sql`INSERT INTO crm_meta(channel,vault,subscribed,verified) VALUES('whatsapp','test',now(),now())`;
      await sql`UPDATE gdc_event_messages SET due=now()-interval '1 min',expires=now()+interval '15 min'`;
      let ready = false,
        limit = false;
      const accepted = [],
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
          deliver: async (_, msg) => {
            if (limit) throw new quota.MailWait("daily");
            accepted.push(msg);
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
      assert.equal((await quota.budget(sql)).today, 1);
      const blocked = "baja-ce@example.org";
      await contacts.block(sql, "email", blocked, "Test");
      await db.register(sql, db.parseRegistration({ ...data, email: blocked, news: true }), now);
      await sql`UPDATE gdc_event_messages SET due=now(),expires=now()+interval '1 minute' WHERE status='pending'`;
      await queue.tickCelebration(sql);
      assert.equal(accepted.length, 1);
      assert.equal((await contacts.audience(sql)).find((p) => p.email === blocked).mailState, "Baja");
      assert.equal((await sql`SELECT * FROM gdc_event_messages WHERE status='skipped'`).length, 1);
    } finally {
      await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
      await sql.end();
    }
  },
);
