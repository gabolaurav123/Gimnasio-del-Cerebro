import { DirectoryError, initDirectory } from "./intake.mjs";
import { authorize, database } from "./site";
export const privateHeaders = {"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
export function json(data:unknown,status=200) { return Response.json(data,{status,headers:privateHeaders}); }
export function failure(error:unknown) {
  if(error instanceof DirectoryError) return json({error:error.message},error.status);
  if(error instanceof Error && "status" in error && typeof error.status === "number" && [401,403].includes(error.status))
    return json({error:"Inicia sesión con una cuenta autorizada."},error.status);
  return json({error:"No se pudo acceder al servicio. Inténtalo de nuevo."},503);
}
export async function readBytes(request:Request,max=16384) {
  const reader=request.body?.getReader();
  if(!reader) throw new DirectoryError("Faltan datos.");
  const chunks:Uint8Array[]=[];
  let size=0;
  while(true) {
    const {done,value}=await reader.read();
    if(done) break;
    size+=value.byteLength;
    if(size>max) { await reader.cancel(); throw new DirectoryError("Datos demasiado grandes.",413); }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
export async function body(request:Request) {
  if(!/^application\/json\b/i.test(request.headers.get("content-type")||""))throw new DirectoryError("Formato inválido.",415);
  const raw=await readBytes(request,32768);
  try {
    const payload=JSON.parse(raw.toString()) as unknown;
    if(payload && typeof payload==="object" && !Array.isArray(payload)) return payload as Record<string,unknown>;
  } catch { throw new DirectoryError("Formato JSON inválido."); }
  throw new DirectoryError("Revisa los datos.");
}
export async function access(request:Request,owner=false) {
  const admin=await authorize(request,owner);
  const sql=await database();
  await initDirectory(sql);
  return {sql,admin};
}
