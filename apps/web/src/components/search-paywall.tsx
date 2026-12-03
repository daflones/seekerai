"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, CheckCircle2, Copy, CreditCard, Loader2, QrCode, Zap } from "lucide-react";

import { callAction } from "@/lib/app-client";
import { metaCookies, trackMeta } from "@/lib/meta";
import { formatMoney, type Currency, type Locale } from "@/lib/i18n/shared";
import { getMessages } from "@/lib/i18n/messages";
import type { BillingStatus } from "./checkout-success";

interface OfferPlan {
  slug: string;
  name: string;
  featured: boolean;
  cta: string;
  priceCents: number;
  wasCents: number | null;
}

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
  const tp = tm.plansPage;
  const tc = tm.common;
  const isIntl = !loc.isBrazil;
  const money = (cents: number) => formatMoney(cents, offers?.currency ?? loc.currency, lang);

  useEffect(() => {
    let stop = false;
    fetch("/api/plans-public", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Offers | null) => { if (!stop && data?.plans?.length) setOffers(data); })
      .catch(() => {});
    return () => { stop = true; };
  }, []);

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
    setBusy(null);
    if (!res.ok) { setError(res.error); return; }
    trackMeta("AddPaymentInfo", {
      content_name: kind === "pack" ? `credit-pack-${id}` : `plan-${id}`,
    });
    beforeCheckout();
    // Cartão e PIX Stripe: o QR do PIX é exibido na página hospedada —
    // ao voltar pro /app a busca salva retoma sozinha. QR inline só no
    // fallback MercosulPay (pix_provider=mercosulpay).
    if (res.data.checkoutUrl) {
      window.location.href = res.data.checkoutUrl;
      return;
    }
    setPix({ id, kind, credits, ...res.data });
  }

  async function copyPix(code: string) {
    await navigator.clipboard.writeText(code).catch(() => {});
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

  if (!offers) return null;
  const packs = offers.packs ?? [];

  return <>
    <div className="upsell-plans">
      {offers.plans.map((p) => {
        const key = `plan:${p.slug}`;
        const isOpen = open === key;
        return <div key={p.slug} className={`cta-plan upsell-plan upsell-pick${p.featured ? " is-featured" : ""}${isOpen ? " is-open" : ""}`}>
          {p.featured && <span className="upsell-flag">{tp.featured}</span>}
          <button type="button" className="upsell-head" aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : key)}>
            <strong>{p.name}</strong>
            <span className="cta-plan-price">
              {p.wasCents != null && <s className="cta-plan-was">{money(p.wasCents)}</s>}
              {money(p.priceCents)}<small>{tp.perMonth}</small>
            </span>
            {offers.discountPct > 0 && <em className="upsell-off">{offers.discountPct}% {tp.firstBuy}</em>}
            <em className="upsell-cta">{p.cta} <ArrowUpRight size={12} /></em>
          </button>
          {isOpen && methods(p.slug, "plan")}
        </div>;
      })}
    </div>

    {packs.length > 0 && <section className="seek-packs">
      <p className="seek-tut-steps">{tp.packNoSubT}</p>
      <p className="seek-tut-sub seek-packs-sub">{tp.packNoSubP}</p>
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
              <em className="upsell-cta">{t.buyNow} <ArrowUpRight size={12} /></em>
            </button>
            {isOpen && methods(pk.id, "pack", pk.credits)}
          </div>;
        })}
      </div>
    </section>}

    {error && <p role="alert" className="auth-error">{error}</p>}

    {pix && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label="PIX"
      onClick={() => { setPix(null); setPaid(null); }}>
      <section className="pix-panel pix-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pix-close" aria-label="×" onClick={() => { setPix(null); setPaid(null); }}>×</button>
        {paid ? <div className="pix-paid" role="status">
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
            {" "}{tp.pixAuto}
          </p>
          <p className="pix-waiting"><Loader2 size={13} className="spin" /> {tc.paidChecking}</p>
        </>}
      </section>
    </div>}
  </>;
}
