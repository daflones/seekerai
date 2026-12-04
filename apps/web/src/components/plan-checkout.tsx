"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, ChevronDown, Copy, CreditCard, Loader2, QrCode, Zap, Coins, Crown, Layers3, Sparkles } from "lucide-react";
import type { BillingStatus } from "./checkout-success";
import { callAction } from "@/lib/app-client";
import { metaCookies, trackMeta } from "@/lib/meta";
import { CREDIT_PACKS, CUR_SYMBOL, formatMoney, formatMoneyNumber, planIntlCents, type CreditPack, type Locale } from "@/lib/i18n/shared";
import { BILLING_PERIODS, periodDef, periodMonthlyCents, periodTotalCents, type BillingPeriod } from "@/lib/plans/periods";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { planText } from "@/lib/catalog-i18n";

interface PlanItemContent {
  badge?: string;
  description?: string;
  cta?: string;
  features?: { id: string; text: string; visible: boolean }[];
  theme?: "cream" | "teal" | "violet" | "gold";
  buttonStyle?: "solid" | "light" | "outline";
}

interface PlanItem {
  slug: string;
  name: string;
  priceCents: number;
  featured: boolean;
  order: number;
  intlPrices?: import("@/lib/i18n/shared").IntlPrices;
  content: PlanItemContent;
  /** Versões localizadas do card — resolve antes de exibir fora do PT. */
  i18n?: Partial<Record<"en" | "es" | "fr" | "de" | "it", PlanItemContent>>;
}

interface PixResult {
  provider?: string;
  reference?: string;
  qrCode?: string | null;
  qrCodeImage?: string | null;
  expiresAt?: string | null;
  error?: string;
}

