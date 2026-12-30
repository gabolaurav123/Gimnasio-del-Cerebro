"use client";
import { AccountChoice, NewPassword, passwordMismatch, type Mode } from "../components/AccountChoice";
import { useCampaignOrigin, currentOrigin, clearOrigin } from "./origin";
import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react";
import { relationships } from "../../lib/celebration/event";
import s from "./event.module.css";

type Profile = { name: string; email: string; phone: string; country: string; needsPassword: boolean };
export function Signup({ countries, profile }: { countries: string[]; profile: Profile | null }) {
  const [mode, setMode] = useState<Mode>("automatic");
  useCampaignOrigin();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [remind, setRemind] = useState(false);
  const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    if (passwordMismatch(data)) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    data.delete("repeat");
    const params = currentOrigin();
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/celebration2027", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(18000),
        body: JSON.stringify({
          ...Object.fromEntries(data),
          accountMode: profile ? "signed" : mode,
          acceptedTerms: data.has("terms"),
          acceptedPrivacy: data.has("terms"),
          remind: data.has("remind"),
          news: data.has("news"),
          source: params.get("utm_source") || "",
          medium: params.get("utm_medium") || "",
          campaign: params.get("utm_campaign") || "",
        }),
      });
      const result = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || result?.ok !== true) {
        setError(result?.error || "No pudimos registrar tu inscripción. Probá de nuevo en un momento.");
        setSending(false);
        return;
      }
      clearOrigin();
      setSuccess(true);
      window.location.assign("/celebration2027/gracias");
    } catch {
      setError(
        "No pudimos comprobar la inscripción. Revisá tu conexión y volvé a intentarlo con el mismo correo.",
      );
      setSending(false);
    }
  }
  if (success)
    return (
      <a className={s.cta} href="/celebration2027/gracias">
        <CheckCircle2 /> Inscripción confirmada · Ver acceso
      </a>
    );
  return (
    <form onSubmit={submit} className={s.form} method="post" action="/api/celebration2027">
      <div hidden aria-hidden="true">
        <label>
          Dejar en blanco
          <input tabIndex={-1} autoComplete="off" name="website" />
        </label>
      </div>
      {profile ? (
        <div className={s.signed}>
          <CheckCircle2 size={20} />
          <div>
            Tu cuenta GDC <b>{profile.name}</b>
          </div>
          <a href="/mi-cuenta/perfil">Editar perfil</a>
        </div>
      ) : (
        <AccountChoice mode={mode} choose={setMode} login="/login?next=/celebration2027/inscripcion" />
      )}
      <div className={s.row}>
        <label>
          Nombre y apellido *
          <input
            name="name"
            defaultValue={profile?.name}
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
            placeholder="Tu nombre completo"
          />
        </label>
        <label>
          Correo electrónico *
          <input
            name="email"
            readOnly={!!profile}
            defaultValue={profile?.email}
            type="email"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="email"
            required
            maxLength={180}
            placeholder="nombre@ejemplo.com"
          />
        </label>
      </div>
      {!profile && mode === "personal" && <NewPassword />}
      <div className={s.row}>
        <label>
          País *
          <select
            name="country"
            required
            defaultValue={countries.find((c) => c.toLowerCase() === profile?.country.toLowerCase()) || ""}
            autoComplete="country-name"
          >
            <option value="" disabled>
              Seleccioná tu país
            </option>
            {countries.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          WhatsApp {remind ? "*" : "(opcional)"}
          <input
            type="tel"
            name="phone"
            defaultValue={profile?.phone}
            autoComplete="tel"
            required={remind}
            maxLength={30}
            placeholder="+ código y número"
          />
        </label>
      </div>
      <label>
        ¿Cuál es tu relación con el Gimnasio del Cerebro? *
        <select name="relationship" defaultValue="" required>
          <option value="" disabled>
            Seleccioná una opción
          </option>
          {relationships.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label className={s.check}>
        <input type="checkbox" name="remind" checked={remind} onChange={(e) => setRemind(e.target.checked)} />{" "}
        Quiero recibir recordatorios de este evento por WhatsApp.
      </label>
      <label className={s.check}>
        <input type="checkbox" name="news" /> Quiero recibir por correo novedades y entrenamientos del GDC 2027.
      </label>
      {!profile && (
        <label className={s.check}>
          <input type="checkbox" required name="terms" />
          <span>
            Acepto los{" "}
            <a href="/terminos" target="_blank" rel="noreferrer">
              términos
            </a>{" "}
            y leí el{" "}
            <a href="/privacidad" target="_blank" rel="noreferrer">
              aviso de privacidad
            </a>
            . *
          </span>
        </label>
      )}
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <button className={s.cta} disabled={sending}>
        {sending ? (
          <>
            <LoaderCircle /> Confirmando…
          </>
        ) : (
          <>
            Confirmar mi participación gratis <ArrowRight size={20} />
          </>
        )}
      </button>
      <small>
        <LockKeyhole size={13} />{" "}
        {profile
          ? "Revisá tu correo antes de confirmar. Vas a ver el acceso en el siguiente paso."
          : "Verificá que tu correo esté bien escrito. Si ya tenés cuenta, tu contraseña se conserva."}
      </small>
    </form>
  );
}
