"use client";

import { useCallback, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CheckCircle2, Link2, Loader2, PenLine, Printer } from "lucide-react";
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

/** Bloco de assinatura da CONTRATANTE na página pública do contrato. */
export function ContractPartySign({ token, t, defaultName, done }: {
  token: string; t: Messages["contract"]; defaultName: string; done: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasStroke = useRef(false);
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState(done);
  const [error, setError] = useState("");

  const draw = useCallback((e: RPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv || !drawing.current) return;
    const ctx = cv.getContext("2d")!;
    const rect = cv.getBoundingClientRect();
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#1a1630";
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
    hasStroke.current = true;
  }, []);

  async function sign() {
    if (busy || name.trim().length < 3) return;
    setBusy(true); setError("");
    const cv = canvasRef.current;
    const img = hasStroke.current && cv ? cv.toDataURL("image/png") : undefined;
    const r = await fetch(`/api/contrato/${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assinatura_nome: name.trim(), assinatura_img: img }),
    }).then((x) => x.json()).catch(() => null);
    setBusy(false);
    if (r?.ok) setSigned(true);
    else setError(r?.error ?? "Erro.");
  }

  if (signed) {
    return (
      <div className="ctr-party-sign no-print">
        <p className="notice-ok"><CheckCircle2 size={15} /> {t.partySignDone}</p>
      </div>
    );
  }

  return (
    <div className="ctr-party-sign no-print">
      <b><PenLine size={14} /> {t.partySignTitle}</b>
      <small>{t.partySignSub}</small>
      <canvas ref={canvasRef} className="ctr-signpad" width={520} height={120}
        onPointerDown={(e) => {
          drawing.current = true;
          const cv = canvasRef.current!;
          const ctx = cv.getContext("2d")!;
          const r = cv.getBoundingClientRect();
          ctx.beginPath();
          ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={draw}
        onPointerUp={() => { drawing.current = false; }} />
      <input value={name} maxLength={120} placeholder={t.signNamePh}
        onChange={(e) => setName(e.target.value)} />
      {error ? <p role="alert" className="auth-error">{error}</p> : null}
      <button type="button" className="button button-primary" disabled={busy || name.trim().length < 3}
        onClick={() => void sign()}>
        {busy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />} {t.signConfirm}
      </button>
    </div>
  );
}
