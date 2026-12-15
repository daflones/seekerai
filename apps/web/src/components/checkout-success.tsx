"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Clock3, Loader2, X, Zap } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { receiptCopy } from "@/lib/i18n/checkout-return";
import { getMessages } from "@/lib/i18n/messages";
import { formatMoney, type Currency, type Lang } from "@/lib/i18n/shared";
import { planText } from "@/lib/catalog-i18n";
import { cleanOrigin, clearAttempt, readAttempt, returnState, type ReturnState, type CheckoutSelection } from "@/lib/payments/return";
import { clearPendingSearch, readPendingSearch } from "./pending-search-resume";
import { PaymentLight } from "./payment-light";

export interface BillingStatus {
  status: string | null;
  active: boolean;
  planSlug: string | null;
  planName: string | null;
  credits: number | null;
  saldo: number;
  purchaseName?: string | null;
  reason?: string | null;
  amount?: number | null;
  currency?: Currency | null;
}

type Receipt = { selection?: CheckoutSelection; ref: string; cancel: boolean; resume: boolean; offset: number; from: string };

function returning(back: boolean): Receipt | null {
  const url = new URL(location.href);
  const saved = readAttempt();
  const code = url.searchParams.get("checkout");
  const hosted = ["/app", "/app/planos"].includes(url.pathname) &&
    (code === "sucesso" || code === "creditos" || code === "cancelado");
  const origin = cleanOrigin(url.pathname + url.search + url.hash);
  if (!hosted && !(back && saved?.from === origin)) return null;
  const ref = url.searchParams.get("session_id") || url.searchParams.get("external_reference") || saved?.ref || "";
  return {
    selection: ref && saved?.ref === ref ? saved.selection : undefined,
    ref, offset: saved?.offset ?? 0, from: saved?.from ?? url.pathname, cancel: !hosted || code === "cancelado",
    resume: !!saved?.resume && !!readPendingSearch(),
  };
}

// Mounted once in the app shell, so restoring the originating screen doesn't
// replace the animated sheet. Also catches the browser's own Back button.
export function CheckoutReturn({ lang }: { lang: Lang }) {
  const pathname = usePathname();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const router = useRouter();
  useEffect(() => {
    function open(back: boolean) {
      const item = returning(back);
      if (!item) return;
      setReceipt(item);
      if (location.pathname + location.search + location.hash !== item.from)
        router.replace(item.from, { scroll: false });
    }
    const show = (event: PageTransitionEvent) => { if (event.persisted) open(true); };
    open((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward");
    window.addEventListener("pageshow", show);
    return () => window.removeEventListener("pageshow", show);
  }, [router]);
  useEffect(() => {
    if (!receipt || !receipt.offset || pathname !== receipt.from.split(/[?#]/)[0]) return;
    const frame = requestAnimationFrame(() => window.scrollTo({ top: receipt.offset, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [receipt, pathname]);
  if (!receipt) return null;
  return <ReturnSheet lang={lang} receipt={receipt} close={resume => {
    clearAttempt();
    if (!resume && receipt.resume) clearPendingSearch();
    setReceipt(null);
    if (resume) router.replace("/app/buscar?checkout=1");
  }} />;
}

function ReturnSheet({ lang, receipt, close }: { lang: Lang; receipt: Receipt; close: (resume: boolean) => void }) {
  const [state, setState] = useState<ReturnState>("checking");
  const [data, setData] = useState<BillingStatus | null>(null);
  const router = useRouter();
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;

    async function check() {
      let current: BillingStatus | null = null;
      if (receipt.ref) {
        try {
          const result = await fetch(`/api/billing-status?ref=${encodeURIComponent(receipt.ref)}`, {
            cache: "no-store", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
          });
          if (result.ok) current = await result.json() as BillingStatus;
        } catch { /* A network error is not a decline. */ }
      }
      if (abort.signal.aborted) return;
      // A browser back navigation can race a successful webhook. Check again before
      // showing an abandoned payment, and never classify a network failure as a decline.
      const next = returnState(current?.status ?? null, receipt.cancel && checks >= 2);
      if (next !== "checking") {
        setData(current);
        setState(next);
        if (next === "paid") router.refresh();
        return;
      }
      if (!receipt.ref || ++checks >= 5) setState("waiting");
      if (receipt.ref && checks < 45) timer = setTimeout(check, checks < 5 ? 1800 : 4000);
    }
    void check();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [receipt, router]);

  const retry = receipt.selection && receipt.from.split(/[?#]/)[0] === "/app/planos" ? () => {
    close(false);
    requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("seeker:retry-payment", { detail: receipt.selection })));
  } : undefined;
  return <PaymentResult retry={retry} lang={lang} state={state} data={data} resume={receipt.resume} close={close} />;
}

export function PaymentResult({ lang, state, data, resume, close, retry }: {
  retry?: () => void;
  lang: Lang; state: ReturnState; data: BillingStatus | null; resume: boolean; close: (resume: boolean) => void;
}) {
  const t = receiptCopy[lang];
  const b = getBillingUiMessages(lang);
  const { common, dash } = getMessages(lang);
  const success = state === "paid";
  const failed = state === "failed" || state === "cancelled";
  const title = state === "waiting" ? t.wait : t[state];
  const reason = data?.reason ? dash.payFailReasons[data.reason as keyof typeof dash.payFailReasons] : null;
  const description = success ? t.complete
    : state === "failed" ? (reason || t.failBody) : state === "cancelled" ? t.cancelBody
    : state === "waiting" ? t.waiting : common.paidChecking;
  const Icon = success ? Check : failed ? X : state === "waiting" ? Clock3 : Loader2;
  return <Dialog.Root open onOpenChange={open => { if (!open) close(false); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="co-overlay co-return-overlay">
        <Dialog.Content className="co-sheet co-return" data-result={state}>
          <Dialog.Close className="co-close" aria-label={t.close}><X size={16} /></Dialog.Close>
          <div className="co-head" role="status" aria-live="polite" aria-atomic="true">
            <span className="co-result-icon" key={state}><Icon className={state === "checking" ? "spin" : undefined} size={31} aria-hidden="true" /></span>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description>{description}</Dialog.Description>
          </div>
          {success && data && <div className="co-receipt">
            <div><span>{data.purchaseName ? planText(data.purchaseName, lang) : b.packs}</span></div>
            {data.amount != null && data.currency && <div><span>{b.receiptPaid}</span><strong>{formatMoney(data.amount, data.currency, lang)}</strong></div>}
            {!!data.credits && <div><span>{common.paidCredits}</span><strong>+{data.credits}</strong></div>}
            <div><span>{t.balance}</span><strong><Zap size={14} /> {data.saldo}</strong></div>
          </div>}
          {failed && retry && <button type="button" className="co-pay" onClick={retry}>{t.retry}</button>}
          {success && resume && <button className="co-pay" onClick={() => close(true)}>{t.resume}</button>}
          <Dialog.Close className="co-dismiss">{t.close}</Dialog.Close>
          <PaymentLight confirmed={success || failed} />
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>;
}
