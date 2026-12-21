import Link from "next/link";
import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { ArrowUpRight, Radar, ShieldCheck, Sparkles, TrendingUp, Users, Zap } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { getLocale, formatMoney } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { DashboardOverview, type DashboardSite, type DashboardLead } from "@/components/dashboard-overview";
import { DashNotifications } from "@/components/dash-notifications";

export default async function AppPage({ searchParams }: { searchParams: Promise<{ checkout?: string; plano?: string }> }) {
  const [params, loc, { supabase, user, profile }] = await Promise.all([
    searchParams, getLocale(), requireSession(),
  ]);
  // Plano escolhido na landing (cadastro) — acompanha o usuário até a oferta.
  const planIntent = typeof params.plano === "string" && /^[a-z0-9-]{1,40}$/.test(params.plano)
    ? params.plano : null;
  if (!profile.onboarding_visto_em) {
    redirect(planIntent ? `/onboarding?plano=${planIntent}` : "/onboarding");
  }

  const t = getMessages(loc.lang).dash;
  // Créditos diários gratuitos descontinuados — sem renovação diária,
  // o dashboard mostra o estado "sem assinatura" direto.
  const { wallet, walletError, leadsTotal, leadsNovos, subs, ops, wonLeads, totalFechadoSum, wonCount, notifs, sitesResult, totalSites, latestLeadsResult, contactsCount, proposalsCount } =
    await loadDashboard(supabase, user.id);

  type Op = { action: string; cost: number; status: string; created_at: string };
  const OP_ACCENT: Record<string, string> = {
    search: "var(--cyan)", generate_site: "var(--violet)", generate_image: "var(--warn2)",
    image_prompt: "var(--warn2)", deep_strategy: "var(--violet-light)", sales_reply: "var(--cyan)",
    whatsapp_check: "var(--ok)", lead_assist: "var(--violet)", generate_post: "var(--warn2)",
  };
  const operacoes = (ops ?? []) as Op[];
  const porAcao = Object.entries(
    operacoes.reduce<Record<string, number>>((acc, o) => {
      acc[o.action] = (acc[o.action] ?? 0) + o.cost;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const assinatura = subs?.length ? "ativa" : null;
  // Voltou do cadastro escolhendo plano e ainda não assinou — plano pago
  // abre direto o pagamento dele (Pix ou cartão); o grátis vai pro radar.
  if (planIntent && !assinatura) {
    redirect(planIntent === "gratis" ? `/app/buscar?plano=${planIntent}` : `/app/planos?plano=${planIntent}`);
  }
  const dateLocale = { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" }[loc.lang];
  type WonLead = { id: string; nome: string; valor_fechado: number | null; updated_at: string };
  const ganhos = (wonLeads ?? []) as WonLead[];
  const totalFechado = totalFechadoSum;
  const ganhosCount = wonCount ?? ganhos.length;

  return <>
    <DashNotifications items={notifs ?? []} title={t.notifT} markAll={t.notifMarkAll} del={t.notifDel} lang={loc.lang} />
    {assinatura && (wallet?.saldo ?? 0) <= 0 && (
      <div className="pay-banner pay-banner-warn" role="status">
        <Zap size={18} className="pay-banner-icon" />
        <div className="pay-banner-text">
          <strong>{t.noCreditsT}</strong>
          <span>{t.noCreditsS}</span>
        </div>
        <Link href="/app/planos#creditos" className="button button-primary button-small">{t.noCreditsCta}</Link>
      </div>
    )}
    <DashboardOverview lang={loc.lang} name={profile.nome || t.welcomeFallback} t={t}
      credits={walletError ? null : wallet?.saldo ?? 0} totalLeads={leadsTotal} totalSites={totalSites}
      pipeline={{ new: leadsNovos, contact: contactsCount, proposal: proposalsCount, won: wonCount }}
      sites={(sitesResult.data ?? []) as unknown as DashboardSite[]} leads={(latestLeadsResult.data ?? []) as DashboardLead[]}
      feed={operacoes.slice(0, 7).map((o, i) => ({
        id: `${o.created_at}-${i}`,
        label: t.actionLabels[o.action] ?? o.action,
        meta: `${o.cost} cr · ${new Date(o.created_at).toLocaleDateString(dateLocale, { timeZone: "America/Sao_Paulo" })}`,
        acc: OP_ACCENT[o.action] ?? "var(--violet)",
      }))}
      sitesError={Boolean(sitesResult.error)} leadsError={Boolean(latestLeadsResult.error)} />

    <div className="dash-overview">
    <section className="dash-panel dash-revenue">
      <div className="dash-panel-heading">
        <h2><TrendingUp size={16} /> {t.s5l}</h2>
        <Link href="/app/leads" aria-label={t.n2t} className="dash-icon-link"><ArrowUpRight size={18} /></Link>
      </div>
      <strong className="dash-revenue-total">{formatMoney(Math.round(totalFechado * 100), loc.currency, loc.lang)}</strong>
      <span className="stat-sub">{t.s5sub} · {ganhosCount}</span>
      <h3 className="dash-list-title">{t.wonTitle}</h3>
      {ganhos.length === 0
        ? <div className="dash-empty"><Users size={23} /><p>{t.wonEmpty}</p><Link className="text-link" href="/app/leads">{t.n2t}<ArrowUpRight size={14} /></Link></div>
        : <>
            <ul className="dash-usage dash-won-list">
              {ganhos.map((l) => (
                <li key={l.id}>
                  <span className="dash-won-name">
                    <Link className="text-link" href={`/app/leads/${l.id}`}>{l.nome}</Link>
                    <small>{new Date(l.updated_at).toLocaleDateString(dateLocale, { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" })}</small>
                  </span>
                  <strong>{l.valor_fechado != null ? formatMoney(Math.round(l.valor_fechado * 100), loc.currency, loc.lang) : "—"}</strong>
                </li>
              ))}
            </ul>
            <Link className="dash-foot-link" href="/app/leads">{t.wonAll}<ArrowUpRight size={13} /></Link>
          </>}
    </section>

      <section className="dash-panel dash-activity">
        <div className="dash-panel-heading"><h2><Sparkles size={16} /> {t.opsTitle}</h2></div>
        {porAcao.length === 0
          ? <div className="dash-empty"><Radar size={23} /><p>{t.opsEmpty}</p><Link className="text-link" href="/app/buscar">{t.n1t}<ArrowUpRight size={14} /></Link></div>
          : <>
              <ul className="dash-usage dash-usage-bars">
                {porAcao.map(([action, total]) => (
                  <li key={action}>
                    <div><span>{t.actionLabels[action] ?? action}</span>
                    <strong>{total} {total === 1 ? t.credit : t.credits}</strong></div>
                    <span className="dash-usage-track" aria-hidden="true">
                      <i style={{ width: `${total / Math.max(1, porAcao[0][1]) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
              <h3 className="dash-list-title">{t.opsRecent}</h3>
              <ul className="dash-ops">
                {operacoes.slice(0, 6).map((o, i) => (
                  <li key={`${o.created_at}-${i}`} style={{ "--op-acc": OP_ACCENT[o.action] ?? "var(--violet)" } as CSSProperties}>
                    <span>{t.actionLabels[o.action] ?? o.action}</span>
                    <span className="dash-op-meta">
                      {o.cost} cr · {t.statusLabels[o.status] ?? o.status} · {new Date(o.created_at).toLocaleDateString(dateLocale, { timeZone: "America/Sao_Paulo" })}
                    </span>
                  </li>
                ))}
              </ul>
            </>}
      </section>


    </div>

    <p className="private-disclaimer">
      <ShieldCheck size={13} /> {t.disc}
    </p>
  </>;
}

type Supa = Awaited<ReturnType<typeof requireSession>>["supabase"];

// Painel numa ida só ao banco (RPC dashboard_summary). Se a função ainda não
// existir no banco (deploy antes da migration), cai nas consultas antigas.
async function loadDashboard(supabase: Supa, userId: string) {
  const { data, error } = await supabase.rpc("dashboard_summary");
  if (!error && data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    const num = (v: unknown) => (v == null ? null : Number(v));
    const arr = <T,>(v: unknown) => (Array.isArray(v) ? v as T[] : []);
    return {
      wallet: d.saldo == null ? null : { saldo: Number(d.saldo) },
      walletError: false,
      leadsTotal: num(d.leads_total),
      leadsNovos: num(d.leads_novos),
      subs: d.assinatura ? [{ status: "active" }] : [],
      ops: arr<{ action: string; cost: number; status: string; created_at: string }>(d.ops),
      wonLeads: arr<{ id: string; nome: string; valor_fechado: number | null; updated_at: string }>(d.ganhos),
      totalFechadoSum: Number(d.ganhos_total ?? 0),
      wonCount: num(d.ganhos_count),
      notifs: arr<{ id: string; tipo: string; titulo: string; corpo: string | null; lida: boolean }>(d.notifs),
      sitesResult: { data: arr<Record<string, unknown>>(d.sites), error: null },
      totalSites: num(d.sites_total),
      latestLeadsResult: { data: arr<Record<string, unknown>>(d.ultimos_leads), error: null },
      contactsCount: num(d.leads_contato),
      proposalsCount: num(d.leads_proposta),
    };
  }
  const user = { id: userId };
  const [{ data: wallet, error: walletError }, { count: leadsTotal }, { count: leadsNovos }, { data: subs }, { data: ops }, { data: wonLeads }, { data: allWon, count: wonCount }, { data: notifs }, sitesResult, { count: totalSites }, latestLeadsResult, { count: contactsCount }, { count: proposalsCount }] = await Promise.all([
    supabase.from("credit_wallets").select("saldo").eq("user_id", user.id).maybeSingle(),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "novo"),
    supabase.from("subscriptions").select("status").eq("user_id", user.id)
      .in("status", ["active", "past_due"]).limit(1),
    supabase.from("credit_operations").select("action,cost,status,created_at")
      .eq("user_id", user.id).eq("status", "completed").order("created_at", { ascending: false }).limit(30),
    supabase.from("leads").select("id,nome,valor_fechado,updated_at")
      .eq("user_id", user.id).eq("status", "ganho").order("updated_at", { ascending: false }).limit(10),
    // Soma total de TODOS os ganhos — a lista acima mostra só os 20 últimos.
    supabase.from("leads").select("valor_fechado", { count: "exact" }).eq("user_id", user.id).eq("status", "ganho"),
    supabase.from("notifications").select("id,tipo,titulo,corpo,lida")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(6),
    // Presentation-only reads: session/RLS and explicit ownership are preserved.
    supabase.from("sites").select("slug,nome,created_at,hero:config->fotos->>hero")
      .eq("owner_id", user.id).eq("publicado", true).order("created_at", { ascending: false }).limit(2),
    supabase.from("sites").select("slug", { count: "exact", head: true }).eq("owner_id", user.id).eq("publicado", true),
    supabase.from("leads").select("id,nome,categoria,cidade,status,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("user_id", user.id).in("status", ["contatado", "respondeu"]),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "proposta"),
  ]);
  return {
    wallet, walletError: Boolean(walletError), leadsTotal, leadsNovos, subs, ops, wonLeads,
    totalFechadoSum: ((allWon ?? []) as { valor_fechado: number | null }[]).reduce((acc, l) => acc + (l.valor_fechado ?? 0), 0),
    wonCount: wonCount ?? allWon?.length ?? null, notifs, sitesResult, totalSites, latestLeadsResult, contactsCount, proposalsCount,
  };
}
