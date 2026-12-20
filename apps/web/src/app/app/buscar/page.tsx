import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { SearchConsole } from "@/components/search-console";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { serviceCategory, serviceName } from "@/lib/catalog-i18n";
import { getServicesCatalog } from "@/lib/catalog-cache";
import { liveSubscriptionFilter } from "@/lib/plans/capabilities";
import { readFlowSettings } from "@/lib/onboarding-settings";
import { LEAD_SEARCH_DEFAULTS } from "@/lib/lead-search-config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buscar oportunidades", robots: { index: false } };

export default async function BuscarPage({ searchParams }: {
  searchParams: Promise<{ primeira?: string; checkout?: string; paywall?: string; plano?: string }>;
}) {
  const [{ supabase, user, profile }, loc, params] = await Promise.all([
    requireSession("/app/buscar"), getLocale(), searchParams,
  ]);
  const t = getMessages(loc.lang).seek;
  // Créditos diários gratuitos foram descontinuados — sem recarga diária,
  // quem bloqueia vê direto a mensagem de assinatura (não "volta amanhã").
  const dailyActive = false;
  const [catalog, { data: subs }, { data: wallet }, { data: searchCfg }] = await Promise.all([
    getServicesCatalog(),
    supabase.from("subscriptions").select("status, plans(slug)").eq("user_id", user.id)
      .in("status", ["active"]).or(liveSubscriptionFilter()).limit(1),
    supabase.from("credit_wallets").select("saldo").eq("user_id", user.id).maybeSingle(),
    createSupabaseAdminClient().from("app_settings").select("value").eq("key", "lead_search").maybeSingle(),
  ]);
  // Quantos leads a busca entrega no plano — mesma regra do gen-service
  // (admin → Busca de leads → "leads por busca" de cada plano).
  const targets: Record<string, number> = {
    ...LEAD_SEARCH_DEFAULTS.targets,
    ...((searchCfg?.value as { targets?: Record<string, number> } | null)?.targets ?? {}),
  };
  const planRel = subs?.[0]?.plans as { slug?: string } | { slug?: string }[] | null | undefined;
  const planSlug = (Array.isArray(planRel) ? planRel[0]?.slug : planRel?.slug) ?? "default";
  const leadTarget = profile.role === "admin" ? (targets.king ?? 60) : (targets[planSlug] ?? targets.default ?? 20);
  const services = catalog.filter((s) => s.ativo);
  const subscribed = Boolean(subs?.length);
  const saldo = wallet?.saldo ?? 0;
  // Trial: créditos de boas-vindas liberam a busca — a edge cobra
  // 4 créditos por pesquisa. Saldo 0 → o console abre o upsell.
  const canSearch = profile.role === "admin" || subscribed || saldo > 0;

  return <>
    {/* O título vive no painel do palco ("Encontre clientes"); o h1 fica para leitores de tela. */}
    <h1 className="sr-only">{t.title}</h1>
    <SearchConsole
      services={((services ?? []) as { slug: string; nome: string; categoria: string }[])
        .map((s) => ({ slug: s.slug, nome: serviceName(s.slug, s.nome, loc.lang), categoria: serviceCategory(s.categoria, loc.lang) }))}
      canSearch={canSearch} subscribed={subscribed}
      dailyActive={dailyActive} firstSearch={params.primeira === "1" && (await readFlowSettings()).onboarding_auto_search}
      checkoutReturn={params.checkout === "1"}
      forcePaywall={params.paywall === "1"}
      planIntent={typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano)
        ? params.plano : null}
      leadTarget={leadTarget}
      mapKey={process.env.CARTO_KEY ?? process.env.NEXT_PUBLIC_CARTO_KEY ?? null}
      loc={loc} t={t} />
  </>;
}
