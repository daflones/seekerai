"use client";

import { useEffect } from "react";
import { readAttempt } from "@/lib/payments/return";
import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { getMessages } from "@/lib/i18n/messages";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import type { Locale } from "@/lib/i18n/shared";
import { SearchPaywall } from "./search-paywall";

export function UpgradeModal({ loc, title, sub, initialOpen = null, onClose, onPaid, beforeCheckout }: {
  loc: Locale;
  title?: string;
  sub?: string;
  initialOpen?: string | null;
  onClose: () => void;
  onPaid: () => void;
  beforeCheckout?: () => void;
}) {
  const router = useRouter();
  // A cached page can still contain the paywall when Back restores it.
  useEffect(() => {
    function restore(e: PageTransitionEvent) {
      if (e.persisted && readAttempt()) onClose();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [onClose]);
  const ts = getMessages(loc.lang).seek;
  const b = getBillingUiMessages(loc.lang);
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="billing-overlay" />
      <Dialog.Content className="billing-dialog">
        <header className="billing-dialog-header">
          <span className="billing-symbol" aria-hidden="true"><Sparkles size={23} /></span>
          <div><span className="billing-eyebrow">{b.offerReady}</span><Dialog.Title>{title ?? b.modalTitle}</Dialog.Title><Dialog.Description>{sub ?? b.modalBody}</Dialog.Description></div>
          <Dialog.Close className="billing-close" aria-label={ts.tutClose}><X size={20} /></Dialog.Close>
        </header>
        <SearchPaywall loc={loc} t={{ payHow: ts.payHow, buyNow: ts.buyNow }} initialOpen={initialOpen}
          beforeCheckout={() => beforeCheckout?.()} onPaid={() => { onClose(); router.refresh(); onPaid(); }} />
        <footer className="billing-dialog-footer"><Link href="/app/planos">{b.learnMore}</Link></footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
