"use client";

// Botão de upload em pill (drop ou clique): compartimento de ícone +
// rótulo, preenchimento de progresso e flash "✓ Enviado" ao concluir.
import { Check, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function UploadPill({ idle, busy, done, full, disabled, uploading, progress, highlight, onPick, children }: {
  idle: string;
  busy: string;
  done: string;
  full?: string;
  disabled?: boolean;
  uploading?: boolean;
  /** 0..1 — fração concluída; undefined = indeterminado. */
  progress?: number;
  /** Realce quando o container pai está em drag-over. */
  highlight?: boolean;
  onPick: () => void;
  children?: ReactNode;
}) {
  const [flash, setFlash] = useState(false);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !uploading) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1900);
      return () => clearTimeout(t);
    }
    wasBusy.current = !!uploading;
  }, [uploading]);
  const pct = Math.max(4, Math.round((progress ?? 0) * 100));
  const label = flash ? done
    : uploading ? (progress != null ? `${busy} ${pct}%` : busy)
    : disabled && full ? full : idle;
  return (
    <button
      type="button"
      className={`up-pill${highlight ? " hi" : ""}${uploading ? " busy" : ""}${flash ? " done" : ""}`}
      disabled={disabled || uploading}
      onClick={onPick}
    >
      <span className="up-fill" style={{ width: uploading || flash ? `${flash ? 100 : pct}%` : 0 }} aria-hidden="true" />
      <span className="up-ico" aria-hidden="true">
        {flash ? <Check size={15} /> : uploading ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
      </span>
      <span className="up-label">{label}</span>
      {children}
    </button>
  );
}
