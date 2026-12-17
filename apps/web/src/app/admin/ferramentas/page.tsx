import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { AdminFerramentas } from "@/components/admin-ferramentas";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ferramentas", robots: { index: false, follow: false } };

export default async function AdminFerramentasPage() {
  await requireSession("/admin/ferramentas", { admin: true });
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">CAIXA DE FERRAMENTAS</span>
        <h1>Ferramentas<span className="gradient-text">.</span></h1>
        <p className="private-intro">Relatórios em PDF, conversor PDF↔imagem, editor de PDF e gerador de imagens — tudo processado no navegador, sem subir arquivos pro servidor.</p>
      </div>
    </header>
    <AdminFerramentas />
  </>;
}
