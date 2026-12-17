import type { Metadata } from "next";
import { Bot, Headset, UserRound } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { AdminChamados } from "@/components/admin-chamados";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chamados", robots: { index: false, follow: false } };

export default async function AdminChamadosPage({ searchParams }: { searchParams: Promise<{ abrir?: string }> }) {
  const { supabase } = await requireSession("/admin/chamados", { admin: true });
  const { abrir } = await searchParams;
  const { data: tickets } = await supabase
    .from("support_tickets")
    .select("id,assunto,categoria,prioridade,status,atendente,created_at,user_id")
    .order("updated_at", { ascending: false })
    .limit(200);

  const ids = [...new Set((tickets ?? []).map((t) => t.user_id))];
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id,nome").in("id", ids)
    : { data: [] };
  const nomes = new Map((profiles ?? []).map((p) => [p.id, p.nome]));
  const list = (tickets ?? []).map((t) => ({ ...t, cliente: nomes.get(t.user_id) ?? "Cliente" }));

  const abertos = list.filter((t) => ["aberto", "em_andamento", "pendente"].includes(t.status));
  const comIa = abertos.filter((t) => t.atendente === "ia").length;
  const comHumano = abertos.length - comIa;
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">SUPORTE</span>
        <h1>Chamados<span className="gradient-text">.</span></h1>
        <p className="private-intro">Responda os clientes pela conversa e mude o status conforme o andamento.</p>
      </div>
      <div className="adm-pagehead-side">
        <span className={`adm-pill ${abertos.length ? "adm-pill-warn" : "adm-pill-ok"}`}><Headset size={12} /> {abertos.length} abertos</span>
        <span className="adm-pill"><Bot size={12} /> {comIa} com a IA</span>
        <span className="adm-pill"><UserRound size={12} /> {comHumano} com humano</span>
      </div>
    </header>
    <section className="dash-panel">
      <AdminChamados tickets={list} initialOpen={abrir && /^[0-9a-f-]{36}$/i.test(abrir) ? abrir : null} />
    </section>
  </>;
}
