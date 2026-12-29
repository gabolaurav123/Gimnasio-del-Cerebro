import { z } from "zod";
import { DirectoryError } from "../inbox/intake.mjs";
import { sealMail, openMail } from "../inbox/meta";
import { audience, fingerprint, hash, type DB } from "./contacts";
import { requireMail } from "./email";
import { renderLetter } from "./letter";
import { invitationExpired, review, specSchema, recordReport, type Spec } from "./jobs";
import { invitation } from "./celebration.mjs";
import { eventId } from "../celebration/event";

// Keep the separate Marketing permission server-side. Never expose a generic API proxy.
const uuid = z.uuid();
const member = z.object({id:uuid,email:z.string(),unsubscribed:z.boolean()});
const segment = z.object({id:uuid,name:z.string()});
const segmentName = "GDC · Selección de Mailing";
const delay = (n:number)=>new Promise(resolve=>setTimeout(resolve,n));
function fail(message:string):never { throw new DirectoryError(message); }

export function marketingApi(key:string) {
  let next = 0;
  async function call(path:string, method="GET", body?:unknown) {
    if (next>Date.now()) await delay(next-Date.now());
    next=Date.now()+225;
    const response = await fetch("https://api.resend.com"+path, {
      method,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(9000),
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
      body:body ? JSON.stringify(body) : undefined,
    });
    const result:unknown = await response.json().catch(()=>null);
    if (!response.ok) {
      if([401,403].includes(response.status)) fail("Revisa el permiso de Marketing y el estado de la cuenta en Resend.");
      if(response.status===429) fail("Resend pidió una pausa. Revisa los límites y luego reanuda.");
      fail("Resend rechazó una operación de Marketing ("+response.status+"). Revisa la cuenta y el cupo.");
    }
    return result;
  }
  async function list<T extends {id:string}>(path:string, schema:z.ZodType<T>) {
    let after="";
    const rows:T[]=[];
    const seen=new Set<string>();
    do {
      const page=z.object({has_more:z.boolean(),data:z.array(schema)}).parse(
        await call(path+(path.includes("?")?"&":"?")+"limit=100"+(after?"&after="+encodeURIComponent(after):"")));
      for(const row of page.data){
        if (seen.has(row.id)) fail("La audiencia cambió durante la lectura. Actualiza el listado.");
        seen.add(row.id);
        rows.push(row);
      }
      after=page.has_more ? page.data.at(-1)?.id || fail("Lista incompleta en Resend.") : "";
      if(rows.length>1000) fail("La cuenta supera la capacidad configurada de Marketing Free.");
    } while(after);
    return rows;
  }
  return {call, list};
}
type Api = ReturnType<typeof marketingApi>;
async function keyFor(sql:DB) {
  const [entry]=await sql`SELECT vault FROM crm_mail_config WHERE key='marketing'`;
  return entry ? openMail(entry.vault).token : "";
}
export async function marketingState(sql:DB){
  const [entry]=await sql`SELECT updated FROM crm_mail_config WHERE key='marketing'`;
  return {ready:!!entry, updated:entry?.updated};
}

