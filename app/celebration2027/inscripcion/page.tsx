import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { base, end, title } from "../../../lib/celebration/event";
import { Registration } from "../Registration";
import s from "../event.module.css";
export const dynamic = "force-dynamic";
const description =
  "Inscribite gratis para celebrar con la Dra. Marisa Cardozo y amigos. 30 de diciembre de 2026, en vivo por YouTube.";
const url = base + "/inscripcion";
export const metadata: Metadata = {
  title: "Inscripción gratuita · " + title,
  description,
  alternates: { canonical: url },
  openGraph: {
    url,
    title: title + " · Inscripción gratuita",
    description,
    images: [{ url: new URL("/celebration/celebration-2027.jpg", base).href, width: 1200, height: 630 }],
  },
};
export default function RegistrationPage() {
  const now = new Date().getTime();
  if (now >= end) redirect("/celebration2027");
  return (
    <main className={s.page}>
      <Registration now={now} direct />
    </main>
  );
}
