import { CheckCircle2 } from "lucide-react";
import { getMedia } from "../../lib/celebration/store";
import { Brand, Footer, Star } from "./Shell";
import { AccessTools } from "./Experience";
import s from "./event.module.css";
export async function Access({ thanks = false }: { thanks?: boolean }) {
  const { video } = await getMedia();
  return (
    <main className={s.page}>
      <div className={s.access}>
        <Brand />
        <section>
          {thanks ? <CheckCircle2 size={48} strokeWidth={1.4} /> : <Star />}
          <span className={s.kicker}>GDC Celebration 2026–2027</span>
          <h1>
            {thanks ? (
              <>
                ¡Ya sos parte de <i>nuestra celebración!</i>
              </>
            ) : (
              <>
                Juntos hacia la <i>Nueva Humanidad</i>
              </>
            )}
          </h1>
          {thanks && <p>Tu participación gratuita está confirmada.</p>}
          <AccessTools video={video} initial={new Date().getTime()} thanks={thanks} />
        </section>
        <a href="/celebration2027">Volver a la celebración</a>
      </div>
      <Footer />
    </main>
  );
}
