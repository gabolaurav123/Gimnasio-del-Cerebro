export const preferenceKey = "gdc_visit_choice_v1";
export const visitorKey = "gdc_visitor";
export const sessionKey = "gdc_visit_session";
export const preferenceEvent = "gdc_visit_preference";

// Accept public paths only, without queries, fragments, emails or checkout identifiers.
export function isPublicPath(path: string) {
  return path.length <= 240 && path.startsWith("/") && /^(?:\/[a-z0-9-]+)*\/?$/i.test(path)
    && !/^\/(?:admin|api|login|ingresar|mi-cuenta|cuenta|pago|checkout|acceso|recuperar|registro|auth|dashboard|reset|password|verificar|confirmar|asistente|privado|token)(?:\/|$)/i.test(path)
    && !/[a-f0-9]{24,}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i.test(path);
}
