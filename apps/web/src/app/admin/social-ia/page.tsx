import type { Metadata } from "next";
import { Image as ImageIcon } from "lucide-react";
import { AdminSocialIa } from "@/components/admin-social-ia";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Social IA", robots: { index: false, follow: false } };

export default function AdminSocialIaPage() {
  return (
    <div className="ai-page">
      <header className="adm-pagehead">
        <div className="adm-pagehead-main">
          <span className="eyebrow"><ImageIcon size={11} /> MOTOR VISUAL</span>
          <h1>Social Studio IA<span className="gradient-text">.</span></h1>
          <p className="private-intro">
            Motor visual: modelos de imagem, revisão, Ideogram, prompts e o laboratório
            de comparação — teste integrações, ajuste parâmetros e compare artes lado a lado.
          </p>
        </div>
      </header>
      <AdminSocialIa />
    </div>
  );
}
