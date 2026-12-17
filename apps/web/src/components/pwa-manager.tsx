"use client";

// PWA: registra o service worker, captura o prompt de instalação e
// mostra o cartão "instale o app" — caminho certo por dispositivo
// (beforeinstallprompt no Android/desktop; instruções no iOS). O
// opt-in de notificações push mora no mesmo cartão.
import { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, Download, Share, X } from "lucide-react";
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
function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function PwaManager({ lang }: { lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [pushState, setPushState] = useState<"off" | "on" | "denied" | "busy">("off");
  const pushSupported = typeof window !== "undefined" && "PushManager" in window;

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);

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

  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") setPushState("on");
    else if (typeof Notification !== "undefined" && Notification.permission === "denied") setPushState("denied");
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

  const enablePush = useCallback(async () => {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key || !("serviceWorker" in navigator) || !pushSupported) return;
    setPushState("busy");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setPushState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(key) });
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, ua: navigator.userAgent.slice(0, 300) }),
      });
      setPushState(res.ok ? "on" : "off");
    } catch { setPushState("off"); }
  }, [pushSupported]);

  if (!show) return null;

  return <div className="pwa-install" role="dialog" aria-label={w.installTitle}>
    <img src="/icons/icon-192.png" alt="" className="pwa-icon" />
    <div className="pwa-text">
      <strong>{w.installTitle}</strong>
      <p>{ios ? w.installIos : w.installDesc}</p>
      {ios && <p className="pwa-ios-steps"><Share size={12} /> {w.installIosSteps}</p>}
    </div>
    <div className="pwa-actions">
      {!ios && deferred && <button type="button" className="pwa-btn primary" onClick={() => void install()}>
        <Download size={14} />{w.installBtn}
      </button>}
      {pushSupported && pushState !== "denied" && <button type="button" className="pwa-btn" onClick={() => void enablePush()} disabled={pushState === "busy" || pushState === "on"}>
        {pushState === "on" ? <BellRing size={14} /> : <Bell size={14} />}
        {pushState === "on" ? w.notifyOn : w.notifyBtn}
      </button>}
      <button type="button" className="pwa-close" onClick={dismiss} aria-label={w.installLater}><X size={15} /></button>
    </div>
  </div>;
}
