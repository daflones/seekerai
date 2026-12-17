"use client";

import { useState } from "react";
import { Link2, Printer } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";

export function ContractActions({ t }: { t: Messages["contract"] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ctr-actions">
      <button type="button" className="button button-primary button-small" onClick={() => window.print()}>
        <Printer size={14} /> {t.printBtn}
      </button>
      <button type="button" className="button button-glass button-small" onClick={() => {
        navigator.clipboard.writeText(window.location.href).then(() => {
          setCopied(true); setTimeout(() => setCopied(false), 2000);
        }).catch(() => null);
      }}>
        <Link2 size={14} /> {copied ? t.copied : t.shareBtn}
      </button>
    </div>
  );
}
