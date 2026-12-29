import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as letter from "../lib/campaigns/letter.ts";
import * as celebration from "../lib/campaigns/celebration.mjs";
import * as event from "../lib/celebration/event.ts";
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
  const entry = { ...contacts.prepare(sample), email:"user@qa.example.edu",id: "1" };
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
  entry.email = "changed@qa.example.edu";
  [row] = await contacts.audience(sql);
  assert.equal(row.mailState, "Sin permiso");
});
test("Mailing conserva el dato pero aparta las direcciones de prueba y los errores de dominio",()=>{
  for (const value of ["test@instituto.edu","usuario@example.com","persona@noemail.invalid","name@gmail.comn","persona@hotmail.con","a..b@host.edu"])
    assert.equal(contacts.needsEmailReview(value),true);
  for (const value of ["autor+tag@qa.example.edu","persona@dominio.com.co","ejemplo@dominio.com.ar"])
    assert.equal(contacts.needsEmailReview(value),false);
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
    "./celebration.mjs": celebration,
    "../celebration/event": event,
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
  const invited = { ...p, tags: "Neurofitness Active" };
  const enrolled = { ...p, id: "p4", email:"enrolled@example.org", tags: "CRM|" + event.tag };
  const pool = [invited, enrolled, { ...invited, id: "p5", mailState: "Baja" }];
  assert.deepEqual(jobs.review(pool, celebration.invitationDraft).recipients, [invited]);
  assert.equal(jobs.review(pool, spec).count, 2);
  assert.equal(jobs.review([...pool,{...invited,id:"different-id"}],spec).count,2);
  assert.equal(jobs.invitationExpired(celebration.invitationDraft, event.start - 1), false);
  assert.equal(jobs.invitationExpired(celebration.invitationDraft, event.start), true);
  assert.equal(jobs.invitationExpired(spec, event.start), false);
  assert.equal(first.count, 1);
  assert.notEqual(jobs.review(list, { ...spec, content: "Cambio" }).digest, first.digest);
  assert.equal(jobs.review(list, { ...spec, channel: "whatsapp" }).count, 0);
  p.revision++;
  assert.notEqual(jobs.review(list, spec).digest, first.digest);
});

test("La prueba envía una sola copia, nunca suscribe y no lleva un token de baja de otra persona", async () => {
  const calls=[];
  const mail=await isolated("email",{
    "../inbox/intake.mjs":intake,"../inbox/meta":{},"./contacts":contacts,"./letter":letter,
    "./quota":{...quota,claim:async()=>"2026-12-29"},
  },{
    process:{env:{MAILING_FROM:"news@example.org",MAILING_API_KEY:"re_dummy_only_for_testing"}},AbortSignal,
    fetch:async(_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({id:"sample"})},
  });
  let blocked=false;
  const sql=async ([q])=> q.includes("resend-check") || (q.includes("crm_suppressions")&&blocked) ? [{updated:"verified"}] : [];
  sql.begin=fn=>fn(sql);
  await assert.rejects(mail.previewMail(sql,"a@qa.org,b@qa.org",celebration.invitationDraft,"A"),/única/);
  await mail.previewMail(sql,"review@qa.org",celebration.invitationDraft,"A");
  blocked=true;
  await assert.rejects(mail.previewMail(sql,"review@qa.org",celebration.invitationDraft,"A"),/baja/);
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].to,["review@qa.org"]);
  assert.match(calls[0].subject,/^\[PRUEBA\]/);
  assert.match(calls[0].html,/gimnasiodelcerebro.com\/celebration2027/);
  assert.doesNotMatch(calls[0].html,/baja\?t=/);
});

