import type { Metadata } from "next";
import { Scissors } from "lucide-react";
import { AdminLogoLab } from "@/components/admin-logo-lab";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Logo Lab", robots: { index: false, follow: false } };

export default function AdminLogoLabPage() {
  return (
    <div className="ai-page">
      <header className="adm-pagehead">
        <div className="adm-pagehead-main">
          <span className="eyebrow"><Scissors size={11} /> LABORATÓRIO</span>
          <h1>Logo Lab<span className="gradient-text">.</span></h1>
          <p className="private-intro">
            Comparação de extração: motor determinístico vs. ferramentas especializadas
            (BRIA, remove.bg, BiRefNet). Nenhuma chamada paga é disparada automaticamente —
            cada provider só roda quando você clica em testar.
          </p>
        </div>
      </header>
      <AdminLogoLab />
    </div>
  );
}
