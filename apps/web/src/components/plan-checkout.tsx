"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { copyText } from "./toast-host";
import { leaveForCheckout, type CheckoutSelection } from "@/lib/payments/return";
import { receiptCopy } from "@/lib/i18n/checkout-return";
import { PaymentLight } from "./payment-light";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, CheckCircle2, ChevronDown, ChevronRight, Copy, CreditCard, Loader2, Lock, QrCode, Zap, Coins, Layers3 } from "lucide-react";
import { CrownBrandIcon, PercentBadgeIcon, RadarIcon, SeekerMarkIcon } from "./plan-icons";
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

export function PlanCheckout({ plans, allPlans, hasSubscription, currentPlanSlug, discountPct = 0, winbackPct = 0, locale, t,
  subEnd = null, subMonths = 1, subStatus = null, planCredits = {}, packs = CREDIT_PACKS, upgradeDisc = {} }: {
  plans: PlanItem[];
  /** Lista completa (sem filtro de visibilidade) pra resolver o plano atual. */
  allPlans?: PlanItem[];
  hasSubscription: boolean;
  currentPlanSlug: string | null;
  discountPct?: number;
  /** Desconto de reativação (assinatura vencida) — mesma regra do edge. */
  winbackPct?: number;
  /** Desconto de upgrade por transição "de:para" → % (admin). */
  upgradeDisc?: Record<string, number>;
  locale: Locale;
  t: Messages["plansPage"];
  subEnd?: string | null;
  subStatus?: string | null;
  subMonths?: number;
  planCredits?: Record<string, number>;
  packs?: CreditPack[];
}) {
  const router = useRouter();
  const b = getBillingUiMessages(locale.lang);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pix, setPix] = useState<{ plan: string; pack?: CreditPack } & PixResult | null>(null);
  useEffect(() => {
    function reset(e: PageTransitionEvent) {
      if (e.persisted) { setBusy(null); setSheet(null); }
    }
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  const [paid, setPaid] = useState<BillingStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [period, setPeriod] = useState<BillingPeriod>("mensal");
  // PIX de plano: cobranças são SEMPRE com recorrência (Pix Automático)
  // — não há mais toggle na UI.
  const pixRecurring = true;
  // Sheet de checkout: escolha do método antes de pagar (cartão/PIX).
  const [sheet, setSheet] = useState<{ slug: string; pack?: CreditPack; method: "card" | "pix" } | null>(null);

  // Retry restores the selection only. Creating a new payment always requires a click.
  useEffect(() => {
    function retry(event: Event) {
      const choice = (event as CustomEvent<CheckoutSelection>).detail;
      if (!choice || busy || !BILLING_PERIODS.some(p => p.id === choice.period)) return;
      const pack = choice.pack ? packs.find(p => p.id === choice.slug) : undefined;
      if (choice.pack ? !pack : !plans.some(p => p.slug === choice.slug) && choice.slug !== currentPlanSlug) return;
      setPeriod(choice.period);
      setError("");
      setSheet({ slug: choice.slug, pack, method: locale.isBrazil && choice.method === "pix" ? "pix" : "card" });
    }
    window.addEventListener("seeker:retry-payment", retry);
    return () => window.removeEventListener("seeker:retry-payment", retry);
  }, [busy, currentPlanSlug, locale.isBrazil, packs, plans]);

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
    if (!p || !hasSubscription || !current) return Math.max(discountPct, winbackPct);
    return p.order > (current?.order ?? 0)
      ? (upgradeDisc[`${currentPlanSlug}:${slug}`] ?? 0)
      : winbackPct;
  };
  const effOff = (cents: number, pct: number) =>
    pct > 0 ? Math.max(100, Math.round(cents * (100 - pct) / 100)) : cents;
  const periodLabel: Record<BillingPeriod, string> = {
    mensal: t.pMonthly, trimestral: t.pQuarterly, anual: t.pYearly,
  };

  async function checkout(planSlug: string, method: "card" | "pix", pack?: CreditPack): Promise<"redirect" | "pix" | "error" | null> {
    if (busy) return null;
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
    if (!res.ok) { setBusy(null); setError(res.error); return "error"; }
    // Meio de pagamento engajado (QR exibido ou redirect) = info de
    // pagamento adicionada no funil Meta.
    trackMeta("AddPaymentInfo", {
      value: valueCents / 100, currency: locale.currency.toUpperCase(),
      content_name: pack ? `credit-pack-${pack.id}` : `plan-${planSlug}`,
    });
    // Cartão e PIX Stripe usam a página hospedada (o QR do PIX aparece
    // lá); QR inline só no fallback MercosulPay.
    if (method === "pix" && (res.data.provider !== "stripe" || !res.data.checkoutUrl)) {
      setBusy(null);
      setError(b.hostedError);
      return "error";
    }
    if (res.data.checkoutUrl) {
      leaveForCheckout(res.data.checkoutUrl, res.data.reference, false, {
        slug: planSlug, pack: !!pack, method, period, recurring: pixRecurring,
      });
      return "redirect";
    }
    setBusy(null);
    setPix({ plan: planSlug, pack, ...res.data });
    return "pix";
  }

  // Auto-checkout vindo de campanha (e-mail winback): /app/planos?
  // checkout=<slug>&method=card|pix → dispara o checkout direto pra
  // página hospedada do Stripe (desconto aplicado no servidor).
  const autoRef = useRef(false);
  useEffect(() => {
    if (autoRef.current) return;
    const sp = new URLSearchParams(window.location.search);
    const slug = sp.get("checkout");
    if (!slug || !lookup.some((p) => p.slug === slug)) return;
    autoRef.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void checkout(slug, sp.get("method") === "pix" ? "pix" : "card");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Plano escolhido na landing (/app/planos?plano=<slug>) → abre a escolha
  // de pagamento (Pix ou cartão) desse plano. Criar o pagamento ainda
  // exige o clique da pessoa.
  const intentRef = useRef(false);
  useEffect(() => {
    if (intentRef.current) return;
    const slug = new URLSearchParams(window.location.search).get("plano");
    if (!slug || slug === "gratis" || slug === currentPlanSlug) return;
    if (!plans.some((p) => p.slug === slug)) return;
    intentRef.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    setSheet({ slug, method: isIntl ? "card" : "pix" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function copyPix(code: string) {
    await copyText(code, "Código Pix copiado!");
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

  function planActions(plan: PlanItem, cta?: string) {
    return <div className="plan-actions">
      <button type="button" className="button button-primary co-cta" disabled={busy !== null}
        onClick={() => { setError(""); setSheet({ slug: plan.slug, method: isIntl ? "card" : "pix" }); }}>
        {cta?.trim() ? planText(cta, locale.lang) : b.choose}<ChevronRight size={15} aria-hidden="true" />
      </button>
    </div>;
  }

  // Acento por tier — mesmo lugar do "plan-accent" consumido no CSS.
  const tierAccent = (slug: string) =>
    slug === "king" ? "var(--amber)" : slug === "essencial" ? "var(--cyan)" : "var(--violet)";

  function planCard(plan: PlanItem, flag?: string | null, offPct = 0, offLabel = "") {
    const isFree = plan.priceCents === 0;
    const content = locale.lang === "pt" ? plan.content : (plan.i18n?.[locale.lang] ?? plan.content);
    // Desconto exibido = upgrade (transição), reativação ou primeira compra.
    const pct = offPct > 0 ? offPct : Math.max(discountPct, winbackPct);
    const pctLabel = offPct > 0 ? offLabel : winbackPct > discountPct ? b.winbackOff : t.firstBuy;
    const badge = content.badge ?? flag;
    const off = (cents: number) => pct > 0 ? Math.max(100, Math.round(cents * (100 - pct) / 100)) : cents;
    return <article key={plan.slug} className={`plan-card-checkout${plan.featured ? " featured" : ""}`}
      style={{ "--plan-accent": tierAccent(plan.slug) } as CSSProperties}>
      {badge && <span className="plan-flag">{planText(badge, locale.lang)}</span>}
      <div className="billing-plan-name"><span className="billing-plan-icon" aria-hidden="true">{plan.slug === "king" ? <CrownBrandIcon size={21} /> : plan.featured ? <SeekerMarkIcon size={21} /> : <RadarIcon size={21} />}</span><h3>{planText(plan.name, locale.lang)}</h3></div>
      <div className="plan-price billing-plan-price">
        {!isFree && pct > 0 && <s className="plan-price-was">{money(priceFor(plan))}</s>}
        <p className="billing-price-main"><span>{sym}</span><strong>{isFree ? num(0) : num(off(priceFor(plan)))}</strong>{!isFree && <small>{t.perMonth}</small>}</p>
      </div>
      {!isFree && pct > 0 && <span className="plan-off-tag">{pct}% {pctLabel || t.firstBuy}</span>}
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
      {isFree ? <p className="plan-current-note">{t.freeNote}</p> : planActions(plan, content.cta)}
    </article>;
  }

  return <div className="billing-checkout">
    {(plans.length > 0 || current) && <section id="assinaturas" className="billing-subscriptions">
    <div className="billing-section-heading"><span className="billing-section-icon" aria-hidden="true"><Layers3 size={21} /></span><div><h2>{b.plans}</h2><p>{b.plansHint}</p></div></div>
    {hasSubscription && current && (() => {
      const expired = subStatus === "past_due" || subStatus === "expired" || subStatus === "canceled"
        || (subEnd ? new Date(subEnd).getTime() < Date.now() : false);
      return <section className={`plan-now${expired ? " expired" : ""}`}>
        <div className="plan-now-info">
          <small>{expired ? t.planExpired : t.yourPlan}</small>
          <strong>{planText(current.name, locale.lang)}</strong>
          <span>
            {subMonths > 1 ? `${money(disc(totalFor(current)))} ${subMonths === 3 ? t.billedTri : t.billedYear}`
              : `${money(priceFor(current))}${t.perMonth}`}
            {planCredits[current.slug] ? ` · ${planCredits[current.slug]} ${t.creditsCycle}` : ""}
            {renewDate ? ` · ${expired ? t.expiredOn : t.renewsIn} ${renewDate}` : ""}
          </span>
        </div>
        {expired
          ? <button type="button" className="button button-primary plan-now-renew" disabled={busy !== null}
              onClick={() => { setError(""); setSheet({ slug: current.slug, method: isIntl ? "card" : "pix" }); }}>
              {winbackPct > 0 ? `${t.renewPlan} · ${winbackPct}% ${b.winbackOff}` : t.renewPlan}
            </button>
          : <CheckCircle2 size={22} className="plan-now-check" />}
      </section>;
    })()}

    {hasSubscription && changes.length > 0 && <section>
      <h3 className="pack-section-title">{t.changeTitle}</h3>
      <p className="pack-section-sub">{t.changeSub}</p>
      <div className="billing-controls">
        <div className="payment-toggle plan-period-toggle" role="group" aria-label={t.periodGroup}>
          {BILLING_PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
            <CalendarClock size={14} />{periodLabel[p.id]}
            {p.discountPct > 0 && <em className="toggle-off">{p.discountPct}%</em>}
            {p.id === "anual" && <em className="toggle-best">{tp.bestPick}</em>}
          </button>)}
        </div>
      </div>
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
      <div className="billing-controls">
        <div className="payment-toggle plan-period-toggle" role="group" aria-label={t.periodGroup}>
          {BILLING_PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
            <CalendarClock size={14} />{periodLabel[p.id]}
            {p.discountPct > 0 && <em className="toggle-off">{p.discountPct}%</em>}
            {p.id === "anual" && <em className="toggle-best">{tp.bestPick}</em>}
          </button>)}
        </div>
      </div>
      <div className="plan-grid">
        {plans.map((plan) => planCard(plan, plan.featured ? t.featured : null))}
      </div>
    </>}

    </section>}

    {packs.length > 0 && <section id="creditos" className={`pack-section${hasSubscription ? "" : " pack-section-nosub"}`}>
<div className="billing-section-heading"><span className="billing-section-icon" aria-hidden="true"><Coins size={21} /></span><div><h2>{b.packs}</h2><p>{b.packsHint}</p></div></div>
      <div className="pack-grid">
        {packs.map((pack) => <article key={pack.id} className="pack-tile">
          <div className="pack-tile-top"><span className="pack-tile-ico" aria-hidden="true"><Coins size={20} /></span><span className="billing-pack-label">{b.oneOff}</span></div>
          <strong className="pack-tile-credits">+{pack.credits}<small>{t.packCredits}</small></strong>
          <div className="pack-price">
            <strong>{money(packCents(pack))}</strong>
            <small>{money(Math.round(packCents(pack) / pack.credits))}{t.perCredit}</small>
          </div>
          <button type="button" className="button button-primary co-cta" disabled={busy !== null}
            onClick={() => { setError(""); setSheet({ slug: pack.id, pack, method: isIntl ? "card" : "pix" }); }}>
            {b.choose}<ChevronRight size={15} aria-hidden="true" />
          </button>
        </article>)}
      </div>
    </section>}

    {error && !sheet && <p role="alert" className="auth-error">{error}</p>}

    {sheet && (() => {
      const sPlan = sheet.pack ? null : (lookup.find((p) => p.slug === sheet.slug) ?? null);
      const sContent = sPlan ? (locale.lang === "pt" ? sPlan.content : (sPlan.i18n?.[locale.lang] ?? sPlan.content)) : null;
      const sFeats = sContent?.features?.filter((f) => f.visible).slice(0, 5) ?? [];
      const sPct = sheet.pack ? 0 : effPctFor(sheet.slug);
      const sCents = sheet.pack ? packCents(sheet.pack) : sPlan ? effOff(totalFor(sPlan), sPct) : 0;
      const sTitle = sheet.pack ? `+${sheet.pack.credits} ${t.packCredits}` : sPlan ? planText(sPlan.name, locale.lang) : "";
      const sIcon = sheet.pack ? <Coins size={24} /> : sheet.slug === "king" ? <CrownBrandIcon size={24} /> : sPlan?.featured ? <SeekerMarkIcon size={24} /> : <RadarIcon size={24} />;
      const sAccent = sheet.pack ? "var(--warn2)" : tierAccent(sheet.slug);
      const pay = async () => {
        const outcome = await checkout(sheet.slug, sheet.method, sheet.pack);
        if (outcome === "pix") setSheet(null);
      };
      return <Dialog.Root open onOpenChange={open => { if (!open && !busy) setSheet(null); }}>
        <Dialog.Portal><Dialog.Overlay className="co-overlay">
        <Dialog.Content className="co-sheet" aria-busy={!!busy} style={{ "--plan-accent": sAccent } as CSSProperties}>
          <Dialog.Close className="co-close" aria-label={receiptCopy[locale.lang].close} disabled={busy !== null}>×</Dialog.Close>
          {busy && <PaymentLight />}
          <header className="co-head">
            <span className="co-ico" aria-hidden="true">{sIcon}</span>
            <Dialog.Title>{sTitle}</Dialog.Title>
            <Dialog.Description>{sheet.pack
              ? `${money(sCents)} · ${b.oneOff}`
              : `${money(sCents)} ${b.todayThen} ${periodLabel[period].toLowerCase()}`}</Dialog.Description>
          </header>
          {(sFeats.length > 0 || sheet.pack) && <ul className="co-block co-benefits">
            {sheet.pack
              ? <>
                <li><CheckCircle2 size={15} aria-hidden="true" /><span>{b.packsHint}</span></li>
                <li><CheckCircle2 size={15} aria-hidden="true" /><span>{money(Math.round(packCents(sheet.pack) / sheet.pack.credits))}{t.perCredit}</span></li>
              </>
              : sFeats.map((f) => <li key={f.id}><CheckCircle2 size={15} aria-hidden="true" /><span>{f.text}</span></li>)}
          </ul>}
          <PaymentChoices locale={locale} method={sheet.method} busy={!!busy}
            onSelect={method => setSheet({ ...sheet, method })} />
          {sheet.method === "pix" && !sheet.pack && <PixAutoRenewToggle locale={locale} disabled={!!busy} />}
          {error && <p role="alert" className="auth-error">{error}</p>}
          <button type="button" className="co-pay" disabled={busy !== null} onClick={() => void pay()}>
            {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : null}
            {busy ? b.processing : `${b.pay} ${money(sCents)}`}
          </button>
          <p className="co-note"><Lock size={11} aria-hidden="true" /> {b.secureNote}</p>
        </Dialog.Content>
        </Dialog.Overlay></Dialog.Portal>
      </Dialog.Root>;
    })()}

    {pix && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label="PIX"
      onClick={() => { setPix(null); setPaid(null); }}>
      <section className="pix-panel pix-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pix-close" aria-label="×" onClick={() => { setPix(null); setPaid(null); }}>×</button>
        {paid ? (() => {
          const paidPlan = lookup.find((p) => p.slug === (paid.planSlug ?? pix.plan));
          const paidContent = paidPlan && locale.lang !== "pt" ? (paidPlan.i18n?.[locale.lang] ?? paidPlan.content) : paidPlan?.content;
          const feats = paidContent?.features?.filter((f) => f.visible).slice(0, 6) ?? [];
          const pp = lookup.find((p) => p.slug === pix.plan);
          const pct = pix.pack ? 0 : effPctFor(pix.plan);
          const paidCents = pix.pack ? packCents(pix.pack) : pp ? effOff(priceFor(pp), pct) : 0;
          return <div className="pix-paid co-aurora" role="status">
            <PaymentLight confirmed />
            <span className="co-check" aria-hidden="true"><Check size={26} /></span>
            <h2>{tc.paidT}</h2>
            <p className="pix-paid-plan">
              {pix.pack ? `+${pix.pack.credits} ${t.packCredits}` : paidPlan ? planText(paidPlan.name, locale.lang) : null}
            </p>
            <div className="co-receipt">
              <div><span>{b.receiptPaid}</span><strong>{money(paidCents)}</strong></div>
              <div><span>{b.receiptMethod}</span><strong>PIX</strong></div>
              {(paid.credits ?? 0) > 0 && <div><span>{tc.paidCredits}</span><strong>+{paid.credits}</strong></div>}
              {pix.reference && <div><span>{b.receiptOrder}</span>
                <strong className="co-order">{pix.reference.slice(0, 8).toUpperCase()}
                  <button type="button" className="co-copy" aria-label={t.pixCopy}
                    onClick={() => void copyPix(pix.reference!)}>
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </strong></div>}
            </div>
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

// Só visual por enquanto: a cobrança recorrente no PIX ainda não está ligada ao checkout.
export function PixAutoRenewToggle({ locale, disabled }: { locale: Locale; disabled?: boolean }) {
  const b = getBillingUiMessages(locale.lang);
  const [on, setOn] = useState(true);
  return <div className="co-block co-autorenew">
    <CalendarClock size={17} className="co-m-ico" aria-hidden="true" />
    <span id="co-autorenew-label"><strong>{b.pixAutoTitle}</strong><small>{b.pixAutoHint}</small></span>
    <button type="button" role="switch" aria-checked={on} aria-labelledby="co-autorenew-label" disabled={disabled}
      className={on ? "co-switch on" : "co-switch"} onClick={() => setOn(v => !v)}>
      <span aria-hidden="true" />
    </button>
  </div>;
}

export function PaymentChoices({ locale, method, busy, onSelect }: {
  locale: Locale; method: "card" | "pix"; busy: boolean;
  onSelect: (method: "card" | "pix") => void;
}) {
  const { pricing, plansPage } = getMessages(locale.lang);
  const b = getBillingUiMessages(locale.lang);
  const choices = [
    { key: "card", label: plansPage.card, hint: b.payCardHint, icon: CreditCard },
    { key: "pix", label: "PIX", hint: b.payPixHint, icon: QrCode },
  ] as const;
  return <div className="co-block co-methods" role="radiogroup" aria-label={pricing.payGroup}>
    {choices.filter(option => option.key === "card" || locale.isBrazil).map(({ key, label, hint, icon: Icon }) => (
      <button type="button" role="radio" disabled={busy} key={key} aria-checked={method === key}
        tabIndex={method === key ? 0 : -1}
        className={method === key ? "co-method on" : "co-method"}
        onKeyDown={e => {
          if (locale.isBrazil && ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            onSelect(key === "card" ? "pix" : "card");
            e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[aria-checked="false"]')?.focus();
          }
        }}
        onClick={() => onSelect(key)}>
        <span className="co-radio" aria-hidden="true" /><Icon size={17} className="co-m-ico" aria-hidden="true" />
        <span><strong>{label}</strong><small>{hint}</small></span>
      </button>
    ))}
  </div>;
}
