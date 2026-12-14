"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isPublicPath, preferenceEvent, preferenceKey, sessionKey, visitorKey } from "../../lib/visitor-privacy";

const expiry = 90 * 86_400_000;
const idleTime = 30 * 60_000;

function blocked() {
  return navigator.doNotTrack === "1" || Boolean((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl);
}

function preference() {
  if (blocked()) return "off";
  try {
    const value = JSON.parse(localStorage.getItem(preferenceKey) || "null");
    if (value?.until > Date.now() && (value.mode === "on" || value.mode === "off")) return value.mode as string;
  } catch { return "off"; }
  return "";
}

function choose(mode: string) {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify({ mode, until: Date.now() + expiry }));
    if (mode === "off") {
      localStorage.removeItem(sessionKey);
      document.cookie = visitorKey + "=; Path=/; Max-Age=0; SameSite=Lax";
    }
  } catch { return; }
  window.dispatchEvent(new Event(preferenceEvent));
}

function sourceDomain() {
  try {
    const url = new URL(document.referrer);
    return url.hostname === location.hostname || !/^https?:$/.test(url.protocol) ? "" : url.hostname;
  } catch { return ""; }
}

function track(path: string) {
  if (preference() !== "on" || !isPublicPath(path) || new URLSearchParams(location.search).has("vista")) return;
  try {
    if (!document.cookie.split(";").some(item => item.trim().startsWith(visitorKey + "="))) {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = visitorKey + "=" + crypto.randomUUID() + "; Path=/; SameSite=Lax; Max-Age=7776000" + secure;
    }
    const now = Date.now();
    const old = JSON.parse(localStorage.getItem(sessionKey) || "null");
    const current = old?.last && now - old.last < idleTime
      ? { ...old, last: now }
      : { session: crypto.randomUUID(), last: now, source: sourceDomain() };
    localStorage.setItem(sessionKey, JSON.stringify(current));
    void fetch("/api/visitas", {
      method: "POST", keepalive: true, credentials: "same-origin", referrerPolicy: "origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: true, event: crypto.randomUUID(), path, source: current.source, session: current.session }),
    }).catch(() => undefined);
  } catch { /* Private browsing can restrict storage. Navigation still works. */ }
}

export function VisitTracker() {
  const path = usePathname();
  const last = useRef("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    function update() {
      const choice = preference();
      const eligible = isPublicPath(path) && !new URLSearchParams(location.search).has("vista");
      setPending(!choice && eligible);
      if (choice !== "on" || !eligible) {
        last.current = "";
        return;
      }
      if (last.current !== path) {
        last.current = path;
        track(path);
      }
    }
    function changed(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) update();
    }
    const frame = requestAnimationFrame(update);
    window.addEventListener(preferenceEvent, update);
    window.addEventListener("storage", changed);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(preferenceEvent, update);
      window.removeEventListener("storage", changed);
    };
  }, [path]);
  if (!pending || !isPublicPath(path) || path === "/privacidad" || path === "/cookies") return null;
  return <aside className="visit-choice" aria-label="Preferencias de privacidad">
    <p>¿Nos permites medir las visitas para mejorar la web? <a href="/privacidad#medicion">Cómo funciona</a></p>
    <div>
      <button type="button" onClick={() => choose("off")}>Solo esenciales</button>
      <button type="button" onClick={() => choose("on")}>Permitir estadísticas</button>
    </div>
  </aside>;
}

export function VisitPreference() {
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const sync = () => setStatus(blocked() ? "blocked" : preference());
    const frame = requestAnimationFrame(sync);
    window.addEventListener(preferenceEvent, sync);
    return () => { cancelAnimationFrame(frame); window.removeEventListener(preferenceEvent, sync); };
  }, []);
  async function remove() {
    setNotice("Eliminando el recorrido…");
    try {
      const result = await fetch("/api/visitas", { method: "DELETE", credentials: "same-origin", referrerPolicy: "origin" });
      if (!result.ok) throw new Error();
      choose("off");
      setNotice("Se eliminó el recorrido asociado a este navegador.");
    } catch { setNotice("No pudimos eliminar el recorrido. Puedes volver a intentarlo."); }
  }
  return <section id="medicion" className="visit-settings">
    <h2>Estadísticas de visitas</h2>
    <p>Con tu permiso, usamos una cookie aleatoria y almacenamiento local para reconocer este navegador. Medimos las páginas públicas que visitas, la fecha, el sitio de origen, el tipo de dispositivo y la ubicación aproximada. La sesión se renueva tras 30 minutos de inactividad.</p>
    <p>Al navegar con una cuenta de cliente, se indica que la visita corresponde a una sesión registrada. Se omiten el nombre y el correo en las estadísticas. El equipo administrador puede ver el recorrido durante 90 días. Estimamos el país en el servidor con <a href="https://db-ip.com/" target="_blank" rel="noopener noreferrer">DB-IP</a>. La dirección IP se descarta tras la consulta. Puedes retirar tu permiso cuando quieras.</p>
    {status === "blocked" ? <p>Respetamos la señal de privacidad de tu navegador. Las estadísticas están desactivadas.</p> : <>
      <p>{status === "on" ? "Estadísticas activadas." : "Estadísticas desactivadas."}</p>
      <div>
        {status !== "on" && <button type="button" onClick={() => { setNotice(""); choose("on"); }}>Permitir estadísticas</button>}
        {status === "on" && <button type="button" onClick={() => { setNotice(""); choose("off"); }}>Desactivar estadísticas</button>}
        {!status && <button type="button" onClick={() => choose("off")}>Solo esenciales</button>}
        {status === "on" && <button type="button" onClick={() => void remove()}>Eliminar recorrido y desactivar</button>}
      </div>
    </>}
    <p role="status">{notice}</p>
  </section>;
}
