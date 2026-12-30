import { currentProfile } from "../../lib/customer-onboarding";
import { mailStatus } from "../../lib/campaigns/email";
import { database } from "../../lib/inbox/site";
import { CheckCircle2 } from "lucide-react";
import { cookies } from "next/headers";
import { getMedia, participantMeeting } from "../../lib/celebration/store";
import { Brand, Footer, Star } from "./Shell";
import { AccessTools } from "./Experience";
import { end } from "../../lib/celebration/event";
import s from "./event.module.css";
export async function Access({ thanks = false }: { thanks?: boolean }) {
  const now = new Date().getTime();
  const { video } = await getMedia();
  const profile = await currentProfile();
  const receipt = (await cookies()).get("gdc_ce_receipt")?.value || "";
  const zoom = (profile || receipt)
    ? await database().then(sql => participantMeeting(sql, profile?.email || "", receipt, now)).catch(() => "")
    : "";
  const confirmed = thanks && !!zoom;
  const mailReady =
    confirmed &&
    (await database()
      .then(mailStatus)
      .then((s) => s.ready)
      .catch(() => false));
  return (
    <main className={s.page}>
      <div className={s.access}>
        <Brand />
        <section>
          {confirmed ? <CheckCircle2 size={48} strokeWidth={1.4} /> : <Star />}
          <span className={s.kicker}>GDC Celebration 2026–2027</span>
          <h1>
            {confirmed ? (
              <>
                ¡Ya sos parte de <i>nuestra celebración!</i>
              </>
            ) : (
              <>
                Juntos hacia la <i>Nueva Humanidad</i>
              </>
            )}
          </h1>
          {confirmed && <p>Tu participación gratuita está confirmada. Guardá tus accesos ahora.</p>}
          {thanks && !confirmed && now < end && <p>Para ver tu acceso personal a Zoom, iniciá sesión o pedí los enlaces con el correo de tu inscripción.</p>}
          <AccessTools video={video} zoom={zoom} initial={now} thanks={confirmed} />
          {confirmed && (
            <div className={s.next}>
              {profile ? (
                <>
                  <strong>
                    {profile.needsPassword ? "Tu cuenta ya está creada" : "Tu cuenta está activa"}
                  </strong>
                  <p>
                    {profile.needsPassword
                      ? "Antes de cerrar la sesión, elegí tu contraseña para volver a entrar. También podés revisar tu correo, país y teléfono."
                      : "Podés actualizar tus datos y tu contraseña en Mi cuenta."}
                  </p>
                  <a href="/mi-cuenta/perfil?from=celebration">
                    {profile.needsPassword ? "Crear mi contraseña" : "Revisar mi perfil"} →
                  </a>
                </>
              ) : (
                <>
                  <strong>¿Ya tenés cuenta GDC?</strong>
                  <p>Tu contraseña se conserva. Ingresá para revisar tus datos.</p>
                  <a href="/login?next=/mi-cuenta/perfil">Entrar a mi cuenta →</a>
                </>
              )}
              <small>
                {mailReady
                  ? "La confirmación se procesa por correo. Revisá también tu carpeta de spam."
                  : "El envío de correos está pendiente de activación. Guardá el acceso al evento desde esta página."}
              </small>
            </div>
          )}
        </section>
        <a href="/celebration2027">Volver a la celebración</a>
      </div>
      <Footer />
    </main>
  );
}
