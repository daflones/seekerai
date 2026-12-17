"use client";

import { useEffect, useState } from "react";

export type ToastKind = "ok" | "info" | "err";
export type ToastMsg = { id: number; kind: ToastKind; text: string };

let push: ((m: Omit<ToastMsg, "id">) => void) | null = null;

// Dispara um toast de qualquer componente (client ou não): toast("Link copiado")
export function toast(text: string, kind: ToastKind = "ok") {
  if (typeof window === "undefined") return;
  push?.({ kind, text });
}

// Copia pro clipboard e avisa com toast — drop-in dos navigator.clipboard.writeText.
export async function copyText(text: string, msg = "Copiado!"): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg, "ok");
  } catch {
    toast("Não consegui copiar", "err");
  }
}

const ICONS: Record<ToastKind, string> = {
  ok: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-1.4-5.6 6-6-1.4-1.4-4.6 4.6-2.2-2.2-1.4 1.4 3.6 3.6Z",
  info: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20Zm-1-9.5v5h2v-5h-2Zm0-6.5V8h2V6h-2Z",
  err: "M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20ZM7.5 16.5 10.9 12 7.5 7.5l1.7-1.2 4.4 5.7L8 17.7l-.5-1.2Z",
};

export function ToastHost() {
  const [items, setItems] = useState<ToastMsg[]>([]);

  useEffect(() => {
    let n = 0;
    push = (m) => {
      const id = ++n;
      setItems((prev) => [...prev.slice(-3), { ...m, id }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    };
    return () => { push = null; };
  }, []);

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`app-toast toast-${t.kind}`}>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d={ICONS[t.kind]} />
          </svg>
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
