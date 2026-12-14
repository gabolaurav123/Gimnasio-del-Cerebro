import { PublicShell } from "../components/PublicShell";
import { getAssociates, getPublicNotifications, getSettings } from "../../db/repository";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, notifications, associates] = await Promise.all([getSettings(), getPublicNotifications(), getAssociates()]);
  return <PublicShell whatsapp={settings.whatsapp} notifications={notifications} associates={associates} social={{siteName: settings.siteName, contactEmail: settings.contactEmail, instagram: settings.instagram, facebook: settings.facebook, youtube: settings.youtube, tiktok: settings.tiktok, telegram: settings.telegram}}>{children}</PublicShell>;
}
