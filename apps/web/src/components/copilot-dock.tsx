"use client";

// Copiloto SeekerAI — painel lateral de chat (estilo "AI sidebar" das
// refs): header com orb, histórico, chips de prompt rápido, typing
// indicator e composer. Conversa via /api/copilot (mesma IA do suporte).
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, SendHorizonal, Sparkles, X } from "lucide-react";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import type { Lang } from "@/lib/i18n/shared";

type Msg = { id: string; sender_role: string; mensagem: string; created_at: string };

export function CopilotDock({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scroll = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    });
  }, []);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/copilot", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json() as { mensagens?: Msg[] };
      const list = data.mensagens ?? [];
      setMsgs(list);
      scroll();
      const last = list[list.length - 1];
      if (last?.sender_role === "ia" || last?.sender_role === "admin") {
        setWaiting(false);
        return;
      }
      pollRef.current = setTimeout(() => void poll(), 2500);
    } catch { pollRef.current = setTimeout(() => void poll(), 4000); }
  }, [scroll]);

  useEffect(() => {
    if (!open || loaded) return;
    setLoaded(true);
    void (async () => {
      try {
        const res = await fetch("/api/copilot", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json() as { mensagens?: Msg[] };
          setMsgs(data.mensagens ?? []);
          scroll();
        }
      } catch { /* abre vazio */ }
    })();
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, [open, loaded, scroll]);

  async function send(text: string) {
    const mensagem = text.trim();
    if (!mensagem || sending) return;
    setSending(true);
    setError("");
    setMsgs((m) => [...m, { id: `local-${Date.now()}`, sender_role: "user", mensagem, created_at: new Date().toISOString() }]);
    setInput("");
    setWaiting(true);
    scroll();
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagem }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? w.copilotError);
        setWaiting(false);
        return;
      }
      pollRef.current = setTimeout(() => void poll(), 1200);
    } catch {
      setError(w.copilotError);
      setWaiting(false);
    } finally { setSending(false); }
  }

  return <aside className={`copilot-dock${open ? " open" : ""}`} aria-hidden={!open}>
    <header className="cp-head">
      <span className="cp-orb" aria-hidden="true"><Sparkles size={17} /></span>
      <div className="cp-title">
        <strong>{w.copilotTitle}</strong>
        <span className="cp-status"><i aria-hidden="true" />{w.copilotStatus}</span>
      </div>
      <button type="button" className="cp-close" onClick={onClose} aria-label={w.copilotClose}><X size={17} /></button>
    </header>

    <div className="cp-body" ref={listRef}>
      {msgs.length === 0 && !waiting && <div className="cp-empty">
        <span className="cp-orb big" aria-hidden="true"><Sparkles size={22} /></span>
        <p>{w.copilotGreeting}</p>
        <div className="cp-chips">
          {[w.copilotQ1, w.copilotQ2, w.copilotQ3].map((q) =>
            <button key={q} type="button" className="cp-chip" onClick={() => void send(q)}>{q}</button>)}
        </div>
      </div>}
      {msgs.map((m) => m.sender_role === "user"
        ? <div key={m.id} className="cp-msg user"><p>{m.mensagem}</p></div>
        : <div key={m.id} className="cp-msg ai"><span className="cp-mini-orb" aria-hidden="true"><Sparkles size={11} /></span><p>{m.mensagem}</p></div>)}
      {waiting && <div className="cp-msg ai cp-typing"><span className="cp-mini-orb" aria-hidden="true"><Sparkles size={11} /></span><p><i /><i /><i /></p></div>}
    </div>

    {error && <p className="cp-error" role="alert">{error}</p>}
    <form className="cp-composer" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
      <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={w.copilotPlaceholder}
        aria-label={w.copilotPlaceholder} maxLength={4000} />
      <button type="submit" disabled={sending || !input.trim()} aria-label={w.copilotSend}>
        {sending ? <Loader2 size={16} className="spin" /> : <SendHorizonal size={16} />}
      </button>
    </form>
  </aside>;
}
