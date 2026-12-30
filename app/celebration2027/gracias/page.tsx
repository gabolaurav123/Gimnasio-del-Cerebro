import { Access } from "../Access";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tu acceso · GDC Celebration",
  robots: { index: false, follow: false },
};
export default function Thanks() {
  return <Access thanks />;
}
