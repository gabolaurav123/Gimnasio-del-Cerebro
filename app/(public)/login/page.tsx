import Image from "next/image";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { isAdmin } from "../../../lib/auth";
import { getCustomerSession } from "../../../lib/customer-auth";
import { LoginForm } from "../../components/LoginForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Acceso a tu cuenta",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string }>;
}) {
  const query = await searchParams;
  const next =
    query.next?.startsWith("/checkout/") ||
    query.next === "/celebration2027/inscripcion" ||
    query.next === "/mi-cuenta/perfil"
      ? query.next
      : "";
  if (await isAdmin()) redirect(next?.startsWith("/checkout/") ? next : "/admin");
  if (await getCustomerSession()) redirect(next || "/mi-cuenta");
  return (
    <section className="login-page">
      <div className="login-panel">
        <div className="login-panel__top">
          <div className="login-panel__brand">
            <Image src="/logos/gdc-full-v2.jpg" alt="Gimnasio del Cerebro" width={110} height={110} />
            <span>Acceso seguro</span>
          </div>
          <a className="login-back" href={next === "/mi-cuenta/perfil" ? "/" : next || "/"}>
            <ArrowLeft size={17} />
            {next?.startsWith("/celebration")
              ? "Volver al evento"
              : next?.startsWith("/checkout/")
                ? "Volver a la adquisición"
                : "Volver al inicio"}
          </a>
        </div>
        <div className="login-panel__content">
          <span className="login-kicker">Tu espacio de aprendizaje</span>
          <h1>{query.mode === "register" ? "Creá tu cuenta." : "Bienvenido."}</h1>
          <p>
            {next?.startsWith("/celebration")
              ? "Al ingresar, volverás al formulario de GDC Celebration con tus datos."
              : next?.startsWith("/checkout/")
                ? "Tu selección está guardada. Al terminar volverás automáticamente al mismo producto."
                : query.mode === "register"
                  ? "Empezá solo con tu nombre y correo o configurá tu contraseña ahora."
                  : "Ingresá a tus programas, recursos y asistentes personalizados."}
          </p>
          <LoginForm initialMode={query.mode === "register" ? "register" : "login"} />
        </div>
        <small>Las credenciales y sesiones se transmiten de forma segura.</small>
      </div>
      <div className="login-visual">
        <Image src="/images/hero-neuroscience-human-desktop-v2.png" alt="" fill sizes="50vw" />
        <div>
          <span>Gimnasio del Cerebro</span>
          <blockquote>“Comprender cómo aprendemos abre nuevas posibilidades.”</blockquote>
        </div>
      </div>
    </section>
  );
}
