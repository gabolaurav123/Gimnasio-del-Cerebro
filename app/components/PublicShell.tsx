"use client";

import { usePathname } from "next/navigation";
import { SiteFooter, SiteHeader, WhatsAppFloat } from "./SiteChrome";
import { WhatsAppProvider } from "./WhatsAppContext";
import type { Associate, PublicNotification } from "../../db/repository";
import type { SocialProfiles } from "../../lib/site-profile";

export function PublicShell({ children, whatsapp, notifications = [], associates = [], social }: { children: React.ReactNode; whatsapp?: string; notifications?: PublicNotification[]; associates?: Associate[]; social: SocialProfiles }) {
  const pathname = usePathname();

  if (pathname === "/login") return <main className="auth-main">{children}</main>;

  return <WhatsAppProvider number={whatsapp}><a className="skip-link" href="#contenido">Saltar al contenido</a><SiteHeader notifications={notifications} /><main id="contenido" tabIndex={-1}>{children}</main><SiteFooter associates={associates} social={social} /><WhatsAppFloat /></WhatsAppProvider>;
}
