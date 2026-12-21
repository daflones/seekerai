"use client";

// Sino da topbar — central de notificações: feed in-app (expiração de
// site, jobs prontos, promos do admin) + toggle de Web Push no rodapé.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, BellRing, Check, CheckCheck, Loader2, X } from "lucide-react";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import { deleteNotifs, dropDismissed, emitNotifDismissed, onNotifDismissed, type DismissedIds } from "@/lib/notif-events";
import { notifLabels } from "@/lib/notif-labels";
import { NotifBulkBar } from "./notif-bulk-bar";
import { pushState, pushSupported, subscribePush, unsubscribePush } from "@/lib/push-client";
import { armBellAudio, bellChime } from "@/lib/notify-sound";
import type { Lang } from "@/lib/i18n/shared";

type State = "on" | "off" | "denied" | "unsupported" | "busy";
type Notif = {
  id: string;
  tipo: string;
  titulo: string;
  corpo: string | null;
  link_url: string | null;
  lida: boolean;
  created_at: string;
};

function timeAgo(iso: string, lang: Lang): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return { pt: "agora", en: "now", es: "ahora", fr: "à l'instant", de: "jetzt", it: "ora" }[lang];
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export function NotificationBell({ lang }: { lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const nl = notifLabels(lang);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const router = useRouter();
  const [state, setState] = useState<State>("off");
  const [supported, setSupported] = useState(true);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const newestRef = useRef<string | null>(null);
  const loadedOnce = useRef(false);

  useEffect(() => {
    setSupported(pushSupported());
    void pushState().then((s) => setState(s === "unsupported" ? "off" : s));
    armBellAudio();
    // Push chegou com o app aberto: o SW manda mensagem → chime + reload.
    const onMsg = (e: MessageEvent) => {
      if ((e.data as { type?: string })?.type === "seeker-push") {
        bellChime();
        void loadRef.current();
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    // Apagou nos avisos da dashboard (ou outra aba) → some do sino.
    const offDismissed = onNotifDismissed((ids) => {
      setItems((prev) => {
        const next = dropDismissed(prev, ids);
        setUnread(next.filter((x) => !x.lida).length);
        return next;
      });
    });
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMsg);
      offDismissed();
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { notificacoes?: Notif[] };
      const list = data.notificacoes ?? [];
      const newest = list[0]?.created_at ?? null;
      // Chime só em novidade real (nunca no primeiro load).
      if (loadedOnce.current && newest && newest !== newestRef.current
        && (!newestRef.current || new Date(newest) > new Date(newestRef.current))) {
        bellChime();
      }
      newestRef.current = newest ?? newestRef.current;
      loadedOnce.current = true;
      setItems(list);
      setUnread(list.filter((n) => !n.lida).length);
    } catch { /* sino falha em silêncio */ }
  }, []);
  const loadRef = useRef(load);
  loadRef.current = load;

  // Poll leve — novidades aparecem sem recarregar (jobs rodam em background).
  // Aba escondida não consulta o banco; ao voltar pra aba, atualiza na hora.
  useEffect(() => {
    void load();
    let last = Date.now();
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      void load();
    };
    const t = window.setInterval(tick, 120_000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 30_000) tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const markAll = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, lida: true })));
    setUnread(0);
    await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
  }, []);

  const open = useCallback(async (n: Notif) => {
    if (!n.lida) {
      setItems((prev) => prev.map((x) => x.id === n.id ? { ...x, lida: true } : x));
      setUnread((u) => Math.max(0, u - 1));
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: n.id }),
      }).catch(() => {});
    }
    if (n.link_url) {
      detailsRef.current?.removeAttribute("open");
      router.push(n.link_url);
    }
  }, [router]);

  // Apaga um, vários (selecionados) ou todos — some do sino e da dashboard.
  const remove = useCallback(async (ids: DismissedIds) => {
    setItems((prev) => {
      const next = dropDismissed(prev, ids);
      setUnread(next.filter((x) => !x.lida).length);
      return next;
    });
    setPicked(new Set());
    if (ids === "all") setSelecting(false);
    emitNotifDismissed(ids);
    if (!await deleteNotifs(ids)) void loadRef.current();
  }, []);
  const dismiss = useCallback((id: string) => remove([id]), [remove]);

  const togglePick = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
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

  const PushIcon = state === "on" ? BellRing : state === "denied" ? BellOff : Bell;

  return <details ref={detailsRef} className="notify-bell"
    onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.open = false; e.currentTarget.querySelector("summary")?.focus(); } }}>
    <summary className="ws-icon-button" aria-label={w.notifyTitle} title={w.notifyTitle}>
      <Bell size={17} />
      {unread > 0 && <i className="nb-dot" aria-hidden="true" />}
      {unread === 0 && state === "off" && supported && <i className="nb-dot nb-dot-soft" aria-hidden="true" />}
    </summary>
    <div className="nb-pop nb-feed">
      <div className="nb-feed-head">
        <strong><Bell size={14} /> {w.notifyTitle}</strong>
        {unread > 0 && !selecting && <button type="button" className="nb-markall" onClick={() => void markAll()}>
          <CheckCheck size={13} /> {w.notifMarkAll}
        </button>}
      </div>
      <div className="nb-bulk">
        <NotifBulkBar l={nl} selecting={selecting} picked={picked.size} total={items.length}
          onSelecting={(on) => { setSelecting(on); setPicked(new Set()); }}
          onPickAll={() => setPicked((p) => p.size === items.length ? new Set() : new Set(items.map((n) => n.id)))}
          onDeletePicked={() => {
            const ids = [...picked];
            setSelecting(false);
            void remove(ids);
          }}
          onClearAll={() => void remove("all")} />
      </div>
      <div className="nb-list">
        {items.length === 0 && <p className="nb-empty">{w.notifEmpty}</p>}
        {items.map((n) => (
          <div key={n.id} className={`nb-item-wrap${selecting ? " is-selecting" : ""}${picked.has(n.id) ? " is-picked" : ""}`}>
            {selecting && <input type="checkbox" className="notif-pick" checked={picked.has(n.id)}
              aria-label={n.titulo} onChange={() => togglePick(n.id)} />}
            <button type="button" className={`nb-item${n.lida ? "" : " is-unread"}${n.link_url ? " has-link" : ""}`}
              onClick={() => selecting ? togglePick(n.id) : void open(n)}>
              <span className="nb-item-top">
                <strong>{n.titulo}</strong>
                <time>{timeAgo(n.created_at, lang)}</time>
              </span>
              {n.corpo && <span className="nb-item-body">{n.corpo}</span>}
            </button>
            {!selecting && <button type="button" className="nb-del" title={w.notifDel} aria-label={w.notifDel}
              onClick={() => void dismiss(n.id)}>
              <X size={12} />
            </button>}
          </div>
        ))}
      </div>
      {supported && (
        <div className="nb-push">
          <span><PushIcon size={13} /> {state === "on" ? w.notifyOn : state === "denied" ? w.notifyDenied : w.notifyDesc}</span>
          {state !== "denied" && (
            <button type="button" className="nb-toggle" disabled={state === "busy"} onClick={() => void toggle()}>
              {state === "busy" ? <Loader2 size={12} className="spin" /> : state === "on" ? <Check size={12} /> : <Bell size={12} />}
              {state === "on" ? w.notifyDisable : w.notifyBtn}
            </button>
          )}
        </div>
      )}
    </div>
  </details>;
}
