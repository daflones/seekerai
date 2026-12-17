"use client";

// PWA: registra o service worker, captura o prompt de instalação e
// mostra o cartão "instale o app" — caminho certo por dispositivo
// (beforeinstallprompt no Android/desktop; instruções no iOS).
import { useCallback, useEffect, useState } from "react";
import { Download, Share, Sparkles, X } from "lucide-react";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import type { Lang } from "@/lib/i18n/shared";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "seeker-install-v1";
const DISMISS_DAYS = 7;

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return typeof window !== "undefined"
    && (window.matchMedia("(display-mode:standalone)").matches
      || (navigator as { standalone?: boolean }).standalone === true);
}
function dismissedRecently() {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    return raw ? Date.now() - Number(raw) < DISMISS_DAYS * 86400_000 : false;
  } catch { return false; }
}

export function PwaManager({ lang }: { lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
    }
    if (isStandalone() || dismissedRecently()) return;
    const iosDev = isIos();
    setIos(iosDev);
    if (iosDev) setShow(true); // iOS nunca dispara beforeinstallprompt
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = useCallback(() => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* noop */ }
    setShow(false);
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt().catch(() => null);
    const choice = await deferred.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") setShow(false);
    setDeferred(null);
  }, [deferred]);

  if (!show) return null;

  return <div className="pwa-install" role="dialog" aria-label={w.installTitle}>
    <button type="button" className="pwa-close" onClick={dismiss} aria-label={w.installLater}><X size={14} /></button>
    <div className="pwa-head">
      <img src="/icons/icon-192.png" alt="" className="pwa-icon" />
      <div>
        <span className="pwa-eyebrow"><Sparkles size={11} /> SeekerAI</span>
        <strong>{w.installTitle}</strong>
      </div>
    </div>
    <p className="pwa-desc">{ios ? w.installIos : w.installDesc}</p>
    {ios && <p className="pwa-ios-steps"><Share size={12} /> {w.installIosSteps}</p>}
    <div className="pwa-actions">
      {!ios && deferred && <button type="button" className="pwa-btn primary" onClick={() => void install()}>
        <Download size={14} />{w.installBtn}
      </button>}
      <button type="button" className="pwa-btn" onClick={dismiss}>{w.installLater}</button>
    </div>
  </div>;
}
