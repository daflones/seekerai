"use client";

import { leaveForCheckout } from "@/lib/payments/return";
import { copyText } from "./toast-host";
import { PaymentLight } from "./payment-light";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Copy, CreditCard, Loader2, QrCode, Zap } from "lucide-react";

import type { OfferPlan } from "@/lib/plans/offers";
import { callAction } from "@/lib/app-client";
import { metaCookies, trackMeta } from "@/lib/meta";
import { formatMoney, type Currency, type Locale } from "@/lib/i18n/shared";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { getMessages } from "@/lib/i18n/messages";
import type { BillingStatus } from "./checkout-success";


interface OfferPack {
  id: string;
  credits: number;
  priceCents: number;
}

interface Offers {
  plans: OfferPlan[];
  packs?: OfferPack[];
  discountPct: number;
  currency: Currency;
  isBrazil: boolean;
}

interface PixResult {
  provider?: string;
  reference?: string;
  qrCode?: string | null;
  qrCodeImage?: string | null;
  expiresAt?: string | null;
  error?: string;
}

// Checkout completo dentro do modal da busca: cards de plano e pacotes de
// crédito no estilo da oferta — clicar abre a escolha Cartão/PIX no próprio
// card. Cartão vai pro checkout hospedado (Stripe/MP); PIX gera o QR aqui
// e o polling confirma — onPaid dispara a busca pendente na hora.
export function SearchPaywall({ loc, t, initialOpen = null, onPaid, beforeCheckout }: {
  loc: Locale;
  t: { payHow: string; buyNow: string };
  /** Card que já abre expandido — "plan:pro" quando veio da landing. */
  initialOpen?: string | null;
  onPaid: () => void;
  beforeCheckout: () => void;
}) {
  const [offerLoad, setOfferLoad] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [offers, setOffers] = useState<Offers | null>(null);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pix, setPix] = useState<{ id: string; kind: "plan" | "pack"; credits?: number } & PixResult | null>(null);
  const [paid, setPaid] = useState<BillingStatus | null>(null);
  const [copied, setCopied] = useState(false);
  // Recorrência PIX (Pix Automático) — ligada por padrão nos planos.
  const [pixRecurring, setPixRecurring] = useState(true);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;

  const lang = loc.lang;
  const tm = getMessages(lang);
  const b = getBillingUiMessages(lang);
  const tp = tm.plansPage;
  const tc = tm.common;
  const isIntl = !loc.isBrazil;
  const money = (cents: number) => formatMoney(cents, offers?.currency ?? loc.currency, lang);

  useEffect(() => {
    let stop = false;
    setOfferLoad("loading");
    fetch("/api/plans-public", { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("offers"); return r.json(); })
      .then((data: Offers) => {
        if (stop) return;
        if (!Array.isArray(data?.plans) || (data.packs !== undefined && !Array.isArray(data.packs))) throw new Error("offers");
        setOffers(data);
        setOfferLoad("ready");
      })
      .catch(() => { if (!stop) setOfferLoad("error"); });
    return () => { stop = true; };
  }, [attempt, lang]);

  // Polling da confirmação PIX — mesmo contrato do checkout de planos.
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
          if (data.status === "paid") {
            setPaid(data);
            // Purchase vem do webhook (CAPI, event_id=payment.id) —
            // disparar no cliente contava em dobro no Meta.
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

  // Pago dentro do modal: a busca pendente dispara sozinha — o painel de
  // sucesso fica visível um instante pra pessoa ver a confirmação.
  useEffect(() => {
    if (!paid) return;
    const timer = setTimeout(() => onPaidRef.current(), 2000);
    return () => clearTimeout(timer);
  }, [paid]);

  async function checkout(kind: "plan" | "pack", id: string, method: "card" | "pix", credits?: number) {
    if (busy) return;
    setBusy(`${id}:${method}`);
    setError("");
    setPix(null);
    const payload = kind === "pack"
      ? { creditPack: true, packId: id, method, currency: loc.currency, ...metaCookies() }
      : { planSlug: id, method, currency: loc.currency, period: "mensal", recurring: pixRecurring, ...metaCookies() };
    trackMeta("InitiateCheckout", {
      content_name: kind === "pack" ? `credit-pack-${id}` : `plan-${id}-mensal`,
    });
    const res = await callAction<{ checkoutUrl?: string } & PixResult>("billing-checkout", payload);
    if (!res.ok) { setBusy(null); setError(res.error); return; }
    trackMeta("AddPaymentInfo", {
      content_name: kind === "pack" ? `credit-pack-${id}` : `plan-${id}`,
    });
    beforeCheckout();
    // Cartão e PIX Stripe: o QR do PIX é exibido na página hospedada —
    // ao voltar pro /app a busca salva retoma sozinha. QR inline só no
    // fallback MercosulPay (pix_provider=mercosulpay).
    if (method === "pix" && (res.data.provider !== "stripe" || !res.data.checkoutUrl)) {
      setBusy(null);
      setError(b.hostedError);
      return;
    }
    if (res.data.checkoutUrl) {
      leaveForCheckout(res.data.checkoutUrl, res.data.reference, true);
      return;
    }
    setBusy(null);
    setPix({ id, kind, credits, ...res.data });
  }

  async function copyPix(code: string) {
    await copyText(code, "Código Pix copiado!");
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function methods(id: string, kind: "plan" | "pack", credits?: number) {
    return <div className="upsell-methods" role="group" aria-label={t.payHow}>
      <span className="upsell-how">{t.payHow}</span>
      <div className="upsell-method-btns">
        <button type="button" className="button button-primary button-small" disabled={busy !== null}
          onClick={() => void checkout(kind, id, "card", credits)}>
          {busy === `${id}:card` ? <Loader2 size={14} className="spin" /> : <CreditCard size={14} />}
          {tp.card}
        </button>
        {!isIntl && <button type="button" className="button button-glass button-small" disabled={busy !== null}
          onClick={() => void checkout(kind, id, "pix", credits)}>
          {busy === `${id}:pix` ? <Loader2 size={14} className="spin" /> : <QrCode size={14} />}
          PIX
        </button>}
      </div>
      {kind === "plan" && !isIntl && <div className="pix-rec pix-rec-inline">
        <button type="button" role="switch" aria-checked={pixRecurring} aria-label={tp.pixRec}
          className={`cred-switch${pixRecurring ? " on" : ""}`}
          onClick={() => setPixRecurring(!pixRecurring)}><span /></button>
        <div className="pix-rec-text">
          <strong>{tp.pixRec}</strong>
          <small>{tp.pixRecHint}</small>
        </div>
      </div>}
    </div>;
  }

  if (offerLoad === "loading") return <p className="billing-loading" role="status"><Loader2 size={20} className="spin" />{b.loading}</p>;
  if (offerLoad === "error" || !offers) return <div className="billing-load-error" role="alert"><p>{b.loadError}</p><button type="button" className="button button-glass button-small" onClick={() => setAttempt(value => value + 1)}>{b.retry}</button></div>;
  const packs = offers.packs ?? [];
  const showPacks = (packs.length > 0 && (open === "credits" || open?.startsWith("pack:"))) || offers.plans.length === 0;
  if (!packs.length && !offers.plans.length) return <p className="billing-loading" role="status">{b.empty}</p>;

  return <div className="billing-offers">
    <div className="billing-offer-switch" role="group" aria-label={b.offerReady}>
      {offers.plans.length > 0 && <button type="button" aria-pressed={!showPacks} onClick={() => setOpen("plans")}>{b.plans}</button>}
      {packs.length > 0 && <button type="button" aria-pressed={Boolean(showPacks)} onClick={() => setOpen("credits")}>{b.packs}</button>}
    </div>
    <p className="billing-offer-hint">{showPacks ? b.packsHint : b.plansHint}</p>
    {!showPacks && <div className="upsell-plans">
      {offers.plans.map((p) => {
        const key = `plan:${p.slug}`;
        const isOpen = open === key;
        return <div key={p.slug} className={`cta-plan upsell-plan upsell-pick${p.featured ? " is-featured" : ""}${isOpen ? " is-open" : ""}`}>
          {(p.content?.badge ?? (p.featured ? tp.featured : "")) && <span className="upsell-flag">{p.content?.badge ?? tp.featured}</span>}
          <button type="button" className="upsell-head" aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : key)}>
            <strong>{p.name}</strong>
            <span className="cta-plan-price">
              {p.wasCents != null && <s className="cta-plan-was">{money(p.wasCents)}</s>}
              {money(p.priceCents)}<small>{tp.perMonth}</small>
            </span>
            {offers.discountPct > 0 && <em className="upsell-off">{offers.discountPct}% {tp.firstBuy}</em>}
            {p.content?.description && <span className="billing-offer-description">{p.content.description}</span>}
            {p.creditsPerCycle != null && p.creditsPerCycle > 0 && <span className="billing-offer-credits"><Zap size={13} aria-hidden="true" />{p.creditsPerCycle} {b.monthlyCredits}</span>}
            <em className="upsell-cta">{p.cta} {isOpen && <CheckCircle2 size={15} />}</em>
          </button>
          {p.content?.features.some(feature => feature.visible) && <details className="billing-offer-benefits"><summary>{tp.seeBenefits}</summary><ul>{p.content.features.filter(feature => feature.visible).map(feature => <li key={feature.id}><CheckCircle2 size={14} aria-hidden="true" /><span>{feature.text}</span></li>)}</ul></details>}
        </div>;
      })}
    </div>}
    {!showPacks && (() => { const selected = offers.plans.find(plan => open === `plan:${plan.slug}`); return selected ? <section className="billing-selected-payment" aria-busy={!!busy}>{busy && <PaymentLight />}<h3>{selected.name} <span>{money(selected.priceCents)}{tp.perMonth}</span></h3>{methods(selected.slug, "plan")}</section> : null; })()}

    {showPacks && packs.length > 0 && <section className="seek-packs">
      <div className="upsell-plans">
        {packs.map((pk) => {
          const key = `pack:${pk.id}`;
          const isOpen = open === key;
          return <div key={pk.id} className={`cta-plan upsell-plan upsell-pick${isOpen ? " is-open" : ""}`}>
            <button type="button" className="upsell-head" aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : key)}>
              <strong>+{pk.credits} {tp.packCredits}</strong>
              <span className="cta-plan-price">
                {money(pk.priceCents)}
                <small>· {money(Math.round(pk.priceCents / pk.credits))}{tp.perCredit}</small>
              </span>
              <em className="upsell-cta">{t.buyNow} {isOpen && <CheckCircle2 size={15} />}</em>
            </button>

          </div>;
        })}
      </div>
      {(() => { const selected = packs.find(pack => open === `pack:${pack.id}`); return selected ? <section className="billing-selected-payment" aria-busy={!!busy}>{busy && <PaymentLight />}<h3>+{selected.credits} {tp.packCredits} <span>{money(selected.priceCents)}</span></h3>{methods(selected.id, "pack", selected.credits)}</section> : null; })()}
    </section>}

    {error && <p role="alert" className="auth-error">{error}</p>}

    {pix && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label="PIX"
      onClick={() => { setPix(null); setPaid(null); }}>
      <section className="pix-panel pix-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pix-close" aria-label="×" onClick={() => { setPix(null); setPaid(null); }}>×</button>
        {paid ? <div className="pix-paid" role="status">
          <PaymentLight confirmed />
          <CheckCircle2 size={42} className="pix-paid-check" />
          <h2>{tc.paidT}</h2>
          <p className="pix-paid-plan">
            {pix.kind === "pack" ? `+${pix.credits} ${tp.packCredits}` : offers.plans.find((p) => p.slug === pix.id)?.name}
          </p>
          {(paid.credits ?? 0) > 0 && (
            <span className="paid-credits"><Zap size={13} />+{paid.credits} {tc.paidCredits}</span>
          )}
          <button type="button" className="button button-primary button-small" onClick={() => onPaidRef.current()}>
            {tc.paidCta}
          </button>
        </div> : <>
          <h2><QrCode size={18} /> {tp.pixPay} {pix.kind === "pack" ? `+${pix.credits}` : offers.plans.find((p) => p.slug === pix.id)?.name}</h2>
          {pix.qrCodeImage && <Image className="pix-qr" src={pix.qrCodeImage} alt="QR Code PIX" width={210} height={210} unoptimized />}
          {pix.qrCode && <div className="pix-code">
            <code>{pix.qrCode}</code>
            <button type="button" className="button button-glass button-small" onClick={() => void copyPix(pix.qrCode!)}>
              <Copy size={14} />{copied ? tp.pixCopied : tp.pixCopy}
            </button>
          </div>}
          <p className="seek-meta">
            {tp.pixHint}
            {pix.expiresAt && ` ${tp.pixValid} ${new Date(pix.expiresAt).toLocaleString()}.`}
            {" "}{pix.kind === "pack" ? b.packsHint : tp.pixAuto}
          </p>
          <p className="pix-waiting"><Loader2 size={13} className="spin" /> {tc.paidChecking}</p>
        </>}
      </section>
    </div>}
  </div>;
}
