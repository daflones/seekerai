import type { Metadata } from "next";
import { Image as ImageIcon } from "lucide-react";
import { AdminSocialIa } from "@/components/admin-social-ia";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Social IA", robots: { index: false, follow: false } };

export default function AdminSocialIaPage() {
  return (
    <div className="ai-page">
      <header className="ai-page-head">
        <h1><ImageIcon size={22} /> Social Studio — Inteligência Artificial</h1>
        <p>
          Motor visual: modelos de imagem, revisão, Ideogram, prompts e o laboratório
          de comparação — teste integrações, ajuste parâmetros e compare artes lado a lado.
        </p>
      </header>
      <AdminSocialIa />
    </div>
  );
}
