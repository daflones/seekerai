import type { Metadata } from "next";
import { Scissors } from "lucide-react";
import { AdminLogoLab } from "@/components/admin-logo-lab";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Logo Lab", robots: { index: false, follow: false } };

export default function AdminLogoLabPage() {
  return (
    <div className="ai-page">
      <header className="ai-page-head">
        <h1><Scissors size={22} /> Logo Lab — comparação de extração</h1>
        <p>
          Motor determinístico vs. ferramentas especializadas (BRIA, remove.bg,
          BiRefNet). Nenhuma chamada paga é disparada automaticamente — cada
          provider só roda quando você clica em testar.
        </p>
      </header>
      <AdminLogoLab />
    </div>
  );
}
