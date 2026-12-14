import { FileText, ImageIcon, MessageSquareQuote, Settings2, ShieldCheck, UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { getAdminUsers, getSettings, getTestimonials } from "../../../db/repository";
import { requireAdminRole } from "../../../lib/admin-access";
import { MediaUpload, UserManager } from "../../components/AdminUI";
import { TestimonialManager } from "../../components/TestimonialManager";
import { SettingsEditor } from "../../components/SettingsEditor";
import { OpenAISettings } from "../../components/OpenAISettings";
import { getOpenAIConfiguration } from "../../../lib/openai-config";
import { contentFields, generalFields, visibleSettings } from "../../../lib/site-profile";

const sections = {
  testimonios: { eyebrow: "Experiencias publicadas", title: "Testimonios", description: "Publica testimonios escritos o en video.", icon: MessageSquareQuote },
  contenido: { eyebrow: "Página web", title: "Portada", description: "Edita los mensajes estratégicos del sitio sin alterar su estructura visual.", icon: FileText },
  media: { eyebrow: "Recursos seguros", title: "Biblioteca multimedia", description: "Sube fotografías, logos o documentos.", icon: ImageIcon },
  usuarios: { eyebrow: "Acceso y permisos", title: "Equipo y vendedores", description: "Crea una cuenta para cada persona y elige qué podrá gestionar.", icon: UsersRound },
  configuracion: { eyebrow: "Preferencias generales", title: "Configuración", description: "Datos de contacto, redes y elementos esenciales de la marca.", icon: Settings2 },
} as const;

export default async function AdminSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections[section as keyof typeof sections];
  if (!item) notFound();
  await requireAdminRole(section === "usuarios" || section === "configuracion" ? ["SUPERADMIN"] : ["SUPERADMIN", "EDITOR"]);
  const settings = section === "contenido" || section === "configuracion" ? await getSettings() : {};
  const users = section === "usuarios" ? await getAdminUsers() : [];
  const testimonials = section === "testimonios" ? await getTestimonials(true) : [];
  const openAI = section === "configuracion" ? await getOpenAIConfiguration() : { configured: false, source: "none" as const };
  const safeUsers = users.map((user) => ({ id: user.id, email: user.email, role: user.role, active: user.active, createdAt: user.createdAt }));
  return <><div className="admin-page-heading"><div><span>{item.eyebrow}</span><h1>{item.title}</h1><p>{item.description}</p></div></div>{section === "contenido" && <section className="admin-card settings-card"><div className="admin-card__heading"><div><h2>Página principal</h2><p>Textos principales y llamado final.</p></div></div><SettingsEditor settings={visibleSettings(settings, contentFields)} fields={contentFields} /></section>}{section === "configuracion" && <><section className="admin-card settings-card"><div className="admin-card__heading"><div><h2>General, WhatsApp y redes</h2><p>El número se aplicará a todos los botones de WhatsApp del sitio.</p></div></div><SettingsEditor settings={visibleSettings(settings, generalFields)} fields={generalFields} /></section><OpenAISettings initialStatus={{ configured: openAI.configured, source: openAI.source }} defaultModel={settings.openAiDefaultModel} /></>}{section === "media" && <section className="admin-card"><MediaUpload /></section>}{section === "testimonios" && <section className="admin-card admin-card--flush"><TestimonialManager testimonials={testimonials} /></section>}{section === "usuarios" && <><section className="role-grid role-grid--standalone"><div><ShieldCheck /><strong>Administración</strong><p>Acceso completo, configuración y usuarios.</p></div><div><FileText /><strong>Edición</strong><p>Blog, entrenamientos y contenido.</p></div><div><UsersRound /><strong>Ventas y seguimiento</strong><p>Contactos, citas, cobros, compradores y consulta de inventario.</p></div></section><section className="admin-card"><UserManager users={safeUsers} /></section></>}</>;
}
