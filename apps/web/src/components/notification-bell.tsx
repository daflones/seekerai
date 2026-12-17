"use client";

// Sino de notificações na topbar — popover com estado do push e
// toggle ativar/desativar (Web Push real via push-client).
import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import { pushState, pushSupported, subscribePush, unsubscribePush } from "@/lib/push-client";
import type { Lang } from "@/lib/i18n/shared";

type State = "on" | "off" | "denied" | "unsupported" | "busy";

export function NotificationBell({ lang }: { lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const [state, setState] = useState<State>("off");
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(pushSupported());
    void pushState().then((s) => setState(s === "unsupported" ? "off" : s));
  }, []);

  const toggle = useCallback(async () => {
    if (state === "on") {
      setState("busy");
      await unsubscribePush();
      setState("off");
    } else if (state === "off") {
      setState("busy");
      setState(await subscribePush() ? "on" : "off");
    }
  }, [state]);

  if (!supported) return null;

  const Icon = state === "on" ? BellRing : state === "denied" ? BellOff : Bell;
  const desc = state === "on" ? w.notifyOn
    : state === "denied" ? w.notifyDenied
    : w.notifyDesc;

  return <details className="notify-bell"
    onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }}>
    <summary className="ws-icon-button" aria-label={w.notifyTitle} title={w.notifyTitle}>
      <Icon size={17} />
      {state === "off" && <i className="nb-dot" aria-hidden="true" />}
    </summary>
    <div className="nb-pop">
      <strong><Icon size={14} /> {w.notifyTitle}</strong>
      <p>{desc}</p>
      {state !== "denied" && <button type="button" className="nb-toggle" disabled={state === "busy"} onClick={() => void toggle()}>
        {state === "busy" ? <Loader2 size={13} className="spin" /> : state === "on" ? <BellOff size={13} /> : <Bell size={13} />}
        {state === "on" ? w.notifyDisable : w.notifyBtn}
      </button>}
    </div>
  </details>;
}
