"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowUpRight, BookOpen, Bot, BrainCircuit, Calculator, CalendarDays, CalendarClock, ChevronRight, Link2, ContactRound, ClipboardList, Mail, Megaphone, CreditCard, FileText, Gauge, Handshake, ImageIcon, LogOut, Menu, MessageCircleMore, MessageSquareQuote, Search, Settings2, ShoppingBag, UserRoundCheck, UsersRound, X, PackageOpen, ChartNoAxesCombined, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AdminRole } from "../../db/repository";

type Section = [path: string, label: string, icon: LucideIcon, roles: AdminRole[], terms?: string];
const owner: AdminRole[] = ["SUPERADMIN"];
const sales: AdminRole[] = [...owner, "COMERCIAL"];
const content: AdminRole[] = [...owner, "EDITOR"];
const groups: [string, Section[]][] = [
  ["Mi jornada", [
    ["/admin", "Inicio", Gauge, [...sales, "EDITOR"], "dashboard resumen"],
    ["/admin/agenda", "Citas y disponibilidad", CalendarClock, sales, "agenda turnos horarios"],
    ["/admin/crm", "CRM · Contactos", ContactRound, sales, "leads seguimiento crm"],
    ["/admin/crm/inscritos", "Inscritos al formulario", ClipboardList, sales, "celebration crm registro formulario inscripciones 2027"],
    ["/admin/mailing", "Mailing", Mail, owner, "campañas de correo email resend diseño bajas listas"],
    ["/admin/campanas", "Campañas de WhatsApp", Megaphone, owner, "plantillas marketing whatsapp meta zoho importar"],
    ["/admin/meta", "Conectar con Meta", Link2, owner, "api whatsapp facebook instagram leads"],
    ["/admin/whatsapp", "WhatsApp", MessageCircleMore, owner, "qr chat comunicación"],
    ["/admin/visitantes", "Visitantes", ChartNoAxesCombined, owner, "analítica tráfico estadísticas sesiones"],
  ]],
  ["Catálogo y ventas", [
    ["/admin/pagos", "Ventas y pagos", CreditCard, sales, "cobros"],
    ["/admin/inventario", "Inventario", PackageOpen, sales, "existencias stock"],
    ["/admin/clientes", "Compradores", UserRoundCheck, sales, "clientes"],
    ["/admin/productos", "Productos", ShoppingBag, content, "tienda"],
    ["/admin/entrenamientos", "Entrenamientos", BrainCircuit, content, "cursos neuroretos talleres programas"],
    ["/admin/eventos", "Eventos", CalendarDays, content],
    ["/admin/celebration2027", "GDC Celebration", CalendarClock, owner, "inscripciones evento 2027 youtube recordatorios"],
  ]],
  ["Página web", [
    ["/admin/blog", "Publicaciones", BookOpen, content, "blog borradores artículos"],
    ["/admin/contenido", "Portada", FileText, content, "contenido textos"],
    ["/admin/media", "Imágenes y archivos", ImageIcon, content, "multimedia biblioteca"],
    ["/admin/testimonios", "Testimonios", MessageSquareQuote, content],
    ["/admin/asociados", "Asociados", Handshake, content],
  ]],
  ["Administración", [
    ["/admin/usuarios", "Equipo y vendedores", UsersRound, owner, "usuarios permisos cuentas"],
    ["/admin/configuracion", "Configuración", Settings2, owner, "redes ajustes"],
    ["/admin/contabilidad", "Contabilidad", Calculator, owner],
    ["/admin/asistentes", "Asistentes", Bot, owner, "ia"],
  ]],
];
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const roles = { SUPERADMIN: "Administración", EDITOR: "Edición", COMERCIAL: "Ventas y seguimiento" };

export function AdminShell({ children, user }: { children: React.ReactNode; user: { email: string; role: AdminRole } }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sections = groups.map(([name, items]) => ({ name, items: items.filter((item) => item[3].includes(user.role)) })).filter(group => group.items.length);
  const items = sections.flatMap(s => s.items);
  const active = (href: string) => path === href || (href !== "/admin" && path.startsWith(href + "/") && !items.some(([slug]) => path === slug));
  const current = items.find(([slug]) => active(slug))?.[1] ?? "Panel";
  const matches = items.filter(([, label, , , keywords]) => normalize(label + " " + (keywords ?? "")).includes(normalize(search.trim())));
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); setSearch(""); input.current?.blur(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && input.current?.offsetWidth) {
        e.preventDefault();
        input.current.select();
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }
  return <div className="admin-shell">
    {open && <button className="workspace-overlay" aria-label="Cerrar navegación" onClick={() => setOpen(false)} />}
    <aside id="panel-nav" className={open ? "admin-sidebar admin-sidebar--open" : "admin-sidebar"}>
      <div className="admin-sidebar__brand">
        <a href="/admin"><Image src="/logos/gdc-full-v2.jpg" alt="" width={52} height={52} /><span><strong>Gimnasio<br/>del Cerebro</strong>{roles[user.role]}</span></a>
        <button onClick={() => setOpen(false)} type="button" aria-label="Cerrar menú"><X /></button>
      </div>
      <nav aria-label="Panel administrativo">{sections.map(({name, items}) => <div key={name}>
        <h2>{name}</h2>
        {items.map(([href, label, Icon]) => <a className={active(href) ? "active" : ""} href={href} key={href} aria-current={active(href) ? "page" : undefined} onClick={() => setOpen(false)}><Icon size={18}/><span>{label}</span>{active(href) && <ChevronRight size={15}/>}</a>)}
      </div>)}</nav>
      <button className="admin-logout" type="button" onClick={logout}><LogOut size={18}/>Cerrar sesión</button>
    </aside>
    <div className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu" type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-expanded={open} aria-controls="panel-nav"><Menu/></button>
        <div><span>{user.email}</span><strong>{current}</strong></div>
        <form className="admin-search" role="search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSearch(""); }} onSubmit={e => { e.preventDefault(); if (search.trim() && matches.length) window.location.assign(matches[0][0]); }}>
          <Search size={18}/><input type="search" ref={input} aria-label="Buscar sección" autoComplete="off" placeholder="Buscar en el panel" value={search} onChange={e => setSearch(e.target.value)}/><kbd>Ctrl K</kbd>
          {search.trim() && <div className="workspace-matches">{matches.length ? matches.map(([slug,label,Icon]) => <a href={slug} key={slug}><Icon size={16}/>{label}</a>) : <p>No se encontró la sección.</p>}</div>}
        </form>
        <a className="admin-topbar__site" href="/" title="Volver a Gimnasio del Cerebro" aria-label="Volver al sitio"><span>Ver sitio</span><ArrowUpRight size={17}/></a>
        <div className="admin-avatar" title={roles[user.role]}>{user.email.slice(0, 2).toUpperCase()}</div>
      </header>
      <main className="admin-content">{children}</main>
    </div>
  </div>;
}