test("Mailing usa el CRM real, registra 700 sin reenviar y protege la siguiente tanda frente a bajas", {
  skip:!process.env.CELEBRATION_QA_DATABASE,
},async()=>{
  const url=process.env.CELEBRATION_QA_DATABASE;
  assert.equal(new URL(url).hostname,"127.0.0.1");
  const postgres=(await import("postgres")).default, crypto=await import("node:crypto");
  const schema="mail_lists_"+crypto.randomBytes(6).toString("hex");
  const sql=postgres(url,{max:2,onnotice:()=>{},connection:{search_path:schema}});
  const jobs=await isolated("jobs",{
    "./celebration.mjs":celebration,"../celebration/event":{...event,start:Date.now()+3600000},
    "../inbox/intake.mjs":intake,"../inbox/meta":{},"./contacts":contacts,"./email":{requireMail:async()=>({from:"sender@example.org",reply:""})},
    "./quota":quota,"node:crypto":crypto,zod:await import("zod"),
  },{process:{env:{CAMPAIGN_WORKER_TOKEN:"test"}}});
  try {
    await sql`CREATE SCHEMA ${sql(schema)}`;
    await contacts.init(sql);
    await sql`INSERT INTO crm_directory(id,name,email,phone,country,notes,channels)
      SELECT lpad(i::text,4,'0'),'Test','p'||i||'@qa.example.edu','','AR','','Zoho' FROM generate_series(1,712) i`;
    const people=(await contacts.audience(sql)).map(p=>({person:p.id,channel:"email",target:contacts.fingerprint("email",p.email),evidence:"test"}));
    await sql`INSERT INTO crm_consents ${sql(people)}`;
    const spec={...celebration.invitationDraft,limit:700};
    assert.equal((await jobs.selection(sql,{spec})).count,700);
    const payload={id:celebration.invitationId,revision:1,confirm:true,broadcastId:crypto.randomUUID(),sentAt:new Date().toISOString(),members:people.slice(0,700)};
    await assert.rejects(jobs.recordBroadcast(sql,{...payload,members:[people[1],people[1]]}),/duplicados/);
    assert.equal((await jobs.recordBroadcast(sql,payload)).registered,700);
    await assert.rejects(jobs.recordBroadcast(sql,payload),/registró/);
    assert.equal((await jobs.recipientLog(sql,payload.id)).length,700);
    const [archived]=await jobs.campaigns(sql);
    assert.equal(archived.total,700);
    assert.equal(archived.pending,0);
    assert.equal(archived.accepted,0);
    const snapshot={id:payload.id,confirm:true,broadcastId:payload.broadcastId,observedAt:new Date().toISOString(),delivered:371,
      bounces:[{target:people[0].target,kind:"permanent"},{target:people[1].target,kind:"transient"}]};
    await assert.rejects(jobs.recordReport(sql,{...snapshot,delivered:700}),/entregas/);
    await assert.rejects(jobs.recordReport(sql,{...snapshot,bounces:[{target:people[710].target,kind:"permanent"}]}),/coinciden/);
    assert.equal((await jobs.recordReport(sql,snapshot)).bounces,2);
    assert.equal((await jobs.recordReport(sql,snapshot)).bounces,2);
    const [first,second]=await contacts.audience(sql);
    assert.equal(first.mailState,"Rebote permanente");
    assert.equal(second.mailState,"Disponible");
    const [observed]=await jobs.campaigns(sql);
    assert.equal(observed.submitted,700);
    assert.equal(observed.permanent,1);
    assert.equal(observed.transient,1);
    assert.equal(observed.report_delivered,371);
    assert.equal((await jobs.recipientLog(sql,payload.id)).filter(r=>r.bounce_kind).length,2);
    assert.equal(await jobs.tick(sql),false);
    await sql`INSERT INTO crm_tags(person,tag) VALUES('0701',${event.tag})`;
    assert.equal((await jobs.selection(sql,{spec})).available,11);
    assert.equal((await jobs.selection(sql,{spec:{...spec,template:"",excludeCampaign:payload.id}})).available,12);
    const {id}=await jobs.save(sql,{spec:{...spec,limit:4}});
    const view=await jobs.manage(sql,{action:"review",id,revision:1});
    assert.equal(view.count,4);
    assert.equal(view.ids[0],"0702");
    const launch={...view,action:"launch",confirm:true,id,revision:1};
    await contacts.block(sql,"email","p702@qa.example.edu","test");
    await assert.rejects(jobs.manage(sql,launch),/cambió/);
    const again=await jobs.manage(sql,{action:"review",id,revision:1});
    assert.equal(again.ids[0],"0703");
    await jobs.manage(sql,{...launch,...again});
    await assert.rejects(jobs.manage(sql,{...launch,...again}),/cambió/);
    const [pending]=await sql`SELECT count(*)::int AS n FROM crm_outbox WHERE status='pending'`;
    assert.equal(pending.n,4);
    assert.equal((await jobs.selection(sql,{spec})).available,6);

    const segmentId=crypto.randomUUID(), broadcastId=crypto.randomUUID(), members=[], segments=[];
    let calls=0, draft;
    const marketing=await isolated("marketing",{
      "../inbox/intake.mjs":intake,"../inbox/meta":{openMail:()=>({token:"sim"})},"./contacts":contacts,"./jobs":jobs,
      "./email":{requireMail:async()=>({from:"sender@example.org",reply:""})},"./letter":letter,
      "./celebration.mjs":celebration,"../celebration/event":event,zod:await import("zod"),
    },{
      setTimeout:fn=>fn(),AbortSignal,
      fetch:async (url,opts)=>{
        const path=new URL(url).pathname,body=opts.body && JSON.parse(opts.body);
        if(opts.method==="GET") {
          if(path==="/broadcasts/"+payload.broadcastId+"/recipients"){
            assert.equal(new URL(url).searchParams.get("type"),"bounced");
            return Response.json({has_more:false,data:[{id:"opaque",email:"p1@qa.example.edu",bounce_type:"permanent"}]});
          }
          assert.ok(["/segments","/contacts","/segments/"+segmentId+"/contacts"].includes(path));
          return Response.json({has_more:false,data:path==="/segments"?segments:members});
        }
        assert.equal(opts.method,"POST");
        if(path==="/segments"){
          segments.push({id:segmentId,...body});
          return Response.json({id:segmentId});
        }
        if(path==="/contacts"){
          assert.deepEqual(body.segments,[{id:segmentId}]);
          assert.ok(!("unsubscribed" in body));
          const m={email:body.email,id:crypto.randomUUID(),unsubscribed:false};
          members.push(m);
          return Response.json({id:m.id});
        }
        if(path==="/broadcasts"){draft=body;return Response.json({id:broadcastId});}
        assert.equal(path,"/broadcasts/"+broadcastId+"/send");
        calls++;
        throw Error("Simulate timeout after submit");
      },
    });
    assert.throws(()=>marketing.planSegment(["p701@example.org"],Array(1000).fill({email:"existing@example.org"}),[]),/1.000/);
    assert.throws(()=>marketing.planSegment(["p702@example.org"],[{email:"p702@example.org",unsubscribed:true}],[]),/baja/);
    await sql`INSERT INTO crm_mail_config(key,vault) VALUES('marketing','sim')`;
    assert.equal((await marketing.syncRejections(sql,{id:payload.id,confirm:true})).bounces,2);
    await marketing.refreshPermissions(sql,payload.id);
    const extra=await jobs.save(sql,{spec:{...spec,delivery:"broadcast",limit:2}});
    const options={id:extra.id,revision:1};
    const review=await jobs.manage(sql,{...options,action:"review"});
    await jobs.manage(sql,{...options,...review,action:"launch",confirm:true});
    assert.equal(await marketing.tickMarketing(sql),true);
    assert.deepEqual(members.map(m=>m.email),["p707@qa.example.edu","p708@qa.example.edu"]);
    assert.equal(calls,0);
    assert.equal(await marketing.tickMarketing(sql),true);
    assert.equal(draft.send,false);
    assert.equal(draft.segment_id,segmentId);
    assert.match(draft.html,/RESEND_UNSUBSCRIBE_URL/);
    assert.equal(await marketing.tickMarketing(sql),false);
    assert.equal(calls,1);
    const [uncertain]=await sql`SELECT status,broadcast_id FROM crm_campaigns WHERE id=${extra.id}`;
    assert.equal(uncertain.status,"submitting");
    assert.equal(uncertain.broadcast_id,broadcastId);
    await assert.rejects(jobs.manage(sql,{id:extra.id,action:"stopPending",revision:2,confirm:true}),/pausada/);
    await jobs.manage(sql,{id,action:"pause",revision:2});
    await jobs.manage(sql,{id,action:"stopPending",revision:3,confirm:true});
    assert.equal((await jobs.selection(sql,{spec})).available,8);
    assert.equal((await jobs.recipientLog(sql,id)).filter(row=>row.status==="skipped").length,4);
    assert.equal(calls,1);
  }finally{
    await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
    await sql.end();
  }
});

