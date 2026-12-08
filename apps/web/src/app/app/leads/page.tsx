import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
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
  const [{ data: leads }, services, rules, { data: outputs }, { data: subs }] = await Promise.all([
    supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(500),
    getServicesCatalog(),
    getCreditActionRules(),
    supabase.from("lead_outputs").select("lead_id,tipo").limit(2000),
    supabase.from("subscriptions").select("status").eq("user_id", user.id)
      .in("status", ["active"]).or(liveSubscriptionFilter()).limit(1),
  ]);
  type Service = { slug: string; nome: string; enabled_actions: string[] | null };
  type Rule = { action: string; cost: number; enabled: boolean };
  const serviceNames = Object.fromEntries(((services ?? []) as Service[]).map((s) => [s.slug, serviceName(s.slug, s.nome, loc.lang)]));
  const serviceActions = Object.fromEntries(((services ?? []) as Service[]).map((s) => [s.slug, s.enabled_actions ?? []]));
  const costs = Object.fromEntries(((rules ?? []) as Rule[]).map((r) => [r.action, r.enabled ? r.cost : null]));
  const doneByLead: Record<string, string[]> = {};
  for (const o of (outputs ?? []) as { lead_id: string; tipo: string }[]) {
    (doneByLead[o.lead_id] ??= []).push(o.tipo);
  }

  return <>
    <span className="eyebrow">{t.eyebrow}</span>
    <h1>{t.title}<span className="gradient-text">.</span></h1>
    <p className="private-intro">{t.intro}</p>
    {(leads ?? []).length === 0
      ? <p className="private-intro">{t.empty} <Link className="text-link" href="/app/buscar">{t.emptyLink}</Link></p>
      : <LeadsBoard initialLeads={(leads ?? []) as LeadRow[]} serviceNames={serviceNames} serviceActions={serviceActions} costs={costs} doneByLead={doneByLead} lang={loc.lang} currency={loc.currency} t={t}
          trial={!subs?.length} dailyActive={false} />}
  </>;
}
