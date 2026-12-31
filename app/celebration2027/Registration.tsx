import { CalendarDays, ArrowLeft, ArrowUpRight } from "lucide-react";
import { countries } from "../../lib/celebration/store";
import { currentProfile } from "../../lib/customer-onboarding";
import { Brand, YouTube } from "./Shell";
import { RegistrationGate } from "./Experience";
import { Signup } from "./Signup";
import s from "./event.module.css";
export async function Registration({ now, direct = false }: { now: number; direct?: boolean }) {
  const profile = await currentProfile();
  const Heading = direct ? "h1" : "h2";
  return (
    <section id="inscripcion" className={s.register + " " + (direct ? s.direct : "")}>
      {direct && (
        <div className={s.mini}>
          <Brand />
          <a href="/celebration2027">
            <ArrowLeft size={16} />
            Ver evento
          </a>
        </div>
      )}
      <div className={s.wrap}>
        <RegistrationGate initial={now}>
          <div className={s.intro}>
            <span className={s.kicker}>GDC Celebration 2026–2027</span>
            <Heading>
              Inscripción <i>gratuita</i>
            </Heading>
            <p>
              Confirmá tu participación para ver los enlaces de YouTube y Zoom en pantalla y recibirlos por correo.
              {" "}Si te inscribís con tiempo, también te avisaremos por correo una hora antes y al empezar.
            </p>
            <div className={s.details}>
              <span>
                <CalendarDays />
                30 de diciembre de 2026
              </span>
              <span>
                <YouTube />
                En vivo por YouTube · 2 horas
              </span>
              <span>12:00 Colombia · 14:00 Argentina</span>
            </div>
            <a className={s.returnAccess} href="/celebration2027/acceso">
              ¿Ya te inscribiste? Ver o recuperar los enlaces <ArrowUpRight size={16} />
            </a>
            {!direct && (
              <a className={s.formLink} href="/celebration2027/inscripcion">
                Abrir solo el formulario <ArrowUpRight size={15} />
              </a>
            )}
          </div>
          <Signup countries={countries} profile={profile} />
        </RegistrationGate>
      </div>
    </section>
  );
}
