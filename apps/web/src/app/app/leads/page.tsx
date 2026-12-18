import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { leadInventory } from "@/lib/lead-inventory";
import { crmMessages } from "@/lib/i18n/crm-messages";
import { LeadsBoard } from "@/components/leads-board";
import type { LeadRow } from "@/lib/app-client";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { serviceName } from "@/lib/catalog-i18n";
import { getCreditActionRules, getServicesCatalog } from "@/lib/catalog-cache";
import { liveSubscriptionFilter } from "@/lib/plans/capabilities";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meus leads", robots: { index: false } };

export default async function LeadsPage() {
  const [{ supabase, user }, loc] = await Promise.all([requireSession("/app/leads"), getLocale()]);
  const t = getMessages(loc.lang).leadsPage;
  const crm = crmMessages[loc.lang];
  // Same stable window for every relation, without downloading generated HTML or social assets.
  const owned = <T extends string,>(columns: T) => supabase.from("leads").select(columns).eq("user_id", user.id)
    .order("created_at", { ascending: false }).order("id").limit(500);
  const [{ data: leads, error }, services, rules, { data: outputs }, { data: sites }, { data: spaces }, { data: subs }] = await Promise.all([
    // Colunas da tela + só o resumo do Instagram — o `dados` inteiro (JSON
    // bruto do Maps/Instagram) pesava em listas de até 500 leads.
    owned("id,service_slug,place_id,nome,endereco,bairro,cidade,uf,telefone,site,avaliacao,total_avaliacoes,categoria,maps_url,imagem,instagram,status,whatsapp,notas,valor_fechado,created_at,updated_at,dados_ig:dados->ig"),
    getServicesCatalog(),
    getCreditActionRules(),
    owned("id,lead_outputs(id,tipo)").eq("lead_outputs.user_id", user.id)
      .order("created_at", { referencedTable: "lead_outputs", ascending: false }),
    owned("id,sites(slug,nome,publicado)").eq("sites.owner_id", user.id),
    owned("id,social_workspaces(id,lead_id,brand_kits(status),social_posts(count),covers:social_posts(cover:images->>0))")
      .eq("social_workspaces.user_id", user.id)
      .eq("social_workspaces.brand_kits.user_id", user.id)
      .eq("social_workspaces.social_posts.user_id", user.id)
      .eq("social_workspaces.covers.user_id", user.id)
      .order("created_at", { referencedTable: "social_workspaces.covers", ascending: false })
      .limit(3, { referencedTable: "social_workspaces.covers" }),
    supabase.from("subscriptions").select("status").eq("user_id", user.id)
      .in("status", ["active"]).or(liveSubscriptionFilter()).limit(1),
  ]);
  type Service = { slug: string; nome: string; enabled_actions: string[] | null };
  type Rule = { action: string; cost: number; enabled: boolean };
  const serviceNames = Object.fromEntries(((services ?? []) as Service[]).map((s) => [s.slug, serviceName(s.slug, s.nome, loc.lang)]));
  const serviceActions = Object.fromEntries(((services ?? []) as Service[]).map((s) => [s.slug, s.enabled_actions ?? []]));
  const costs = Object.fromEntries(((rules ?? []) as Rule[]).map((r) => [r.action, r.enabled ? r.cost : null]));
  const doneByLead: Record<string, string[]> = {};
  const postIds: Record<string, string[]> = {};
  for (const row of outputs ?? []) {
    postIds[row.id] = row.lead_outputs.filter((o: { tipo: string }) => o.tipo === "generate_post")
      .slice(0, 3).map((o: { id: string }) => o.id);
    doneByLead[row.id] = row.lead_outputs.map((o: { tipo: string }) => o.tipo);
  }
  const inventory = leadInventory((leads ?? []).map(l => l.id), outputs && doneByLead,
    sites, spaces?.flatMap(row => row.social_workspaces) ?? null, postIds);

  return <>
    <span className="eyebrow">{t.eyebrow}</span>
    <h1>{t.title}<span className="gradient-text">.</span></h1>
    <p className="private-intro">{crm.intro}</p>
    {error ? <p className="auth-error" role="alert">{crm.error}</p> : (leads ?? []).length === 0
      ? <p className="private-intro">{t.empty} <Link className="text-link" href="/app/buscar">{t.emptyLink}</Link></p>
      : <LeadsBoard initialLeads={(leads ?? []).map(({ dados_ig, ...l }) => ({ ...l, dados: dados_ig ? { ig: dados_ig } : null })) as unknown as LeadRow[]} serviceNames={serviceNames} serviceActions={serviceActions} costs={costs} doneByLead={doneByLead} inventory={inventory} lang={loc.lang} currency={loc.currency} t={t}
          trial={!subs?.length} dailyActive={false} />}
  </>;
}