export function PlanCheckout({ plans, allPlans, hasSubscription, currentPlanSlug, discountPct = 0, locale, t,
  subEnd = null, subMonths = 1, planCredits = {}, packs = CREDIT_PACKS, upgradeDisc = {} }: {
  plans: PlanItem[];
  /** Lista completa (sem filtro de visibilidade) pra resolver o plano atual. */
  allPlans?: PlanItem[];
  hasSubscription: boolean;
  currentPlanSlug: string | null;
  discountPct?: number;
  /** Desconto de upgrade por transição "de:para" → % (admin). */
  upgradeDisc?: Record<string, number>;
  locale: Locale;
  t: Messages["plansPage"];
  subEnd?: string | null;
  subMonths?: number;
  planCredits?: Record<string, number>;
  packs?: CreditPack[];
}) {
  const router = useRouter();
  const b = getBillingUiMessages(locale.lang);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pix, setPix] = useState<{ plan: string; pack?: CreditPack } & PixResult | null>(null);
  const [paid, setPaid] = useState<BillingStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [period, setPeriod] = useState<BillingPeriod>("mensal");
  // PIX de plano: recorrência ON = Pix Automático (mandato renova
  // sozinho a cada ciclo); OFF = cobrança PIX única pelo período.
  const [pixRecurring, setPixRecurring] = useState(true);

  // Polling da confirmação: o webhook do provedor marca o pagamento como
  // 'paid' e o modal vira tela de sucesso com plano/benefícios/saldo na hora.
  // Funil Meta: a página de planos é o "produto visto" — alimenta
  // retargeting de quem chegou até aqui e não iniciou checkout.
  useEffect(() => { trackMeta("ViewContent", { content_name: "planos" }); }, []);

  useEffect(() => {
    const ref = pix?.reference;
    if (!ref || paid) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const res = await fetch(`/api/billing-status?ref=${encodeURIComponent(ref!)}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as BillingStatus;
          // Só o status DESTE pagamento conta — quem já tem assinatura
          // ativa (upgrade/troca) sempre teria active=true e o QR virava
          // "pagamento confirmado" no primeiro poll, antes de pagar.
          if (data.status === "paid") {
            setPaid(data);
            router.refresh();
            // Purchase NÃO dispara aqui: o webhook (CAPI) já envia com
            // event_id=payment.id — disparar no cliente sem o mesmo id
            // contava a conversão em dobro no Meta (e cartão nunca
            // passava por aqui de qualquer forma).
            return;
          }
          if (data.status === "failed" || data.status === "expired") {
            setPix(null);
            setError(tc.paidFail);
            return;
          }
        }
      } catch { /* tenta de novo */ }
      if (!stop) timer = setTimeout(() => void poll(), 4000);
    }
    void poll();
    return () => { stop = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pix?.reference, paid]);

  // Benefícios do card: no mobile começam recolhidos (accordion no próprio card).
  const moreRefs = useRef<(HTMLDetailsElement | null)[]>([]);
  useLayoutEffect(() => {
    if (!matchMedia("(max-width: 760px)").matches) return;
    for (const el of moreRefs.current) el?.removeAttribute("open");
  }, []);

  const isIntl = !locale.isBrazil;
  const tc = getMessages(locale.lang).common;
  const tp = getMessages(locale.lang).pricing;
  const money = (cents: number) => formatMoney(cents, locale.currency, locale.lang);
  const num = (cents: number) => formatMoneyNumber(cents, locale.lang);
  const sym = CUR_SYMBOL[locale.currency];
  const def = periodDef(period);
  // Gringo: preço internacional configurado no admin (USD/EUR/GBP por plano).
  // Brasil: preço em BRL vindo do banco.
  const intlBase = (plan: PlanItem) =>
    isIntl && locale.currency !== "brl" ? planIntlCents(plan, locale.currency) ?? 0 : plan.priceCents;
  const priceFor = (plan: PlanItem) =>
    periodMonthlyCents(isIntl ? intlBase(plan) : plan.priceCents, def);
  const totalFor = (plan: PlanItem) =>
    periodTotalCents(isIntl ? intlBase(plan) : plan.priceCents, def);
  const packCents = (pack: CreditPack) => isIntl ? pack.intlCents : pack.brlCents;
  // Desconto de primeira compra — mesmo arredondamento da edge.
  const disc = (cents: number) =>
    discountPct > 0 ? Math.max(100, Math.round(cents * (100 - discountPct) / 100)) : cents;
  // % efetivo cobrado pela edge: assinante só tem desconto de UPGRADE
  // (transição "de:para"); sem assinatura vale a primeira compra.
  const effPctFor = (slug: string) => {
    const p = lookup.find((x) => x.slug === slug);
    if (!p || !hasSubscription || !current) return discountPct;
    return p.order > (current?.order ?? 0)
      ? (upgradeDisc[`${currentPlanSlug}:${slug}`] ?? 0)
      : 0;
  };
  const effOff = (cents: number, pct: number) =>
    pct > 0 ? Math.max(100, Math.round(cents * (100 - pct) / 100)) : cents;
  const periodLabel: Record<BillingPeriod, string> = {
    mensal: t.pMonthly, trimestral: t.pQuarterly, anual: t.pYearly,
  };

  // Toggle de recorrência PIX — aparece junto dos períodos (Brasil).
  const recToggle = !isIntl && <div className="pix-rec">
    <button type="button" role="switch" aria-checked={pixRecurring} aria-label={t.pixRec}
      className={`cred-switch${pixRecurring ? " on" : ""}`}
      onClick={() => setPixRecurring(!pixRecurring)}><span /></button>
    <div className="pix-rec-text">
      <strong>{t.pixRec}</strong>
      <small>{t.pixRecHint}</small>
    </div>
  </div>;

  async function checkout(planSlug: string, method: "card" | "pix", pack?: CreditPack) {
    if (busy) return;
    setBusy(`${planSlug}:${method}`);
    setError("");
    setPix(null);
    const payload = pack
      ? { creditPack: true, packId: pack.id, method, currency: locale.currency, ...metaCookies() }
      : { planSlug, method, currency: locale.currency, period, recurring: pixRecurring, ...metaCookies() };
    const pixPlan = lookup.find((p) => p.slug === planSlug);
    const valueCents = pack ? packCents(pack)
      : effOff(totalFor(pixPlan!), effPctFor(planSlug));
    trackMeta("InitiateCheckout", {
      value: valueCents / 100,
      currency: locale.currency.toUpperCase(),
      content_name: pack ? `credit-pack-${pack.id}` : `plan-${planSlug}-${period}`,
    });
    const res = await callAction<{ checkoutUrl?: string } & PixResult>("billing-checkout", payload);
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    // Meio de pagamento engajado (QR exibido ou redirect) = info de
    // pagamento adicionada no funil Meta.
    trackMeta("AddPaymentInfo", {
      value: valueCents / 100, currency: locale.currency.toUpperCase(),
      content_name: pack ? `credit-pack-${pack.id}` : `plan-${planSlug}`,
    });
    // Cartão e PIX Stripe usam a página hospedada (o QR do PIX aparece
    // lá); QR inline só no fallback MercosulPay.
    if (method === "pix" && (res.data.provider !== "stripe" || !res.data.checkoutUrl)) {
      setError(b.hostedError);
      return;
    }
    if (res.data.checkoutUrl) {
      window.location.href = res.data.checkoutUrl;
      return;
    }
    setPix({ plan: planSlug, pack, ...res.data });
  }

  async function copyPix(code: string) {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  // Lookup contra a lista completa — o plano atual pode estar oculto da vitrine.
  const lookup = allPlans ?? plans;
  const current = lookup.find((p) => p.slug === currentPlanSlug) ?? null;
  // Troca em qualquer direção — upgrade e downgrade entram na mesma
  // grade; a flag do card diferencia.
  const changes = current
    ? plans.filter((p) => p.slug !== currentPlanSlug && p.priceCents > 0)
    : [];
  const renewDate = subEnd
    ? new Date(subEnd).toLocaleDateString(locale.lang === "pt" ? "pt-BR" : locale.lang)
    : null;

  function planActions(plan: PlanItem) {
    return <div className="plan-actions">
      <button type="button" className="button button-primary button-small" disabled={busy !== null}
        onClick={() => void checkout(plan.slug, "card")}>
        {busy === `${plan.slug}:card` ? <Loader2 size={14} className="spin" /> : <CreditCard size={14} />}
        {t.card}
      </button>
      {!isIntl && <button type="button" className="button button-glass button-small" disabled={busy !== null}
        onClick={() => void checkout(plan.slug, "pix")}>
        {busy === `${plan.slug}:pix` ? <Loader2 size={14} className="spin" /> : <QrCode size={14} />}
        PIX
      </button>}
    </div>;
  }

  function planCard(plan: PlanItem, flag?: string | null, offPct = 0, offLabel = "") {
    const isFree = plan.priceCents === 0;
    const content = locale.lang === "pt" ? plan.content : (plan.i18n?.[locale.lang] ?? plan.content);
    // Desconto exibido = upgrade (transição) ou primeira compra — nunca os dois.
    const pct = offPct > 0 ? offPct : discountPct;
    const badge = content.badge ?? flag;
    const off = (cents: number) => pct > 0 ? Math.max(100, Math.round(cents * (100 - pct) / 100)) : cents;
    return <article key={plan.slug} className={`plan-card-checkout${plan.featured ? " featured" : ""}`}>
      {badge && <span className="plan-flag">{planText(badge, locale.lang)}</span>}
      <div className="billing-plan-name"><span className="billing-plan-icon" aria-hidden="true">{plan.slug === "king" ? <Crown size={21} /> : plan.featured ? <Sparkles size={21} /> : <Zap size={21} />}</span><h3>{planText(plan.name, locale.lang)}</h3></div>
      <div className="plan-price billing-plan-price">
        {!isFree && pct > 0 && <s className="plan-price-was">{money(priceFor(plan))}</s>}
        <p className="billing-price-main"><span>{sym}</span><strong>{isFree ? num(0) : num(off(priceFor(plan)))}</strong>{!isFree && <small>{t.perMonth}</small>}</p>
      </div>
      {!isFree && pct > 0 && <span className="plan-off-tag">{pct}% {offLabel || t.firstBuy}</span>}
      {!isFree && def.months > 1 && (
        <p className="plan-billed-caption">
          {money(off(totalFor(plan)))} {period === "trimestral" ? t.billedTri : t.billedYear}
        </p>
      )}
      {planCredits[plan.slug] > 0 && <div className="billing-plan-credits"><Zap size={15} aria-hidden="true" /><strong>{planCredits[plan.slug]}</strong> {b.monthlyCredits}</div>}
      {content.description && <p className="plan-tagline">{content.description}</p>}
      {content.features && <details className="plan-more" open
          ref={(el) => { moreRefs.current[plans.indexOf(plan)] = el; }}>
        <summary>{t.seeBenefits}<ChevronDown size={13} /></summary>
        <ul className="plan-features">
          {content.features.filter((f) => f.visible).map((f) => <li key={f.id}><CheckCircle2 size={15} aria-hidden="true" /><span>{f.text}</span></li>)}
        </ul>
      </details>}
      {!isFree && content.cta && <p className="billing-plan-cta">{planText(content.cta, locale.lang)}</p>}
      {isFree ? <p className="plan-current-note">{t.freeNote}</p> : planActions(plan)}
    </article>;
  }

  return <div className="billing-checkout">
    {(plans.length > 0 || current) && <section id="assinaturas" className="billing-subscriptions">
    <div className="billing-section-heading"><span className="billing-section-icon" aria-hidden="true"><Layers3 size={21} /></span><div><h2>{b.plans}</h2><p>{b.plansHint}</p></div></div>
    {hasSubscription && current && <section className="plan-now">
      <div className="plan-now-info">
        <small>{t.yourPlan}</small>
        <strong>{planText(current.name, locale.lang)}</strong>
        <span>
          {subMonths > 1 ? `${money(disc(totalFor(current)))} ${subMonths === 3 ? t.billedTri : t.billedYear}`
            : `${money(priceFor(current))}${t.perMonth}`}
          {planCredits[current.slug] ? ` · ${planCredits[current.slug]} ${t.creditsCycle}` : ""}
          {renewDate ? ` · ${t.renewsIn} ${renewDate}` : ""}
        </span>
      </div>
      <CheckCircle2 size={22} className="plan-now-check" />
    </section>}

    {hasSubscription && changes.length > 0 && <section>
      <h3 className="pack-section-title">{t.changeTitle}</h3>
      <p className="pack-section-sub">{t.changeSub}</p>
      <div className="payment-toggle plan-period-toggle" role="group" aria-label={t.periodGroup}>
        {BILLING_PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
          <CalendarClock size={14} />{periodLabel[p.id]}
          {p.discountPct > 0 && <em className="toggle-off">{p.discountPct}%</em>}
          {p.id === "anual" && <em className="toggle-best">{tp.bestPick}</em>}
        </button>)}
      </div>
      {recToggle}
      <div className="plan-grid plan-grid-upgrades">
        {changes.map((plan) => {
          const isUpgrade = plan.order > (current?.order ?? 0);
          // Desconto por transição — vale só na evolução, não no downgrade.
          const upgPct = isUpgrade ? (upgradeDisc[`${currentPlanSlug}:${plan.slug}`] ?? 0) : 0;
          return planCard(plan, isUpgrade ? t.upgradeFlag : t.downgradeFlag, upgPct, t.upgradeOff);
        })}
      </div>
    </section>}

    {hasSubscription && changes.length === 0 && current
      && lookup.every((p) => p.slug === current.slug || p.order <= current.order) && (
      <p className="auth-success" role="status"><CheckCircle2 size={18} /> {t.topPlan}</p>
    )}

    {!hasSubscription && <>
      <div className="payment-toggle plan-period-toggle" role="group" aria-label={t.periodGroup}>
        {BILLING_PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
          <CalendarClock size={14} />{periodLabel[p.id]}
          {p.discountPct > 0 && <em className="toggle-off">{p.discountPct}%</em>}
          {p.id === "anual" && <em className="toggle-best">{tp.bestPick}</em>}
        </button>)}
      </div>
      {recToggle}
      <div className="plan-grid">
        {plans.map((plan) => planCard(plan, plan.featured ? t.featured : null))}
      </div>
    </>}

    </section>}

    {packs.length > 0 && <section id="creditos" className={`pack-section${hasSubscription ? "" : " pack-section-nosub"}`}>
<div className="billing-section-heading"><span className="billing-section-icon" aria-hidden="true"><Coins size={21} /></span><div><h2>{b.packs}</h2><p>{b.packsHint}</p></div></div>
      <div className="pack-rows">
        {packs.map((pack) => <article key={pack.id} className="pack-row">
          <span className="billing-pack-label">{b.oneOff}</span>
          <div className="pack-amount"><strong>+{pack.credits}</strong><small>{t.packCredits}</small></div>
          <div className="pack-price">
            <strong>{money(packCents(pack))}</strong>
            <small>{money(Math.round(packCents(pack) / pack.credits))}{t.perCredit}</small>
          </div>
          <div className="plan-actions">
            <button type="button" className="button button-primary button-small" disabled={busy !== null}
              onClick={() => void checkout(pack.id, "card", pack)}>
              {busy === `${pack.id}:card` ? <Loader2 size={14} className="spin" /> : <CreditCard size={14} />}
              {t.card}
            </button>
            {!isIntl && <button type="button" className="button button-glass button-small" disabled={busy !== null}
              onClick={() => void checkout(pack.id, "pix", pack)}>
              {busy === `${pack.id}:pix` ? <Loader2 size={14} className="spin" /> : <QrCode size={14} />}
              PIX
            </button>}
          </div>
        </article>)}
      </div>
    </section>}

    {error && <p role="alert" className="auth-error">{error}</p>}

    {pix && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label="PIX"
      onClick={() => { setPix(null); setPaid(null); }}>
      <section className="pix-panel pix-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pix-close" aria-label="×" onClick={() => { setPix(null); setPaid(null); }}>×</button>
        {paid ? (() => {
          const paidPlan = lookup.find((p) => p.slug === (paid.planSlug ?? pix.plan));
          const paidContent = paidPlan && locale.lang !== "pt" ? (paidPlan.i18n?.[locale.lang] ?? paidPlan.content) : paidPlan?.content;
          const feats = paidContent?.features?.filter((f) => f.visible).slice(0, 6) ?? [];
          return <div className="pix-paid" role="status">
            <CheckCircle2 size={42} className="pix-paid-check" />
            <h2>{tc.paidT}</h2>
            <p className="pix-paid-plan">
              {pix.pack ? `+${pix.pack.credits} ${t.packCredits}` : paidPlan ? planText(paidPlan.name, locale.lang) : null}
            </p>
            {(paid.credits ?? 0) > 0 && (
              <span className="paid-credits"><Zap size={13} />+{paid.credits} {tc.paidCredits}</span>
            )}
            {feats.length > 0 && <ul className="paid-benefits">
              {feats.map((f) => <li key={f.id}><CheckCircle2 size={12} />{f.text}</li>)}
            </ul>}
            <Link href="/app/buscar?checkout=1" className="button button-primary button-small">{tc.paidCta}</Link>
          </div>;
        })() : <>
          <h2><QrCode size={18} /> {t.pixPay} {pix.pack ? `+${pix.pack.credits}` : planText(lookup.find((p) => p.slug === pix.plan)?.name ?? "", locale.lang)}</h2>
          {(() => {
            const pp = lookup.find((p) => p.slug === pix.plan);
            const pct = pix.pack ? 0 : effPctFor(pix.plan);
            return <>
              <p className="plan-price pix-price">
                <span>{sym}</span>
                {num(pix.pack ? packCents(pix.pack) : effOff(priceFor(pp!), pct))}
                {!pix.pack && <small>{t.perMonth}</small>}
              </p>
              {!pix.pack && pct > 0 && <span className="plan-off-tag">{pct}% {t.upgradeOff}</span>}
              {!pix.pack && def.months > 1 && (
                <p className="plan-billed-caption">
                  {money(effOff(totalFor(pp!), pct))}
                  {" "}{period === "trimestral" ? t.billedTri : t.billedYear}
                </p>
              )}
            </>;
          })()}
          {pix.qrCodeImage && <Image className="pix-qr" src={pix.qrCodeImage} alt="QR Code PIX" width={210} height={210} unoptimized />}
          {pix.qrCode && <div className="pix-code">
            <code>{pix.qrCode}</code>
            <button type="button" className="button button-glass button-small" onClick={() => void copyPix(pix.qrCode!)}>
              <Copy size={14} />{copied ? t.pixCopied : t.pixCopy}
            </button>
          </div>}
          <p className="seek-meta">
            {t.pixHint}
            {pix.expiresAt && ` ${t.pixValid} ${new Date(pix.expiresAt).toLocaleString()}.`}
            {" "}{pix.pack ? b.packsHint : t.pixAuto}
          </p>
          <p className="pix-waiting"><Loader2 size={13} className="spin" /> {tc.paidChecking}</p>
        </>}
      </section>
    </div>}
  </div>;
}
