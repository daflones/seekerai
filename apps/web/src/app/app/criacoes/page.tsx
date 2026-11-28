import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Minhas criações", robots: { index: false } };

// As criações moram dentro do Estúdio agora — mantém a URL antiga
// funcionando (links salvos, e-mails, histórico).
export default function CriacoesPage() {
  redirect("/app/criar?tab=creations");
}
