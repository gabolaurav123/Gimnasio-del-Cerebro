import type { Metadata } from "next";
import { TrainingCatalogPage } from "../../../components/TrainingCatalogPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cursos", description: "Cursos y experiencias Express de Gimnasio del Cerebro." };
export default function CoursesPage() { return <TrainingCatalogPage category="cursos" />; }
