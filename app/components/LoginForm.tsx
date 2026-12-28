"use client";

import { AccountChoice, type Mode, NewPassword, passwordMismatch } from "./AccountChoice";
import s from "./Accounts.module.css";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { FormEvent, useState } from "react";

export function LoginForm({ initialMode = "login" }: { initialMode?: "login" | "register" }) {
  const [registering, setRegistering] = useState(initialMode === "register");
  const [mode, setMode] = useState<Mode>("automatic");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    if (passwordMismatch(form)) {
      setError("Las contraseñas no coinciden.");
      setLoading(false);
      return;
    }
    form.delete("repeat");
    const data: Record<string, FormDataEntryValue | boolean> = Object.fromEntries(form);
    if (registering) {
      data.acceptedTerms = form.get("acceptedTerms") === "on";
      data.acceptedPrivacy = form.get("acceptedPrivacy") === "on";
    }
    const endpoint = registering ? "/api/customer/auth/register" : "/api/auth/access";
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setError(payload.error || "No pudimos completar el acceso.");
        setLoading(false);
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      const payload = (await response.json()) as { destination?: string; automatic?: boolean };
      const safeNext =
        next?.startsWith("/checkout/") ||
        next === "/celebration2027/inscripcion" ||
        next === "/mi-cuenta/perfil"
          ? next
          : "";
      const destination = payload.destination === "/admin" ? safeNext || "/admin" : safeNext || "/mi-cuenta";
      window.location.assign(payload.automatic && !safeNext ? "/mi-cuenta/perfil" : destination);
    } catch {
      setError("No pudimos conectar con el servidor. Comprueba tu conexión e inténtalo nuevamente.");
      setLoading(false);
    }
  }
  return (
    <div className="access-box">
      {!registering && (
        <div className="access-heading">
          <UserRound size={19} />
          <div>
            <strong>Mi cuenta</strong>
            <span>Usá el correo de tu cuenta GDC.</span>
          </div>
        </div>
      )}
      <form className="login-form" method="post" onSubmit={submit}>
        {registering && (
          <>
            <AccountChoice mode={mode} choose={setMode} />
            <label>
              Nombre completo
              <span>
                <UserRound size={18} />
                <input type="text" name="name" autoComplete="name" minLength={2} maxLength={100} required />
              </span>
            </label>
            {mode === "personal" && (
              <div className="field-row">
                <label>
                  WhatsApp (opcional)
                  <span>
                    <input type="tel" name="phone" autoComplete="tel" />
                  </span>
                </label>
                <label>
                  País
                  <span>
                    <input type="text" name="country" autoComplete="country-name" />
                  </span>
                </label>
              </div>
            )}
          </>
        )}
        <label>
          Correo electrónico
          <span>
            <Mail size={18} />
            <input type="email" name="email" autoComplete="username" maxLength={180} required />
          </span>
        </label>
        {registering ? (
          mode === "personal" && <NewPassword />
        ) : (
          <label>
            Contraseña
            <span>
              <LockKeyhole size={18} />
              <input
                type={visible ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                minLength={8}
                required
              />
              <button
                type="button"
                onClick={() => setVisible((value) => !value)}
                aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
        )}
        {registering && (
          <div className="access-consents">
            <label className="consent">
              <input name="acceptedTerms" type="checkbox" required />
              <span>
                Acepto los{" "}
                <a href="/terminos" target="_blank">
                  Términos y condiciones
                </a>
                .
              </span>
            </label>
            <label className="consent">
              <input name="acceptedPrivacy" type="checkbox" required />
              <span>
                He leído el{" "}
                <a href="/privacidad" target="_blank">
                  Aviso de privacidad
                </a>
                .
              </span>
            </label>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button--primary" disabled={loading}>
          {loading ? (
            "Procesando…"
          ) : (
            <>
              {registering ? "Crear mi cuenta" : "Entrar a mi cuenta"}
              <ArrowRight size={18} />
            </>
          )}
        </button>
        {!registering && (
          <a className={s.forgot} href="/recuperar">
            Crear o recuperar mi contraseña
          </a>
        )}
        <button
          className="access-switch"
          type="button"
          onClick={() => {
            setVisible(false);
            setRegistering((value) => !value);
            setError("");
          }}
        >
          {registering ? "Ya tengo una cuenta" : "Crear una cuenta nueva"}
        </button>
      </form>
    </div>
  );
}
