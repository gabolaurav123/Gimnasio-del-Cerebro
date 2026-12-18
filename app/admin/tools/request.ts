export async function request<T>(path:string,method="GET",data?:unknown):Promise<T> {
  const response=await fetch("/api/admin/"+path,{method,cache:"no-store",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
  const payload=await response.json().catch(()=>null);
  if(!response.ok || !payload)throw new Error((payload as {error?:string}|null)?.error || "No se pudo completar la operación.");
  return payload as T;
}
export const errorMessage=(error:unknown)=>error instanceof Error ? error.message : "Inténtalo de nuevo.";
export const date=(value?:string)=>value ? new Date(value).toLocaleString("es-AR",{dateStyle:"short",timeStyle:"short"}) : "Pendiente";
