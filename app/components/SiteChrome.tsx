"use client";

import { SocialIcon } from "./SocialIcon";
import { SocialLinks } from "./SocialLinks";
import type { SocialProfiles } from "../../lib/site-profile";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bell, BrainCircuit, CalendarDays, ChevronDown, Menu, MessageCircle, Tag, X, Zap } from "lucide-react";
import { formatWhatsAppNumber, whatsappUrl } from "../../lib/whatsapp";
import { useWhatsAppNumber } from "./WhatsAppContext";
import type { Associate, PublicNotification } from "../../db/repository";

type NavItem = { href: string; label: string; featured?: boolean; children?: { href: string; label: string }[] };
const nav: NavItem[] = [
  { href: "/", label: "Inicio" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/entrenamientos", label: "Entrenamientos", children: [{ href: "/entrenamientos/programas", label: "Programas" }, { href: "/entrenamientos/cursos", label: "Cursos" }, { href: "/entrenamientos/neuroretos", label: "Neuroretos" }, { href: "/entrenamientos/talleres", label: "Talleres" }, { href: "/eventos", label: "Eventos" }] },
  { href: "/productos", label: "Productos" },
  { href: "/blog", label: "Blog" },
  { href: "/contacto", label: "Contacto", children: [{ href: "/contacto", label: "Enviar una consulta" }, { href: "/agenda", label: "Agenda tu cita" }] },
  { href: "/asociados", label: "Asociados" },
];

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? "brand--compact" : ""}`} href="/" aria-label="Gimnasio del Cerebro, inicio">
      <span className="brand__mark">
        <img src="/logos/gdc-full-v2.jpg" alt="" width={72} height={72} />
      </span>
      <span className="brand__type"><strong>Gimnasio</strong><span>del Cerebro</span></span>
    </a>
  );
}

export function SiteHeader({ notifications = [] }: { notifications?: PublicNotification[] }) {
  const pathname = usePathname();
  const whatsapp = useWhatsAppNumber();
  const [open, setOpen] = useState(false);
  const [dropdown, setDropdown] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const isCurrent = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open && !dropdown) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) { setOpen(false); setDropdown(null); }
    };
    const closeWithEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (open) { setOpen(false); menuButtonRef.current?.focus(); }
      if (dropdown) { headerRef.current?.querySelector<HTMLButtonElement>(`button[aria-controls="nav-${dropdown.slice(1)}"]`)?.focus(); setDropdown(null); }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeWithEscape); };
  }, [open, dropdown]);

  return (
    <header ref={headerRef} className={`site-header ${pathname !== "/" ? "site-header--solid" : ""} ${scrolled ? "site-header--scrolled" : ""}`}>
      <div className="shell site-header__inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Navegación principal">
          {nav.map((item) => item.children ? <div className="nav-dropdown nav-dropdown--controlled" key={item.href}><button type="button" aria-expanded={dropdown === item.href} aria-controls={`nav-${item.href.slice(1)}`} data-current={isCurrent(item.href) || undefined} onClick={() => setDropdown((value) => value === item.href ? null : item.href)}>{item.label}<ChevronDown size={13} /></button><div id={`nav-${item.href.slice(1)}`} className="nav-dropdown__menu" hidden={dropdown !== item.href}><a href={item.href} aria-current={pathname === item.href ? "page" : undefined}>Ver {item.label.toLowerCase()}<ArrowUpRight size={14} /></a>{item.children.filter((child) => child.href !== item.href).map((child) => <a href={child.href} aria-current={pathname === child.href ? "page" : undefined} key={child.href}>{child.label}<ArrowUpRight size={14} /></a>)}</div></div> : <a className={item.featured ? "nav-event-link" : undefined} href={item.href} aria-current={isCurrent(item.href) ? "page" : undefined} key={item.href}>{item.featured && <Zap size={14} aria-hidden="true" />}{item.label}</a>)}
        </nav>
        <div className="site-header__actions">
          <details className="notification-menu"><summary aria-label={`Novedades${notifications.length ? `, ${notifications.length} disponibles` : ""}`}><Bell size={19} />{notifications.length > 0 && <span>{notifications.length}</span>}</summary><div className="notification-menu__panel"><div><strong>Novedades</strong><small>Eventos y descuentos</small></div>{notifications.length ? notifications.map((item) => <a href={item.href} key={item.id}>{item.kind === "event" ? <CalendarDays size={17} /> : <Tag size={17} />}<span><strong>{item.title}</strong><small>{item.detail}</small></span></a>) : <p>No hay novedades publicadas por ahora.</p>}</div></details>
          <a className="login-link" href="/login">Ingresar</a><a className="login-link gdc-register-link" href="/login?mode=register">Crear cuenta</a>
          <a className="button button--whatsapp button--small" href={whatsappUrl("Hola, visité la web de Gimnasio del Cerebro y quisiera recibir más información.", whatsapp)} target="_blank" rel="noreferrer">
            <MessageCircle size={17} /> WhatsApp
          </a>
          <button ref={menuButtonRef} className="menu-button" type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "Cerrar menú" : "Abrir menú"}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <div id="mobile-menu" hidden={!open} className={`mobile-menu ${open ? "mobile-menu--open" : ""}`}>
        <nav className="shell" aria-label="Navegación móvil">
          {nav.map((item) => <div className="mobile-nav-group" key={item.href}><a className={item.featured ? "nav-event-link" : undefined} href={item.href} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setOpen(false)}><span>{item.featured && <Zap size={16} aria-hidden="true" />}{item.label}</span><ArrowUpRight size={17} /></a>{item.children?.filter((child) => child.href !== item.href).map((child) => <a className="mobile-nav-child" href={child.href} aria-current={pathname === child.href ? "page" : undefined} key={child.href} onClick={() => setOpen(false)}>{child.label}<ArrowUpRight size={15} /></a>)}</div>)}
          <a href="/login" onClick={() => setOpen(false)}>Ingresar<ArrowUpRight size={17} /></a><a href="/login?mode=register" onClick={()=>setOpen(false)}>Crear cuenta<ArrowUpRight size={17} /></a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ associates = [], social = {} }: { associates?: Associate[]; social?: SocialProfiles }) {
  const year = new Date().getFullYear();
  const whatsapp = useWhatsAppNumber();
  const foundation = associates.find((associate) => associate.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("fundacion nueva humanidad"));
  const kiryus = associates.find((associate) => associate.name.toLowerCase().includes("kiryus"));
  return (
    <footer className="site-footer">
      <div className="shell footer-grid">
        <div className="footer-intro">
          <Brand compact />
          <p>Entrenamos nuevas formas de comprender la mente para impulsar procesos de desarrollo humano y aprendizaje consciente.</p>
          <div className="footer-partners"><small>Organizaciones vinculadas</small><div>{foundation ? <a className="footer-partner footer-partner--foundation" href={foundation.url} target="_blank" rel="noreferrer">{foundation.image ? <img src={foundation.image} alt="Fundación Nueva Humanidad" width={150} height={150} /> : <span className="footer-partner__monogram">FNH</span>}<span>Fundación<br />Nueva Humanidad</span><ArrowUpRight size={13} /></a> : <span className="footer-partner"><span className="footer-partner__monogram">FNH</span><span>Fundación<br />Nueva Humanidad</span></span>}<a className="footer-partner footer-partner--kiryus" href={kiryus?.url || "https://www.comunidadkiryus.org/"} target="_blank" rel="noreferrer"><img src={kiryus?.image || "/logos/kiryus-official-v2.png"} alt="Kiryus" width={150} height={150} /><span>Comunidad<br />Kiryus</span><ArrowUpRight size={13} /></a></div></div>
        </div>
        <div><h3>Navegación</h3>{nav.filter((item) => ["/", "/nosotros", "/productos", "/asociados"].includes(item.href)).map((item) => <a href={item.href} key={item.href}>{item.label}</a>)}</div>
        <div><h3>Entrenamientos</h3><a href="/entrenamientos/programas">Programas</a><a href="/entrenamientos/cursos">Cursos</a><a href="/entrenamientos/neuroretos">Neuroretos</a><a href="/entrenamientos/talleres">Talleres</a><a href="/eventos">Eventos</a></div>
        <div><h3>Conectar</h3><SocialLinks profiles={social} whatsapp={whatsapp} /><a href={whatsappUrl("Hola, quisiera recibir información sobre los entrenamientos de Gimnasio del Cerebro.", whatsapp)} target="_blank" rel="noreferrer">{formatWhatsAppNumber(whatsapp)}</a>{social.contactEmail && <a href={"mailto:" + social.contactEmail}>{social.contactEmail}</a>}<a href="/contacto">Enviar una consulta</a><a href="/agenda">Agendar una cita</a><a href="/privacidad">Privacidad</a><a href="/terminos">Términos</a><a href="/cookies">Cookies</a></div>
      </div>
      <div className="shell footer-bottom"><span>© {year} {social.siteName || "Gimnasio del Cerebro"}</span><span>Conocimiento · Desarrollo humano · Tecnología</span><a href="/login">Ingresar</a><a href="/login?mode=register">Crear cuenta</a></div>
    </footer>
  );
}

export function WhatsAppFloat() {
  const whatsapp = useWhatsAppNumber();
  return <a className="whatsapp-float" href={whatsappUrl("Hola, visité la web de Gimnasio del Cerebro y quisiera recibir más información.", whatsapp)} target="_blank" rel="noreferrer" aria-label="Consultar por WhatsApp"><SocialIcon network="whatsapp" size={28}/></a>;
}

export function SectionEyebrow({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow"><BrainCircuit size={16} />{children}</div>;
}
