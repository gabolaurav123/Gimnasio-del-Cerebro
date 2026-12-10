import { ArrowLeft, ArrowRight, CalendarDays, Download, Share2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPost, getPosts, getSettings } from "../../../../db/repository";
import { whatsappUrl } from "../../../../lib/whatsapp";
import { getSiteOrigin } from "../../../../lib/site-url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [post, origin] = await Promise.all([getPost(slug), getSiteOrigin()]);
  if (!post) notFound();
  const url = `${origin}/blog/${encodeURIComponent(post.slug)}`;
  const images = [{ url: new URL(post.image || "/og.png", origin).href, alt: post.image ? post.title : "Gimnasio del Cerebro" }];
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: url },
    authors: post.author ? [{ name: post.author }] : undefined,
    openGraph: {
      type: "article", title: post.title, description: post.excerpt, url, images,
      publishedTime: post.publishedAt || undefined,
      authors: post.author ? [post.author] : undefined,
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt, images: images.map((item) => item.url) },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [post, all, settings] = await Promise.all([getPost(slug), getPosts(), getSettings()]);
  if (!post) notFound();
  const related = all.filter((item) => item.slug !== slug).slice(0, 2);
  const date = post.publishedAt ? new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${post.publishedAt}T12:00:00`)) : "";
  return <article className="article"><header className="article__header"><div className="shell article__header-inner"><a className="back-link" href="/blog"><ArrowLeft size={16} />Volver al blog</a><span className="article__category">{post.category}</span><h1>{post.title}</h1><div className="article__meta"><span><CalendarDays size={17} />{date}</span><span><Share2 size={17} />Lectura para compartir</span>{post.author && <span>Por {post.author}</span>}</div></div></header>{post.image && <div className="shell article__cover"><img src={post.image} alt={`Imagen principal de ${post.title}`} width={1200} height={680} /></div>}<div className="shell article__layout"><aside><span>En este artículo</span><p>{post.excerpt}</p>{post.attachmentUrl && <a className="button button--outline" href={post.attachmentUrl} target="_blank" rel="noreferrer"><Download size={17} />Descargar PDF</a>}</aside><div className="article__content"><p className="article__lead">{post.excerpt}</p>{post.content.split("\n").filter(Boolean).map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 30)}`}>{paragraph}</p>)}<div className="article__note"><strong>Nota editorial</strong><p>Este contenido no sustituye orientación médica, psicológica o profesional.</p></div></div></div><section className="article__related"><div className="shell"><h2>Seguir leyendo</h2><div>{related.map((item) => <a href={`/blog/${item.slug}`} key={item.id}><span>{item.category}</span><strong>{item.title}</strong><ArrowRight /></a>)}</div><a className="button button--primary" href={whatsappUrl("Hola, leí un artículo de Gimnasio del Cerebro y quisiera conocer sus entrenamientos.", settings.whatsapp)} target="_blank" rel="noreferrer">Conocer los entrenamientos</a></div></section></article>;
}
