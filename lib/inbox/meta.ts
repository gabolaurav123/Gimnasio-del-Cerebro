import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type postgres from "postgres";
import { clean, DirectoryError, fromForm, fromMessage, ingest, initDirectory } from "./intake.mjs";
import {block,isStop} from "../campaigns/contacts";
import { brand, database, origin } from "./site";
import { access, body, failure, json, privateHeaders, readBytes } from "./http";

type Channel = "whatsapp" | "page";
type Credentials = {
  channel:Channel; account:string; phone:string; app:string; secret:string; token:string;
  leads:boolean; messenger:boolean; instagram:boolean; ig:string; label:string;
};
type Item = Record<string,unknown>;
function object(input:unknown):Item { return input && typeof input==="object" ? input as Item : {}; }
function items(input:unknown):Item[] { return Array.isArray(input) ? input.map(object) : []; }
function channelName(value:unknown):Channel {
  if(value==="whatsapp" || value==="page")return value;
  throw new DirectoryError("Elige el canal de Meta.");
}
function numeric(value:unknown) { return typeof value==="string" && /^\d{4,32}$/.test(value) ? value : ""; }
const digest = (key:string|Buffer, content:string|Buffer) => createHmac("sha256",key).update(content).digest();
function key(channel:Channel|"mail", purpose:string) {
  const base=process.env.META_ENCRYPTION_KEY?.trim() || process.env.SESSION_SECRET?.trim();
  if(!base || base.length<32) throw new DirectoryError("Configura una clave de cifrado de 32 caracteres en el servidor.",503);
  return digest(base,brand+"/meta/v1/"+channel+"/"+purpose);
}
export function sealMail(value:Record<string,string>){return seal({...value,channel:"mail"});}
export function openMail(vault:string){return unlock("mail",vault) as Record<string,string>;}
function seal(c:Credentials|{channel:"mail"}) {
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key(c.channel,"vault"),iv);
  const ciphertext=Buffer.concat([cipher.update(JSON.stringify(c),"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString("base64");
}
function open(channel:Channel, vault:string):Credentials {return unlock(channel,vault) as Credentials;}
function unlock(channel:Channel|"mail", vault:string):unknown {
  try {
    const data=Buffer.from(vault,"base64");
    const decipher=createDecipheriv("aes-256-gcm",key(channel,"vault"),data.subarray(0,12));
    decipher.setAuthTag(data.subarray(12,28));
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
  } catch { throw new DirectoryError("La clave del servidor cambió. Vuelve a cargar las credenciales.",409); }
}
function equal(left:string,right:string) {
  const a=Buffer.from(left), b=Buffer.from(right);
  return a.length===b.length && timingSafeEqual(a,b);
}
async function graph(c:Credentials, path:string, params:Record<string,string>, post=false):Promise<Item> {
  const query=new URLSearchParams({...params,appsecret_proof:digest(c.secret,c.token).toString("hex")});
  const url="https://graph.facebook.com/v26.0/"+path;
  let response;
  try {
    response=await fetch(post ? url : url+"?"+query,{
      method:post?"POST":"GET",body:post?query:undefined,redirect:"error",signal:AbortSignal.timeout(9000),
      headers:{Authorization:"Bearer "+c.token},cache:"no-store",
    });
  } catch { throw new DirectoryError("Meta no respondió. Vuelve a intentarlo.",502); }
  const payload=object(await response.json().catch(()=>null));
  if(!response.ok || payload.error || !Object.keys(payload).length) {
    const code=Number(object(payload.error).code);
    throw new DirectoryError(code===190?"El token de Meta no es válido o caducó. Genera uno nuevo.":
      "Meta rechazó la solicitud"+(code?" ("+code+")":"")+". Revisa permisos, identificadores y secreto de la app.",422);
  }
  return payload;
}


async function business(sql:postgres.Sql){
  const [row]=await sql`SELECT * FROM crm_meta WHERE channel='whatsapp'`;
  if(!row?.verified||!row.subscribed||row.failure)throw new DirectoryError("Revisa el webhook y la suscripción en Conectar con Meta.");
  return open("whatsapp",row.vault);
}
export async function marketingTemplates(sql:postgres.Sql) {
  const c=await business(sql);
  const result=await graph(c,c.account+"/message_templates",{fields:"name,language,status,components,category",limit:"100"});
  return items(result.data).flatMap(t=>{
    if(t.status!=="APPROVED"||t.category!=="MARKETING"||typeof t.name!=="string"||typeof t.language!=="string")return [];
    const parts=items(t.components),body=parts.find(p=>p.type==="BODY");
    const text=typeof body?.text==="string"?body.text:"";
    if(!text||!/\bbaja\b/i.test(text)||text.replace("{{1}}","").includes("{{"))return [];
    for (const part of parts){
      if(part.type==="HEADER"&&part.format!=="TEXT")return [];
      if(!["BODY","HEADER","FOOTER","BUTTONS"].includes(String(part.type)))return [];
      if(part.type!=="BODY"&&JSON.stringify(part).includes("{{"))return [];
      if(part.type==="BUTTONS"&&items(part.buttons).some(b=>!["QUICK_REPLY","URL","PHONE_NUMBER"].includes(String(b.type))))return [];
    }
    const preview=parts.flatMap(p=>p.type==="BUTTONS"?items(p.buttons).map(b=>[b.text,b.url,b.phone_number].filter(Boolean).join(" · ")):[p.text]).join("\n");
    return [{name:t.name,language:t.language,text,preview,personal:text.includes("{{1}}")}];
  });
}
export async function sendTemplate(sql:postgres.Sql,number:string,name:string,t:{name:string;language:string;personal:boolean}){
  const c=await business(sql);
  const proof=digest(c.secret,c.token).toString("hex");
  const template={name:t.name,language:{code:t.language},components:t.personal?[{type:"body",parameters:[{type:"text",text:name||"amigo"}]}]:[]};
  const r=await fetch("https://graph.facebook.com/v26.0/"+c.phone+"/messages?appsecret_proof="+proof,{
    method:"POST",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json"},
    body:JSON.stringify({messaging_product:"whatsapp",to:number.replace(/^\+/,""),type:"template",template}),
    redirect:"error",signal:AbortSignal.timeout(12000)
  });
  const payload=object(await r.json().catch(()=>null));
  if(!r.ok&&r.status<500)throw new DirectoryError("Meta rechazó el envío ("+(Number(object(payload.error).code)||r.status)+"). Revisa la plantilla, los permisos y el límite de tu cuenta.",422);
  const id=clean(items(payload.messages)[0]?.id,250);
  if(!r.ok||!id)throw new Error();
  return id;
}

async function validate(c:Credentials) {
  if(!c.account || !c.app || !/^[a-zA-Z0-9_-]{16,128}$/.test(c.secret) || !/^[\x21-\x7e]{20,8192}$/.test(c.token)) throw new DirectoryError("Completa los identificadores y las dos credenciales.");
  const app=await graph(c,c.app,{fields:"id"});
  if(app.id!==c.app) throw new DirectoryError("Comprueba el identificador de aplicación.");
  if(c.channel==="whatsapp") {
    if(!c.phone) throw new DirectoryError("Falta el identificador del número de WhatsApp.");
    const phones=await graph(c,c.account+"/phone_numbers",{fields:"id,verified_name,display_phone_number",limit:"100"});
    const phone=items(phones.data).find(item=>item.id===c.phone);
    if(!phone) throw new DirectoryError("El número no figura en la cuenta de WhatsApp Business elegida.");
    c.label=clean(phone.verified_name) || clean(phone.display_phone_number) || "WhatsApp Business";
  } else {
    if(!c.leads && !c.messenger && !c.instagram)throw new DirectoryError("Elige qué quieres recibir de tu página.");
    const page=await graph(c,"me",{fields:"id,name"+(c.instagram?",instagram_business_account{id}":"")});
    if(page.id!==c.account)throw new DirectoryError("Se necesita el token de acceso de la página elegida.");
    c.ig=numeric(object(page.instagram_business_account).id);
    if(c.instagram && !c.ig)throw new DirectoryError("Vincula la cuenta profesional de Instagram a esta página y comprueba los permisos.");
    c.label=clean(page.name) || "Página";
  }
}
async function subscribe(c:Credentials) {
  const params:Record<string,string>={};
  if(c.channel==="page") {
    const current=await graph(c,c.account+"/subscribed_apps",{fields:"id,subscribed_fields",limit:"100"});
    const existing=items(current.data).find(item=>item.id===c.app)?.subscribed_fields;
    const fields=new Set<string>(Array.isArray(existing)?existing.filter(s=>typeof s==="string"):[]);
    if(c.leads) fields.add("leadgen");
    if(c.messenger || c.instagram) fields.add("messages");
    params.subscribed_fields=[...fields].join(",");
  }
  const result=await graph(c,c.account+"/subscribed_apps",params,true);
  if(result.success!==true)throw new DirectoryError("Meta no confirmó la suscripción. Revisa los permisos y vuelve a intentar.",422);
}
async function summary(sql:postgres.Sql) {
  const base=await origin();
  const rows=await sql`SELECT * FROM crm_meta`;
  return (["whatsapp","page"] as const).map(channel=>{
    const row=rows.find(r=>r.channel===channel);
    const details={channel,callback:base+"/api/webhooks/meta/"+channel,verification:key(channel,"verify").toString("hex")};
    if(!row)return details;
    let c;
    try {c=open(channel,row.vault);}catch {return {...details,locked:true};}
    return {...details,account:c.account,phone:c.phone,app:c.app,label:c.label,ig:c.ig,leads:c.leads,messenger:c.messenger,instagram:c.instagram,
      checked:row.checked,subscribed:row.subscribed,received:row.received,verified:row.verified,failure:row.failure};
  });
}
export async function settings(request:Request) {
  try {
    const {sql}=await access(request,true);
    if(request.method==="GET")return json(await summary(sql));
    const input=await body(request);
    const channel=channelName(input.channel);
    if(input.action==="remove") {
      await sql`DELETE FROM crm_meta WHERE channel=${channel}`;
    } else if(input.action==="save") {
      const c:Credentials={channel,account:numeric(input.account),phone:numeric(input.phone),app:numeric(input.app),
        token:clean(input.token,8192),secret:clean(input.secret),label:"",ig:"",
        leads:input.leads===true,messenger:input.messenger===true,instagram:input.instagram===true};
      await validate(c);
      await sql`INSERT INTO crm_meta(channel,vault) VALUES(${channel},${seal(c)})
        ON CONFLICT(channel) DO UPDATE SET vault=excluded.vault,checked=now(),verified=NULL,subscribed=NULL,received=NULL,failure=''`;
    } else {
      const [row]=await sql`SELECT * FROM crm_meta WHERE channel=${channel}`;
      if(!row)throw new DirectoryError("Guarda primero la conexión.");
      const c=open(channel,row.vault);
      if(input.action==="subscribe") {
        if(!row.verified)throw new DirectoryError("Primero verifica la URL en Meta y actualiza el estado.");
        await subscribe(c);
        await sql`UPDATE crm_meta SET subscribed=now(),failure='' WHERE channel=${channel} AND vault=${row.vault}`;
      } else if(input.action==="test") {
        await validate(c);
        await sql`UPDATE crm_meta SET checked=now(),failure='' WHERE channel=${channel} AND vault=${row.vault}`;
      } else throw new DirectoryError("Acción no válida.");
    }
    return json(await summary(sql));
  } catch(error) { return failure(error); }
}

async function deliver(sql:postgres.Sql,c:Credentials,payload:Item) {
  let count=0;
  for (const entry of items(payload.entry)) {
    if(c.channel==="whatsapp" && payload.object==="whatsapp_business_account" && entry.id===c.account) {
      for (const change of items(entry.changes)) {
        const value=object(change.value);
        if(change.field!=="messages" || object(value.metadata).phone_number_id!==c.phone)continue;
        for (const message of items(value.messages)) {
          const sender=numeric(message.from);
          const id=clean(message.id,250);
          if(!id || !sender)continue;
          const contact=items(value.contacts).find(item=>item.wa_id===sender);
          const profile=clean(object(contact?.profile).name);
          const text=clean(object(message.button).text || object(message.image).caption || object(message.document).caption || object(message.video).caption,12000);
          const response=clean(object(message.text).body||object(message.button).text||object(object(message.interactive).button_reply).title,12000);
          if(isStop(response))await block(sql,"whatsapp","+"+sender,"Baja por WhatsApp");
          const card=items(message.contacts)[0];
          const data=fromMessage(typeof object(message.text).body==="string" ? String(object(message.text).body) : text,profile,sender);
          if(card) {
            data.email=clean(items(card.emails)[0]?.email,254) || data.email;
            const phone=clean(items(card.phones)[0]?.phone);
            if(phone) {data.explicitPhone=phone;data.phone=phone;}
            data.country=clean(items(card.addresses)[0]?.country);
            data.name=data.name || clean(object(card.name).formatted_name);
          }
          await ingest(sql,{channel:"WhatsApp API",sender,event:id,data});
          count++;
        }
      }
    }
    if(c.channel!=="page")continue;
    const page=payload.object==="page" && entry.id===c.account;
    const ig=payload.object==="instagram" && c.instagram && c.ig && entry.id===c.ig;
    if(page && c.leads) for (const change of items(entry.changes)) {
      const value=object(change.value);
      const id=numeric(value.leadgen_id);
      if(change.field!=="leadgen" || !id || (value.page_id && value.page_id!==c.account))continue;
      const lead=await graph(c,id,{fields:"id,field_data"});
      if(!items(lead.field_data).length)throw new DirectoryError("Sin acceso a los datos del formulario.",502);
      await ingest(sql,{channel:"Meta Ads",record:id,data:fromForm(items(lead.field_data))});
      count++;
    }
    if((page && c.messenger) || ig) for (const item of items(entry.messaging)) {
      const message=object(item.message), sender=numeric(object(item.sender).id);
      const id=clean(message.mid,250), text=message.text;
      if(!id || !sender || message.is_echo || sender===entry.id || typeof text!=="string")continue;
      const data=fromMessage(text);
      // Do not create anonymous rows just for a greeting.
      if(!data.email && !data.phone && !data.name && !data.country && !data.notes)continue;
      await ingest(sql,{channel:ig?"Instagram":"Messenger",sender,event:id,data});
      count++;
    }
  }
  return count;
}

export async function webhook(request:Request) {
  try {
    const url=new URL(request.url);
    const channel=channelName(url.pathname.split("/").filter(Boolean).pop());
    const challenge=url.searchParams.get("hub.challenge");
    if(request.method==="GET" && (url.searchParams.get("hub.mode")!=="subscribe" || !challenge || challenge.length>256 ||
      !equal(key(channel,"verify").toString("hex"),url.searchParams.get("hub.verify_token")||""))) return json({ok:false},403);
    const signature=request.headers.get("x-hub-signature-256")||"";
    if(request.method==="POST" && !/^sha256=[a-f0-9]{64}$/.test(signature))return json({ok:false},403);
    const sql=await database();
    await initDirectory(sql);
    const [row]=await sql`SELECT vault FROM crm_meta WHERE channel=${channel}`;
    if(!row)return json({ok:false},404);
    if(request.method==="GET") {
      await sql`UPDATE crm_meta SET verified=now() WHERE channel=${channel} AND vault=${row.vault}`;
      return new Response(challenge,{headers:{...privateHeaders,"Content-Type":"text/plain"}});
    }
    const raw=await readBytes(request,3*1024*1024);
    const c=open(channel,row.vault);
    if(!equal("sha256="+digest(c.secret,raw).toString("hex"),signature))return json({ok:false},403);
    let payload;
    try { payload=object(JSON.parse(raw.toString())); }catch {return json({ok:false},400);}
    try {
      if(await deliver(sql,c,payload))await sql`UPDATE crm_meta SET received=now(),failure='' WHERE channel=${channel} AND vault=${row.vault}`;
    } catch {
      await sql`UPDATE crm_meta SET failure='No se pudo importar una notificación. Verifica la conexión y los permisos.' WHERE channel=${channel} AND vault=${row.vault}`;
      return json({ok:false},503);
    }
    return json({ok:true});
  } catch(error) {return failure(error);}
}
