import { prepare } from "../../../../lib/celebration/store";
import { eventId } from "../../../../lib/celebration/event";
import { access, body, failure, json } from "../../../../lib/inbox/http";
import { DirectoryError, ingest, normalized } from "../../../../lib/inbox/intake.mjs";
import { syncWebsite } from "../../../../lib/inbox/site";

export async function GET(request:Request) {
  try {
    const {sql,admin}=await access(request);
    await prepare(sql);
    const target=new URL(request.url).searchParams.get("id") || "";
    const more=!target && await syncWebsite(sql);
    const page=Math.max(0,Math.min(Number.parseInt(new URL(request.url).searchParams.get("page")||"0",10)||0,1000));
    const rows=await sql`SELECT id,name,email,phone,country,notes,stage,channels,revision,updated,
      COALESCE((SELECT string_agg(concat_ws(' · ', NULLIF(r.account_mode,''),r.relationship,
        CASE WHEN r.remind THEN 'Avisos por WhatsApp' ELSE 'Sin avisos' END,
        CASE WHEN r.news THEN 'Novedades por correo' ELSE 'Sin novedades' END,
        NULLIF(r.source,''),NULLIF(r.medium,''),NULLIF(r.campaign,'')),' | ')
        FROM gdc_registrations r WHERE r.person=d.id AND r.event=${eventId}),'') AS celebration FROM crm_directory d
      WHERE (${!target} OR d.id=${target})
      ORDER BY created DESC,id LIMIT 501 OFFSET ${page*500}`;
    return json({rows:rows.slice(0,500),next:rows.length>500,more,admin});
  } catch(error) { return failure(error); }
}

export async function POST(request:Request) {
  try {
    const {sql}=await access(request);
    const input=await body(request);
    const id=await ingest(sql,{channel:"Manual",manual:true,data:normalized(input,true)});
    return json({id},201);
  } catch(error) { return failure(error); }
}

export async function PATCH(request:Request) {
  try {
    const {sql}=await access(request);
    const input=await body(request);
    const {id,revision,stage}=input;
    if(typeof id!=="string" || typeof revision!=="number" || typeof stage!=="string" || !["Nuevo","En seguimiento","Cliente","Cerrado"].includes(stage))
      throw new DirectoryError("Revisa la fila.");
    const row=normalized(input,true);
    const result=await sql.begin(async tx=>{
      await tx`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':people'))`;
      const [old]=await tx`SELECT * FROM crm_directory WHERE id=${id} AND revision=${revision} FOR UPDATE`;
      if(!old) throw new DirectoryError("La ficha cambió. Actualiza la tabla antes de editarla.",409);
      const number=row.phone.replace(/\D/g,"");
      const matching=await tx`SELECT id FROM crm_directory WHERE id<>${id} AND (
        (${Boolean(number && number!==old.phone.replace(/\D/g,""))} AND regexp_replace(phone,'[^0-9]','','g')=${number})
        OR (${Boolean(row.email && row.email!==old.email)} AND lower(email)=${row.email})) LIMIT 1`;
      if(matching.length) throw new DirectoryError("El correo o teléfono ya pertenece a otro contacto.",409);
      const fixed=[...new Set([...old.manual.split(","),...Object.keys(row).filter(k=>row[k as keyof typeof row]!==old[k])])].filter(Boolean).join(",");
      const [saved]=await tx`UPDATE crm_directory SET name=${row.name},email=${row.email},phone=${row.phone},country=${row.country},
        notes=${row.notes},stage=${stage},manual=${fixed},revision=revision+1,updated=now() WHERE id=${id}
        RETURNING id,name,email,phone,country,notes,stage,channels,revision,updated`;
      return saved;
    });
    return json({row:result});
  } catch(error) {return failure(error);}
}

export async function DELETE(request:Request) {
  try {
    const {sql}=await access(request,true);
    const {id,revision}=await body(request);
    if(typeof id!=="string" || typeof revision!=="number") throw new DirectoryError("Ficha inválida.");
    const deleted=await sql`DELETE FROM crm_directory WHERE id=${id} AND revision=${revision} RETURNING id`;
    if(!deleted.length) throw new DirectoryError("La ficha cambió. Actualiza la tabla.",409);
    return json({ok:true});
  } catch(error) {return failure(error);}
}