async function syncOptOuts(sql:DB, contacts:z.infer<typeof member>[]) {
  const rows=contacts.filter(c=>c.unsubscribed).map(c=>({
    target:fingerprint("email",c.email.trim().toLowerCase()),channel:"email",reason:"Baja en Resend Marketing"
  }));
  if(rows.length) await sql`INSERT INTO crm_suppressions ${sql(rows,"target","channel","reason")} ON CONFLICT DO NOTHING`;
}
export async function configureMarketing(sql:DB,data:Record<string,unknown>) {
  if(data.confirm!==true) fail("Confirma la operación de Marketing.");
  if(data.action==="unlinkMarketing"){
    if((await sql`SELECT 1 FROM crm_campaigns WHERE status IN ('submitting','assembling')`).length)
      fail("Espera a que termine el envío o pausa la preparación.");
    await sql`DELETE FROM crm_mail_config WHERE key='marketing'`;
    return {message:"Marketing desconectado. Se conserva la conexión de correo individual."};
  }
  const token=data.action==="syncMarketing" ? await keyFor(sql) : typeof data.token==="string"?data.token.trim():"";
  if(!/^re_[\w-]{10,160}$/.test(token)) fail("Indica una clave válida de Marketing.");
  const {from}=await requireMail(sql);
  const api=marketingApi(token);
  const domains=await api.list("/domains",z.object({id:uuid,name:z.string(),status:z.string()}));
  if(!domains.some(d=>d.name===from.split("@")[1] && d.status==="verified")) fail("Esta clave no corresponde al dominio verificado de GDC.");
  const all=await api.list("/contacts",member);
  await syncOptOuts(sql,all);
  if(data.action==="connectMarketing"){
    await sql`INSERT INTO crm_mail_config(key,vault) VALUES('marketing',${sealMail({token})})
      ON CONFLICT(key) DO UPDATE SET vault=excluded.vault,updated=now()`;
  }
  return {message:"Marketing verificado. "+all.length+" de 1.000 contactos en Resend. Bajas sincronizadas con GDC."};
}
function normalize(s:string) {return s.trim().toLowerCase()}

// When Marketing is linked, never start a new list based on cached permissions alone.
export async function refreshPermissions(sql:DB, id:unknown) {
  if(typeof id!=="string") return;
  const [campaign]=await sql`SELECT spec FROM crm_campaigns WHERE id=${id}`;
  if(!campaign || JSON.parse(campaign.spec).channel!=="email") return;
  const token=await keyFor(sql);
  if(token) await syncOptOuts(sql,await marketingApi(token).list("/contacts",member));
}

export async function syncRejections(sql:DB, input:Record<string,unknown>) {
  if(typeof input.id!=="string" || input.confirm!==true) fail("Selecciona una campaña y confirma la sincronización.");
  const [campaign]=await sql`SELECT broadcast_id FROM crm_campaigns WHERE id=${input.id} AND status='done'`;
  if(!campaign?.broadcast_id) fail("No hay un informe masivo disponible.");
  const token=await keyFor(sql);
  if(!token) fail("Conecta Marketing en Mailing.");
  const api=marketingApi(token),broadcastId=uuid.parse(campaign.broadcast_id);
  const bounces=await api.list("/broadcasts/"+broadcastId+"/recipients?type=bounced",
    z.object({id:z.string().min(1), email:z.string(),bounce_type:z.enum(["permanent","transient","undetermined"]).nullish()}));
  await syncOptOuts(sql,await api.list("/contacts",member));
  return recordReport(sql,{id:input.id,broadcastId,confirm:true,observedAt:new Date().toISOString(),
    bounces:bounces.map(r=>({target:fingerprint("email",normalize(r.email)),kind:r.bounce_type||"undetermined"}))});
}
export function planSegment(wanted:string[], all:z.infer<typeof member>[], current:z.infer<typeof member>[]) {
  const byEmail=new Map(all.map(r=>[normalize(r.email),r]));
  const inSegment=new Set(current.map(r=>normalize(r.email)));
  const exact=new Set(wanted);
  if(!exact.size || exact.size!==wanted.length) fail("Revisa los duplicados y los permisos en la selección del CRM.");
  if(wanted.some(addr=>byEmail.get(addr)?.unsubscribed)||current.some(r=>exact.has(normalize(r.email))&&r.unsubscribed))
    fail("Se detectó una baja en Resend. Revisa los permisos antes de continuar.");
  const missing=wanted.filter(addr=>!byEmail.has(addr));
  if(all.length+missing.length>1000)
    fail("El plan admite 1.000 contactos. Ya hay "+all.length+" y esta selección agrega "+missing.length+". Prepara un grupo menor o usa las tandas diarias.");
  return {
    missing,
    add: wanted.filter(addr=>byEmail.has(addr)&&!inSegment.has(addr)).map(addr=>byEmail.get(addr)!.id),
    remove:current.filter(r=>!exact.has(normalize(r.email))).map(r=>r.id),
    matched:wanted.filter(addr=>inSegment.has(addr)).length,
  };
}

