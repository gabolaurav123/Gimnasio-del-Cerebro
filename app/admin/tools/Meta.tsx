"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, ExternalLink, KeyRound, Link2, MessageCircle, RefreshCw, Unlink, UsersRound } from "lucide-react";
import { date, errorMessage, request } from "./request";
import s from "./Tools.module.css";

type Channel="whatsapp"|"page";
type State = { channel:Channel; callback:string; verification:string; locked?:boolean; account?:string; phone?:string; app?:string; label?:string; ig?:string;
  leads?:boolean; messenger?:boolean; instagram?:boolean; checked?:string; subscribed?:string; verified?:string; received?:string; failure?:string };

function CopyField({label,value}:{label:string;value:string}) {
  const [feedback,setFeedback]=useState("");
  return <label className={s.copy}>{label}<span><input value={value} readOnly onFocus={e=>e.target.select()}/><button type="button" onClick={async()=>{
    try{await navigator.clipboard.writeText(value);setFeedback("Copiado");}catch{setFeedback("Copia el campo manualmente");}
  }}><Copy/>{feedback || "Copiar"}</button></span></label>;
}

export function Meta({gym=false}:{gym?:boolean}){
  const [channel,setChannel]=useState<Channel>("whatsapp");
  const [connections,setConnections]=useState<State[]>([]);
  const [edit,setEdit]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [note,setNote]=useState("");
  const wa=channel==="whatsapp";
  const current=connections.find(c=>c.channel===channel);
  const run=useCallback(async(action="",data:Record<string,unknown>={})=>{
    setBusy(true);setError("");setNote("");
    try {
      const list=await request<State[]>("meta",action?"POST":"GET",action?{...data,channel,action}:undefined);
      setConnections(list);setEdit(false);
      setNote(action==="remove"?"Se borraron las credenciales locales. Retira la suscripción en Meta si ya no se usa.":action==="save"?"Credenciales verificadas. Continúa con el paso 3.":action==="subscribe"?"Meta confirmó la suscripción. Comprueba la llegada de un contacto.":action==="test"?"Meta confirmó el acceso a la cuenta.":"");
    } catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  },[channel]);
  useEffect(()=>{const timer=setTimeout(()=>void run(),0);return ()=>clearTimeout(timer);},[run]);
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const fields=new FormData(e.currentTarget);
    void run("save",{...Object.fromEntries(fields),leads:fields.has("leads"),messenger:fields.has("messenger"),instagram:fields.has("instagram")});
  }
  return <div className={s.tools} data-site={gym?"gym":"kiryus"}>
    <div className={s.heading}><div><small>Comunicación · Integraciones</small><h1>Conectar con Meta</h1><p>Recibe contactos en el CRM de {gym?"Gimnasio del Cerebro":"Kiryus"}. La conexión por QR de WhatsApp sigue disponible por separado.</p></div>
      <a className={s.primary} href="/admin/crm"><UsersRound/>Abrir CRM</a></div>
    <div className={s.switcher}>
      {connections.map(c=><button key={c.channel} disabled={busy} aria-pressed={channel===c.channel} onClick={()=>{if(channel!==c.channel){setChannel(c.channel);setEdit(false);setError("");setNote("");}}}>
        {c.channel==="whatsapp"?<MessageCircle/>:<Link2/>}<span>{c.channel==="whatsapp"?"WhatsApp Business":"Facebook e Instagram"}<small>{c.received?"Datos recibidos":c.subscribed?"Suscripción confirmada":c.checked?"Configuración iniciada":"Sin vincular"}</small></span></button>)}
    </div>
    <div className={s.bar}><span role="status">{busy?"Consultando…":note || current?.label || "Configuración para administradores"}</span>
      <button disabled={busy} onClick={()=>void run()}><RefreshCw/>Actualizar estado</button></div>
    {(error || current?.failure) && <p role="alert" className={s.error}>{error || current?.failure}</p>}
    {current && <div className={s.guide} key={channel}>
      <div className={s.checklist}>{(["checked","verified","subscribed","received"] as const).map((key,i)=><div key={key} data-done={!!current[key]}><span>{current[key]?<Check/>:i+1}</span><div><strong>{["Acceso validado","URL verificada","Suscripción","Último contacto"][i]}</strong><small>{date(current[key])}</small></div></div>)}</div>
      <section><h2>1. Prepara la cuenta en Meta</h2>
        <p>En <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Mis apps <ExternalLink/></a> crea o elige una aplicación empresarial para este sitio. En Configuración → Básica copia el ID y el secreto de la app. Usa una aplicación distinta para cada web si gestionan el mismo canal.</p>
        {wa?<p>Agrega WhatsApp y abre la configuración de la API. Copia el ID de la cuenta de WhatsApp Business (WABA) y el ID del número. En la configuración del negocio asigna esos recursos a un usuario del sistema y genera un token con <code>whatsapp_business_management</code> y <code>whatsapp_business_messaging</code>. El token de prueba caduca.</p>:
        <><p>Usa una página que administres y genera un token de esa página con <code>pages_manage_metadata</code>, <code>pages_show_list</code> y <code>pages_read_engagement</code>. Para anuncios, concede <code>leads_retrieval</code>, los permisos de anuncios y el acceso a clientes potenciales en el negocio.</p>
        <p>Para Messenger agrega <code>pages_messaging</code>. Para Instagram conecta la cuenta profesional a la página y habilita <code>instagram_basic</code> e <code>instagram_manage_messages</code> con Facebook Login. Activa los productos que vayas a usar.</p></>}
        <p>Antes de recibir datos reales, completa las verificaciones y la revisión de permisos que Meta pida y publica tu app.</p>
      </section>
      <section><h2>2. Valida el acceso</h2>
        {current.locked && <p className={s.error}>La clave del servidor cambió. Introduce nuevamente las credenciales.</p>}
        {current.checked && !edit?<><p><strong>{current.label}</strong> · ID {current.account}{current.phone && " · Número "+current.phone}{current.ig && " · Instagram "+current.ig}</p>
          {!wa && <p>{[current.leads && "Anuncios",current.messenger && "Messenger",current.instagram && "Instagram"].filter(Boolean).join(" · ")}</p>}
          <div className={s.actions}><button disabled={busy} onClick={()=>void run("test")}><RefreshCw/>Probar conexión</button>
          <button disabled={busy} onClick={()=>setEdit(true)}><KeyRound/>Cambiar credenciales</button>
          <button disabled={busy} onClick={()=>{if(confirm("¿Quitar las credenciales del panel? Dejarás de recibir contactos por esta API. Las fichas existentes se conservarán."))void run("remove");}}><Unlink/>Desvincular del panel</button></div></>:
        <form onSubmit={submit} autoComplete="off">
          <div className={s.form}>
            <label>ID de la aplicación<input name="app" inputMode="numeric" pattern="[0-9]{4,32}" required defaultValue={current.app}/></label>
            <label>{wa?"ID de WhatsApp Business (WABA)":"ID de la página de Facebook"}<input name="account" inputMode="numeric" pattern="[0-9]{4,32}" required defaultValue={current.account}/></label>
            {wa && <label>ID del número de teléfono<input name="phone" inputMode="numeric" pattern="[0-9]{4,32}" required defaultValue={current.phone}/></label>}
            <label>Secreto de la aplicación<input type="password" name="secret" autoComplete="new-password" required maxLength={128}/></label>
            <label>{wa?"Token de acceso":"Token de acceso de la página"}<input type="password" name="token" autoComplete="new-password" required maxLength={8192}/></label>
          </div>
          {!wa && <div className={s.checks}><label><input type="checkbox" name="leads" defaultChecked={current.leads??true}/>Formularios de anuncios</label><label><input type="checkbox" name="messenger" defaultChecked={current.messenger}/>Messenger</label><label><input type="checkbox" name="instagram" defaultChecked={current.instagram}/>Instagram</label></div>}
          <p>Las credenciales se cifran en el servidor. Si las sustituyes, vuelve a verificar la URL y a suscribir la cuenta.</p>
          <div className={s.actions}><button disabled={busy} className={s.primary}><KeyRound/>Validar y guardar</button>{edit && <button type="button" onClick={()=>setEdit(false)}>Cancelar</button>}</div>
        </form>}
      </section>
      <section><h2>3. Verifica la URL en Meta</h2>
        <p>Después de guardar, abre Webhooks en tu app. {wa?"Elige WhatsApp Business Account y activa el campo messages.":"Para anuncios y Messenger elige Page y activa leadgen o messages según corresponda. Para mensajes de Instagram elige también Instagram y activa messages usando la misma URL."} Pega estos dos valores, elige Verificar y guardar y vuelve al panel para actualizar el estado.</p>
        <CopyField label="URL de devolución de llamada" value={current.callback}/>
        <CopyField label="Token de verificación del webhook" value={current.verification}/>
        <div className={s.actions}><button disabled={busy} onClick={()=>void run()}><RefreshCw/>Actualizar estado</button></div>
      </section>
      <section><h2>4. Suscribe la cuenta y comprueba el CRM</h2>
        <p>El botón solicita a Meta que envíe los eventos de esta cuenta a la aplicación. {wa?"Prueba con un mensaje entrante desde otro número.":"Prueba con un formulario de prueba del negocio o un mensaje de otra cuenta."} Usa datos propios, por ejemplo «Me llamo Ana, mi correo es ana@example.com, vivo en Argentina». Actualiza el estado y revisa la ficha en el CRM.</p>
        <div className={s.actions}><button disabled={!current.verified || busy} className={s.primary} onClick={()=>void run("subscribe")}><Link2/>{current.subscribed?"Renovar suscripción":"Suscribir en Meta"}</button><a href="/admin/crm">Ver contactos</a></div>
        <p>Se importan nuevos contactos y datos reconocibles de mensajes entrantes. No se envían respuestas automáticas por esta integración. Para gestionar el chat por QR, abre <a href="/admin/whatsapp">WhatsApp</a>.</p>
        <div className={s.links}><a target="_blank" rel="noreferrer" href={wa?"https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/subscribed_apps/":"https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/"}>Guía oficial de Meta <ExternalLink/></a>{!wa && <a target="_blank" rel="noreferrer" href="https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram/">Webhooks de Instagram <ExternalLink/></a>}</div>
      </section>
    </div>}
  </div>;
}