test("Celebration guarda una sola invitación editable y no encola mensajes al iniciar", {
  skip: !process.env.CELEBRATION_QA_DATABASE,
}, async () => {
  const url = process.env.CELEBRATION_QA_DATABASE;
  assert.equal(new URL(url).hostname, "127.0.0.1");
  const postgres = (await import("postgres")).default;
  const crypto = await import("node:crypto");
  const schema = "mail_draft_" + crypto.randomBytes(6).toString("hex");
  const sql = postgres(url, { max: 2, onnotice: () => {}, connection: { search_path: schema } });
  const jobs = await isolated("jobs", {
    "./celebration.mjs": celebration, "../celebration/event": { ...event, start: 0 },
    "../inbox/intake.mjs": intake, "../inbox/meta": {}, "./contacts": contacts, "./email": {},
    "./quota": quota, "node:crypto": crypto, zod: await import("zod"),
  });
  try {
    await sql`CREATE SCHEMA ${sql(schema)}`;
    await contacts.init(sql);
    const [draft] = await jobs.campaigns(sql);
    assert.equal(draft.status, "draft");
    assert.equal(draft.total, 0);
    assert.equal(draft.id, celebration.invitationId);
    const edited = { ...draft.spec, subject:"Invitación editada" };
    await jobs.save(sql, { ...draft, spec: edited });
    const again = postgres(url, { max: 1, onnotice: () => {}, connection: { search_path: schema } });
    try {
      await contacts.init(again);
      const saved = await jobs.campaigns(again);
      assert.equal(saved.length, 1);
      assert.equal(saved[0].spec.subject, edited.subject);
      assert.equal(saved[0].spec.activities, edited.activities);
      assert.equal(saved[0].spec.destination, "celebration2027");
    } finally {
      await again.end();
    }
    assert.equal(await jobs.tick(sql), false);
    assert.equal((await jobs.campaigns(sql))[0].status, "draft");
    await sql`UPDATE crm_campaigns SET status='running',resume_after=now()+interval '2 days'`;
    await sql`INSERT INTO crm_outbox(id,campaign,target,revision) VALUES ('sample',${draft.id},'test',1)`;
    assert.equal(await jobs.tick(sql), false);
    const [expired] = await jobs.campaigns(sql);
    assert.equal(expired.skipped, 1);
    assert.equal(expired.accepted, 0);
  } finally {
    await sql`DROP SCHEMA IF EXISTS ${sql(schema)} CASCADE`;
    await sql.end();
  }
});

