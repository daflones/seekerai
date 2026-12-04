"use client";

import { useState } from "react";
import Link from "next/link";
import { Coins } from "lucide-react";
import { useRouter } from "next/navigation";
import { parseLocaleTag, type Locale } from "@/lib/i18n/shared";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { UpgradeModal } from "./upgrade-modal";

export function isCreditsError(message: string): boolean {
  return /insufficient|cr[eé]ditos?\s+insuficientes/i.test(message);
}

// Subscription status does not determine whether one-off credits can be used.
// Legacy trial/expired props remain accepted by existing callers.
export function OutOfCredits({ lang, loc, onPaid, beforeCheckout }: {
  lang: string; loc?: Locale; trial?: boolean; expired?: boolean; onPaid?: () => void; beforeCheckout?: () => void;
}) {
  const locale = loc ?? parseLocaleTag(lang);
  const b = getBillingUiMessages(locale.lang);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return <>
    <div className="no-credits billing-credit-notice" role="alert">
      <Coins size={21} aria-hidden="true" />
      <div className="no-credits-body"><strong>{b.insufficientTitle}</strong><p>{b.insufficientBody}</p>
        <div className="billing-notice-actions"><button type="button" className="button button-primary button-small" onClick={() => setOpen(true)}>{b.addCredits}</button><Link href="/app/planos">{b.learnMore}</Link></div>
      </div>
    </div>
    {open && <UpgradeModal loc={locale} initialOpen="credits" beforeCheckout={beforeCheckout} onClose={() => setOpen(false)} onPaid={() => { router.refresh(); onPaid?.(); }} />}
  </>;
}
