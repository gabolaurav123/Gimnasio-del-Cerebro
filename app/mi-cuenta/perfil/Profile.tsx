"use client";
import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { NewPassword, passwordMismatch } from "../../components/AccountChoice";
import s from "../../components/Accounts.module.css";

export function Profile({
  initial,
  event,
}: {
  initial: { name: string; email: string; country: string; phone: string; needsPassword: boolean };
  event: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [email, setEmail] = useState(initial.email);
  const [saved, setSaved] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setError("");
    if (passwordMismatch(data)) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    data.delete("repeat");
    setBusy(true);
    try {
      const res = await fetch("/api/customer/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data)),
      });
      const result = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || result.ok !== true) {
        setError(result.error || "No se pudieron guardar los cambios.");
        return;
      }
      setSaved(true);
    } catch {
      setError("No pudimos comprobar los cambios. Revisá tu conexión y volvé a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  const next = event ? "/celebration2027/gracias" : "/mi-cuenta";
  return (
    <div className={s.profile}>
      <a className={s.back} href={next}>
        <ArrowLeft size={17} />
        {event ? "Volver al evento" : "Mi cuenta"}
      </a>
      {saved ? (
        <div role="status">
          <CheckCircle2 size={32} />
          <h1>Perfil actualizado</h1>
          <p>
            Tu correo de acceso es <strong>{email.trim().toLowerCase()}</strong>.
          </p>
          <div className={s.actions}>
            <a href={next}>{event ? "Ver mi acceso al evento" : "Ir a mi cuenta"} →</a>
            <a href="/mi-cuenta/perfil">Volver a editar</a>
          </div>
        </div>
      ) : (
        <>
          <h1>{initial.needsPassword ? "Completá tu cuenta" : "Datos y contraseña"}</h1>
          <p className={s.note}>
            {initial.needsPassword
              ? "Tu cuenta automática ya está abierta en este dispositivo. Elegí una contraseña antes de salir para poder volver a entrar con tu correo."
              : "Revisá tus datos. Si querés conservar tu contraseña, dejá los campos de contraseña nueva en blanco."}
          </p>
          <form method="post" onSubmit={submit}>
            <div className={s.fields}>
              <label>
                Nombre y apellido *
                <input
                  defaultValue={initial.name}
                  name="name"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                />
              </label>
              <label>
                Correo de acceso *
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  name="email"
                  required
                  type="email"
                  maxLength={180}
                  autoComplete="email"
                />
              </label>
              <label>
                País
                <input
                  defaultValue={initial.country}
                  name="country"
                  maxLength={70}
                  autoComplete="country-name"
                />
              </label>
              <label>
                WhatsApp
                <input
                  type="tel"
                  defaultValue={initial.phone}
                  name="phone"
                  maxLength={40}
                  autoComplete="tel"
                  placeholder="+ código de país y número"
                />
              </label>
            </div>
            {email.trim().toLowerCase() !== initial.email && (
              <div className={s.notice}>
                Este cambio se aplica a tu cuenta. Las inscripciones previas y sus avisos conservan el correo
                original.
              </div>
            )}
            <h2>{initial.needsPassword ? "Elegí tu contraseña" : "Seguridad"}</h2>
            {!initial.needsPassword && (
              <label>
                Contraseña actual
                <input
                  type="password"
                  name="currentPassword"
                  autoComplete="current-password"
                  placeholder="Para cambiar tu correo o contraseña"
                />
              </label>
            )}
            <NewPassword required={initial.needsPassword} />
            {error && (
              <div className={s.alert} role="alert">
                {error}
              </div>
            )}
            <div className={s.actions}>
              <button className={s.primary} disabled={busy}>
                {busy ? "Guardando…" : "Guardar cambios"}
              </button>
              <a href={next}>Volver</a>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