export function broadcastBody(spec:Spec,segmentId:string,from:string,reply:string) {
  if(Object.values(spec).some(v=>typeof v==="string" && v.includes("{{{"))) fail("Revisa las variables del correo.");
  const placeholder="{{{contact.first_name|amigo}}}";
  const content=renderLetter(spec,placeholder,"{{{RESEND_UNSUBSCRIBE_URL}}}");
  return {
    ...content,segment_id:uuid.parse(segmentId),name:spec.title,send:false,
    from:"Gimnasio del Cerebro <"+from+">",reply_to:reply||undefined,
    preview_text:spec.preheader?.replaceAll("{{nombre}}",placeholder)||undefined,
  };
}
async function workspace(sql:DB,api:Api) {
  const segments=await api.list("/segments",segment);
  const [cached]=await sql`SELECT vault FROM crm_mail_config WHERE key='mailing-segment'`;
  if (cached) {
    const id=uuid.parse(cached.vault);
    if(!segments.some(s=>s.id===id && s.name===segmentName))
      fail("El segmento de trabajo de GDC cambió. Revisa los segmentos de Resend.");
    return id;
  }
  if(segments.length>=3||segments.some(s=>s.name===segmentName))
    fail("Se necesita un segmento disponible para Mailing. No se modificó ninguna lista anterior.");
  const id=z.object({id:uuid}).parse(await api.call("/segments","POST",{name:segmentName})).id;
  await sql`INSERT INTO crm_mail_config(key,vault) VALUES('mailing-segment',${id})`;
  return id;
}

async function verifiedTargets(sql:DB,id:string,spec:Spec) {
  const people=await audience(sql);
  const blocked=new Set<string>();
  if(spec.template===invitation.template) {
    const [table]=await sql`SELECT to_regclass('gdc_registrations') AS existing`;
    if(table.existing) for(const row of await sql`SELECT email FROM gdc_registrations WHERE event=${eventId}`)
      blocked.add(fingerprint("email",normalize(row.email)));
  }
  const eligible=new Map(review(people,{...spec,limit:undefined},blocked).recipients.map(p=>[p.id,p]));
  const pending=await sql`SELECT person,target,revision FROM crm_outbox WHERE campaign=${id} AND status='pending' ORDER BY person`;
  const ok:string[]=[];
  for (const row of pending) {
    const p=eligible.get(row.person);
    if (p&&p.revision===row.revision&&fingerprint("email",p.email)===row.target) ok.push(p.email);
  }
  if (!ok.length) fail("No quedan destinatarios habilitados. Cancela esta selección y revisa el CRM.");
  return ok;
}

