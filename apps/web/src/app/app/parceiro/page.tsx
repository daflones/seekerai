import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BadgeDollarSign, Link2, Repeat, UserPlus } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PARTNER_DEFAULT_COMMISSION, partnerAreaVisible } from "@/lib/partner-program";
import { PartnerSimulator } from "@/components/partner-simulator";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Área do parceiro", robots: { index: false } };

// Prévia da Área do parceiro (programa de indicação). Oculta para clientes
// até o lançamento — por enquanto só admins chegam aqui.
export default async function ParceiroPage() {
  const { supabase, profile } = await requireSession("/app/parceiro");
  if (!partnerAreaVisible(profile.role === "admin")) redirect("/app");
  const { data: plans } = await supabase.from("plans")
    .select("slug,nome,preco_centavos").eq("ativo", true).gt("preco_centavos", 0).order("ordem");
  const pct = Math.round(PARTNER_DEFAULT_COMMISSION * 100);

  return <div className="partner-page">
    <header className="partner-hero">
      <span className="partner-soon">Em breve</span>
      <span className="eyebrow">PROGRAMA DE PARCEIROS</span>
      <h1>Ganhe todo mês indicando o SeekerAI<span className="gradient-text">.</span></h1>
      <p className="private-intro">
        Você compartilha seu link. Quem assinar por ele vira seu indicado, e você recebe {pct}% do
        valor do plano da pessoa, todo mês, enquanto ela continuar assinante.
      </p>
    </header>

    <ol className="partner-steps">
      <li><span><Link2 size={18} /></span><strong>Seu link exclusivo</strong><small>Copie e mande no WhatsApp, Instagram ou onde quiser.</small></li>
      <li><span><UserPlus size={18} /></span><strong>A pessoa assina</strong><small>Qualquer plano pago conta como indicação sua.</small></li>
      <li><span><Repeat size={18} /></span><strong>{pct}% todo mês</strong><small>A comissão cai mensalmente enquanto o plano estiver ativo.</small></li>
      <li><span><BadgeDollarSign size={18} /></span><strong>Saque pelo painel</strong><small>Acompanhe indicados, comissões e pagamentos aqui.</small></li>
    </ol>

    <PartnerSimulator pct={PARTNER_DEFAULT_COMMISSION}
      plans={(plans ?? []).map((p) => ({ slug: p.slug as string, nome: p.nome as string, preco: (p.preco_centavos as number) / 100 }))} />

    <section className="partner-link is-locked">
      <div>
        <strong>Seu link de indicação</strong>
        <small>Liberado quando o programa for lançado.</small>
      </div>
      <code>seekerai.com.br/r/••••••</code>
    </section>
  </div>;
}