test("La invitación conserva horarios, mensaje y enlaces con y sin imágenes", async () => {
  const spec = celebration.invitationDraft;
  const preview = letter.renderLetter(spec, "Andrea");
  const live = letter.renderLetter(spec, "", "https://gimnasiodelcerebro.com/api/campanas/baja?t=sample");
  assert.ok(!preview.html.includes("baja?t="));
  assert.equal(live.subject, spec.subject);
  assert.equal(live.html.split('href="' + event.base + '"').length - 1, 3);
  assert.ok(live.html.length < 90000);
  for (const body of [live.text, live.html]) {
    for (const phrase of [
      ...spec.activities.split("\n"), ...spec.closing.split("\n\n"), ...spec.content.split("\n\n"),
      "Dra. Marisa Cardozo", "Soay Chaiwat Phohom", "Enrique y Ricardo", "Salvador Esteban",
      "Luis Musa", "Barbs Pereyra", "Carlos Sat Nam", "Ama Cascales", "Dharmapa",
      "12:00 m.", "Colombia", "14:00 h", "Argentina", "30 de diciembre de 2026", spec.button,
      "En vivo por YouTube", event.base, "¡Los límites están en tu mente!", "baja?t=sample",
    ]) assert.ok(body.includes(phrase), phrase);
    assert.doesNotMatch(body, /Kike|Quique|reto-memoria|Vista previa|entrenamientos/);
  }
  for (const [, path] of live.html.matchAll(/<img[^>]*src="https:\/\/gimnasiodelcerebro\.com([^"]+)"/g)) {
    assert.ok((await readFile(new URL("../public" + path, import.meta.url))).length > 0);
  }
  const hostile = letter.renderLetter({ ...spec, closing:"<script>bad</script>", content:"Hola {{nombre}}", destination:"blog" }, "<Ana>");
  assert.match(hostile.html,/&lt;Ana&gt;/);
  assert.doesNotMatch(hostile.html, /<script>|href="[^"]+\/blog"/);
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
