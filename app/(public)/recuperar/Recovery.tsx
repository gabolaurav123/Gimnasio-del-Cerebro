"use client";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { NewPassword, passwordMismatch } from "../../components/AccountChoice";
import s from "../../components/Accounts.module.css";

export default function Recovery() {
  const [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setToken(location.hash.slice(1)));
    return () => cancelAnimationFrame(id);
  }, []);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    if (passwordMismatch(data)) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const result = await fetch("/api/customer/auth/recovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(token ? { token, password: data.get("password") } : { email: data.get("email") }),
      });
      const payload = (await result.json()) as { ok?: boolean; error?: string };
      if (result.ok && payload.ok) {
        setDone(true);
        if (token) history.replaceState(null, "", "/recuperar");
      } else setError(payload.error || "Intentalo de nuevo.");
    } catch {
      setError("Comprobá tu conexión y volvé a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.recovery}>
      <KeyRound size={29} />
      <h1>{token ? "Elegí una contraseña" : "Recuperá tu cuenta"}</h1>
      {done ? (
        <p className={s.ok} role="status">
          {token
            ? "Guardamos tu contraseña. Ya podés entrar con tu correo."
            : "Si hay una cuenta para ese correo, recibirás un enlace para elegir una contraseña. Revisá también el correo no deseado."}
        </p>
      ) : (
        <form onSubmit={send} method="post">
          {token ? (
            <NewPassword />
          ) : (
            <>
              <div className={s.note}>
                Escribí el correo de tu cuenta automática o personalizada para solicitar un enlace de un solo
                uso.
              </div>
              <label>
                Correo electrónico
                <input type="email" name="email" autoComplete="email" required maxLength={180} />
              </label>
            </>
          )}
          {error && (
            <div role="alert" className={s.alert}>
              {error}
            </div>
          )}
          <button className={s.primary} disabled={busy}>
            {busy ? "Procesando…" : token ? "Guardar contraseña" : "Solicitar enlace"}
          </button>
        </form>
      )}
      <div className={s.actions}>
        <a href="/login">Ingresar a mi cuenta</a>
        {token && !done && <a href="/recuperar">Pedir otro enlace</a>}
        <a href="/contacto">Contacto</a>
      </div>
    </section>
  );
}
