import { redirect } from "next/navigation";
import { currentProfile } from "../../../lib/customer-onboarding";
import { Profile } from "./Profile";
export const dynamic = "force-dynamic";
export const metadata = { title: "Mis datos y contraseña", robots: { index: false, follow: false } };
export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const profile = await currentProfile();
  if (!profile) redirect("/login?next=/mi-cuenta/perfil");
  return <Profile initial={profile} event={(await searchParams).from === "celebration"} />;
}
