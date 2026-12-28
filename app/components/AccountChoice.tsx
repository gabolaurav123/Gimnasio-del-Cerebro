"use client";

import { Sparkles, KeyRound, Check } from "lucide-react";
import s from "./Accounts.module.css";

export type Mode = "automatic" | "personal";
export function AccountChoice({
  mode,
  choose,
  login,
}: {
  mode: Mode;
  choose: (mode: Mode) => void;
  login?: string;
}) {
  return (
    <div className={s.choice}>
      <div className={s.choiceHead}>
        <strong>Creá tu cuenta GDC</strong>
        {login && <a href={login}>Ya tengo cuenta</a>}
      </div>
      <div className={s.modes} role="group" aria-label="Tipo de cuenta">
        {(
          [
            ["automatic", "Automática", "Sin contraseña ahora", Sparkles],
            ["personal", "Personalizada", "Elegí tu contraseña", KeyRound],
          ] as const
        ).map(([value, title, description, Icon]) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => choose(value)}>
            <Icon size={18} aria-hidden="true" />
            {mode === value && <Check className={s.tick} size={16} aria-hidden="true" />}
            <b>{title}</b>
            <small>{description}</small>
          </button>
        ))}
      </div>
      <input type="hidden" name="accountMode" value={mode} />
      <div className={s.note} aria-live="polite">
        {mode === "automatic"
          ? "Con tu correo abrimos tu cuenta al confirmar. Después podés crear la contraseña y completar tu perfil."
          : "Elegí una contraseña para entrar desde cualquier dispositivo con tu correo."}
      </div>
    </div>
  );
}
export function NewPassword({ required = true }: { required?: boolean }) {
  return (
    <div className={s.password}>
      <label>
        {required ? "Contraseña *" : "Nueva contraseña (opcional)"}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required={required}
          minLength={10}
          maxLength={72}
          placeholder="Mínimo 10 caracteres"
        />
      </label>
      <label>
        Repetí la contraseña{required ? " *" : ""}
        <input
          name="repeat"
          type="password"
          autoComplete="new-password"
          required={required}
          minLength={10}
          maxLength={72}
          placeholder="Confirmá tu contraseña"
        />
      </label>
      <div className={s.note}>Usá al menos 10 caracteres con mayúscula, minúscula y número.</div>
    </div>
  );
}
export function passwordMismatch(form: FormData) {
  return form.has("repeat") && form.get("password") !== form.get("repeat");
}