// One reusable, application-owned segment. A lease prevents two workers mixing audiences.
// An uncertain send is never retried, even if the process is restarted.
export async function tickMarketing(sql:DB){
  const job=await sql.begin(async tx=>{
    await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':mailing-segment'))`;
    if ((await tx`SELECT 1 FROM crm_campaigns WHERE status='submitting' OR lease_until>now() LIMIT 1`).length) return;
    const [row]=await tx`UPDATE crm_campaigns SET lease_until=now()+interval '4 minutes'
      WHERE id=(SELECT id FROM crm_campaigns WHERE status='assembling' ORDER BY created LIMIT 1 FOR UPDATE) RETURNING *`;
    return row;
  });
  if (!job) return false;
  const id:string=job.id;
  let submitting=false;
  try {
    const spec=specSchema.parse(JSON.parse(job.spec));
    if(spec.channel!=="email"||spec.delivery!=="broadcast"||invitationExpired(spec))
      fail("El envío no está habilitado o la invitación venció.");
    const sender=await requireMail(sql);
    if(job.sender!==hash(sender.from+"/"+sender.reply)) fail("El remitente cambió. Revisa la conexión original.");
    const token=await keyFor(sql);
    if(!token)fail("Conecta Marketing en Mailing.");
    const api=marketingApi(token);
    const all=await api.list("/contacts",member);
    await syncOptOuts(sql,all);
    const wanted=await verifiedTargets(sql,id,spec);
    planSegment(wanted,all,[]);
    const sid=await workspace(sql,api);
    const current=await api.list("/segments/"+sid+"/contacts",member);
    const plan=planSegment(wanted,all,current);
    if(plan.remove.length||plan.add.length||plan.missing.length){
      const op=plan.remove.map(cid=>()=>api.call("/contacts/"+cid+"/segments/"+sid,"DELETE"))
        .concat(plan.add.map(cid=>()=>api.call("/contacts/"+cid+"/segments/"+sid,"POST")),
          plan.missing.map(email=>()=>api.call("/contacts","POST",{email,segments:[{id:sid}]})));
      const until=Date.now()+8000;
      for(const action of op.slice(0,35)){
        if(Date.now()>until)break;
        await action();
      }
      await sql`UPDATE crm_campaigns SET prepared_count=${plan.matched},lease_until=NULL,updated=now() WHERE id=${id}`;
      return true;
    }
    const last=await verifiedTargets(sql,id,spec);
    if(invitationExpired(spec)||JSON.stringify(wanted)!==JSON.stringify(last))fail("Cambió el público o terminó el plazo. Revisa la selección antes de continuar.");
    if(current.length!==last.length) fail("El segmento de Resend no coincide con la lista de GDC.");
    const content=broadcastBody(spec,sid,sender.from,sender.reply);
    const draft=z.object({id:uuid}).parse(await api.call("/broadcasts","POST",content));
    const final=await api.list("/segments/"+sid+"/contacts",member);
    const verified=planSegment(last,all,final);
    if(final.length!==last.length||verified.matched!==last.length||verified.remove.length)
      fail("El segmento cambió. El correo se dejó sin enviar.");
    if(JSON.stringify(last)!==JSON.stringify(await verifiedTargets(sql,id,spec))||invitationExpired(spec))
      fail("Cambió el público o venció la invitación durante la preparación. Verifica el listado.");
    const claimed=await sql`UPDATE crm_campaigns SET status='submitting',broadcast_id=${draft.id},
      prepared_count=${wanted.length},updated=now(),note='Verificando el envío en Resend.'
      WHERE id=${id} AND status='assembling' AND revision=${job.revision} AND lease_until>now()
      RETURNING id`;
    if(!claimed.length)return true;
    submitting=true;
    await api.call("/broadcasts/"+draft.id+"/send","POST",{});
    const targets=wanted.map(e=>fingerprint("email",e));
    await sql.begin(async tx=>{
      await tx`UPDATE crm_outbox SET status=CASE WHEN target IN ${tx(targets)} THEN 'submitted' ELSE 'skipped' END,
        updated=now() WHERE campaign=${id} AND status='pending'`;
      await tx`UPDATE crm_campaigns SET status='done',lease_until=NULL,note='',revision=revision+1,updated=now() WHERE id=${id}`;
    });
  } catch(e) {
    const reason=e instanceof DirectoryError?e.message:"No se pudo comprobar el segmento de Resend. Revisa la conexión.";
    if (submitting) {
      await sql`UPDATE crm_campaigns SET note='Resultado sin confirmar. Revisa el informe de Resend antes de volver a enviar.',
        lease_until=NULL,updated=now() WHERE id=${id} AND status='submitting'`;
    } else {
      await sql`UPDATE crm_campaigns SET status='paused',revision=revision+1,note=${reason},lease_until=NULL,updated=now()
        WHERE id=${id} AND status='assembling' AND revision=${job.revision}`;
    }
  }
  return true;
}
