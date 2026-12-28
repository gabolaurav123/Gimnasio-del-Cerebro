import { Access } from "../Access";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Participación confirmada · GDC Celebration",
  robots: { index: false, follow: false },
};
export default function Thanks() {
  return <Access thanks />;
}
