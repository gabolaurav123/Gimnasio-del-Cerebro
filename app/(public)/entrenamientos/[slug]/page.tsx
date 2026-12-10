import { ArrowLeft, ArrowRight, CheckCircle2, Download, MessageCircle, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings, getTraining, getTrainings } from "../../../../db/repository";
import { whatsappUrl } from "../../../../lib/whatsapp";
import { hasOnlineCheckout } from "../../../../lib/checkout-availability";
import { getSiteOrigin } from "../../../../lib/site-url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [training, origin] = await Promise.all([getTraining(slug), getSiteOrigin()]);
  if (!training || training.status !== "PUBLISHED") notFound();
  const url = `${origin}/entrenamientos/${encodeURIComponent(training.slug)}`;
  const image = training.heroImage || training.logo || "/og.png";
  const images = [{ url: new URL(image, origin).href, alt: training.name }];
  return {
    title: training.name,
    description: training.shortDescription,
    alternates: { canonical: url },
    openGraph: { type: "website", title: training.name, description: training.shortDescription, url, images },
    twitter: { card: "summary_large_image", title: training.name, description: training.shortDescription, images: images.map((item) => item.url) },
  };
}

export default async function TrainingDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [training, all, settings] = await Promise.all([getTraining(slug), getTrainings(), getSettings()]);
  if (!training || training.status !== "PUBLISHED") notFound();
  const related = all.filter((item) => item.slug !== slug).slice(0, 3);
  const checkoutAvailable = hasOnlineCheckout(training);
  return <>
    <section className="training-detail-hero"><div className="shell training-detail-hero__grid"><div><a className="back-link" href="/entrenamientos"><ArrowLeft size={16} />Todos los entrenamientos</a><span className="program-feature__acronym">{training.acronym}</span><h1>{training.name}</h1><p>{training.shortDescription}</p><div className="button-row">{checkoutAvailable && <a className="button button--light" href={`/checkout/entrenamiento/${training.slug}`}><ShoppingBag size={18} />Adquirir entrenamiento</a>}<a className={checkoutAvailable ? "button button--ghost-light" : "button button--light"} href={whatsappUrl(`Hola, quisiera recibir más información sobre ${training.name}.`, settings.whatsapp)} target="_blank" rel="noreferrer"><MessageCircle size={18} />{checkoutAvailable ? "Consultar" : "Consultar disponibilidad"}</a>{training.resourceUrl && <a className="button button--ghost-light" href={training.resourceUrl} target="_blank" rel="noreferrer"><Download size={18} />Descargar material</a>}</div></div><div className={`training-detail-hero__logo ${training.heroImage ? "training-detail-hero__logo--cover" : ""}`}><img src={training.heroImage || training.logo} alt={`Imagen de ${training.name}`} width={720} height={720} /></div></div></section>
    <section className="detail-body"><div className="shell detail-body__grid"><div><span className="detail-index">El entrenamiento</span><h2>Un espacio para comprender y llevar el aprendizaje a la práctica.</h2></div><div><p>{training.fullDescription}</p><ul className="clean-list"><li><CheckCircle2 />Contenido organizado a partir de la propuesta actual.</li><li><CheckCircle2 />Orientación por WhatsApp antes de elegir.</li><li><CheckCircle2 />Información clara, sin afirmaciones clínicas añadidas.</li></ul></div></div></section>
    <section className="related-section"><div className="shell"><div className="section-heading section-heading--split"><h2>Otros entrenamientos</h2><a className="text-link" href="/entrenamientos">Ver todos <ArrowRight size={16} /></a></div><div className="related-grid">{related.map((item) => <a href={`/entrenamientos/${item.slug}`} key={item.id}><img className={item.heroImage ? "related-grid__cover" : ""} src={item.heroImage || item.logo} alt={`Imagen de ${item.name}`} width={220} height={220} loading="lazy" /><span><strong>{item.acronym}</strong>{item.name}</span><ArrowRight /></a>)}</div></div></section>
  </>;
}
