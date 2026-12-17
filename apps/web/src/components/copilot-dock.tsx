"use client";

// Copiloto SeekerAI — painel lateral agêntico. Conversa via
// /api/copilot (resposta síncrona com reply + actions), anexa
// imagem (data-URI → visão OpenRouter) e áudio (MediaRecorder →
// Whisper Groq). Botões de ação executam os endpoints reais do app
// (ai-jobs, search-jobs, actions) — créditos cobrados só lá dentro.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight, Globe, Image as ImageIcon, Loader2, MessageSquareText,
  Mic, Search, SendHorizonal, Sparkles, Square, X,
} from "lucide-react";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import type { Lang } from "@/lib/i18n/shared";

type Action = {
  type: "navigate" | "gerar_site" | "gerar_mensagem" | "buscar" | "abrir_chamado";
  label: string;
  path?: string;
  job?: Record<string, unknown>;
};

type Msg = {
  id: string;
  sender_role: string;
  mensagem: string;
  anexos?: unknown;
  created_at: string;
};

function asActions(anexos: unknown): Action[] {
  return Array.isArray(anexos) ? (anexos.filter((a) => a && typeof a === "object" && typeof (a as Action).type === "string") as Action[]) : [];
}

async function fileToDataUri(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("read"));
    r.readAsDataURL(file);
  });
  // Comprime imagens grandes — a visão não precisa de mais que ~1280px.
  if (!file.type.startsWith("image/")) return dataUrl;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("img"));
    el.src = dataUrl;
  });
  const max = 1280;
  if (img.width <= max && dataUrl.length < 800_000) return dataUrl;
  const scale = Math.min(1, max / img.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("read"));
    r.readAsDataURL(blob);
  });
}

const ACTION_ICON: Record<Action["type"], typeof ArrowRight> = {
  navigate: ArrowRight,
  gerar_site: Globe,
  gerar_mensagem: MessageSquareText,
  buscar: Search,
  abrir_chamado: ArrowRight,
};

export function CopilotDock({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: Lang }) {
  const w = getWorkspaceMessages(lang);
  const router = useRouter();
  const pathname = usePathname();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [doneActions, setDoneActions] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const scroll = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    });
  }, []);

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
  }, [open, loaded, scroll]);

  function pushMsg(m: Msg) {
    setMsgs((list) => [...list, m]);
    scroll();
  }

  async function send(text: string, extra?: { imagem?: string; audio?: string }) {
    const mensagem = text.trim();
    const imagem = extra?.imagem ?? image ?? undefined;
    const audio = extra?.audio;
    if ((!mensagem && !imagem && !audio) || sending) return;
    setSending(true);
    setError("");
    setImage(null);
    setInput("");
    setWaiting(true);
    scroll();
    try {
      const leadId = pathname?.match(/^\/app\/leads\/([0-9a-f-]{36})/)?.[1];
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensagem,
          imagem,
          audio,
          contexto: { pagina: pathname ?? "/", leadId, lang },
        }),
      });
      const data = await res.json().catch(() => ({})) as {
        reply?: string; actions?: Action[]; transcript?: string; error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? w.copilotError);
        setWaiting(false);
        return;
      }
      const shown = audio && data.transcript ? (mensagem ? `${mensagem}\n${data.transcript}` : data.transcript) : mensagem;
      pushMsg({
        id: `local-u-${Date.now()}`, sender_role: "user",
        mensagem: shown || (imagem ? "[imagem]" : "[áudio]"),
        created_at: new Date().toISOString(),
      });
      pushMsg({
        id: `local-a-${Date.now()}`, sender_role: "ia",
        mensagem: data.reply ?? "...",
        anexos: data.actions ?? [],
        created_at: new Date().toISOString(),
      });
      setWaiting(false);
    } catch {
      setError(w.copilotError);
      setWaiting(false);
    } finally { setSending(false); }
  }

  async function pickImage(file: File | null) {
    if (!file || !file.type.startsWith("image/")) return;
    try { setImage(await fileToDataUri(file)); }
    catch { setError(w.copilotError); }
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 500) return;
        void blobToDataUri(blob).then((uri) => send(input, { audio: uri }));
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch { setError(w.copilotError); }
  }

  async function runAction(msgId: string, idx: number, a: Action) {
    const key = `${msgId}:${idx}`;
    if (busyAction || doneActions.has(key)) return;
    if (a.type === "navigate" && a.path) {
      router.push(a.path);
      return;
    }
    if (a.type === "abrir_chamado") {
      router.push(a.path ?? "/app/suporte");
      return;
    }
    setBusyAction(key);
    setError("");
    try {
      if (a.type === "gerar_site" && a.job) {
        const res = await fetch("/api/ai-jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(a.job),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "job");
        setDoneActions((s) => new Set(s).add(key));
        const leadId = typeof a.job.leadId === "string" ? a.job.leadId : null;
        if (leadId) router.push(`/app/leads/${leadId}`);
      } else if (a.type === "buscar" && a.job) {
        const res = await fetch("/api/search-jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(a.job),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "search");
        setDoneActions((s) => new Set(s).add(key));
        router.push("/app/buscar");
      } else if (a.type === "gerar_mensagem" && a.job) {
        const res = await fetch("/api/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ funcao: a.job.funcao, payload: a.job.payload }),
        });
        const data = await res.json().catch(() => ({})) as { conteudo?: string; modelo?: string; error?: string };
        if (!res.ok || !data.conteudo) throw new Error(data.error ?? "msg");
        const leadId = typeof a.job.leadId === "string" ? a.job.leadId : null;
        if (leadId) {
          await fetch(`/api/leads/${leadId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tipo: "sales_reply", conteudo: data.conteudo, modelo: data.modelo ?? null }),
          }).catch(() => null);
        }
        setDoneActions((s) => new Set(s).add(key));
        pushMsg({
          id: `local-msg-${Date.now()}`, sender_role: "ia",
          mensagem: `${data.conteudo}`,
          anexos: leadId ? [{ type: "navigate", label: w.copilotGo, path: `/app/leads/${leadId}` }] : [],
          created_at: new Date().toISOString(),
        });
      }
    } catch { setError(w.copilotActionError); }
    finally { setBusyAction(null); }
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
      {msgs.map((m) => {
        const actions = m.sender_role !== "user" ? asActions(m.anexos) : [];
        return m.sender_role === "user"
          ? <div key={m.id} className="cp-msg user"><p>{m.mensagem}</p></div>
          : <div key={m.id} className="cp-msg ai">
              <span className="cp-mini-orb" aria-hidden="true"><Sparkles size={11} /></span>
              <div className="cp-msg-body">
                <p>{m.mensagem}</p>
                {actions.length > 0 && <div className="cp-actions">
                  {actions.map((a, i) => {
                    const key = `${m.id}:${i}`;
                    const Icon = ACTION_ICON[a.type] ?? ArrowRight;
                    const busy = busyAction === key;
                    const done = doneActions.has(key);
                    return <button key={key} type="button" className="cp-action"
                      disabled={busy || done}
                      onClick={() => void runAction(m.id, i, a)}>
                      {busy ? <Loader2 size={13} className="spin" /> : <Icon size={13} />}
                      {a.label}
                    </button>;
                  })}
                </div>}
              </div>
            </div>;
      })}
      {waiting && <div className="cp-msg ai cp-typing"><span className="cp-mini-orb" aria-hidden="true"><Sparkles size={11} /></span><p><i /><i /><i /></p></div>}
    </div>

    {error && <p className="cp-error" role="alert">{error}</p>}
    {image && <div className="cp-attach">
      <img src={image} alt="" />
      <button type="button" onClick={() => setImage(null)} aria-label={w.copilotClose}><X size={13} /></button>
    </div>}
    {recording && <p className="cp-rec" role="status">{w.copilotRecording}</p>}
    <form className="cp-composer" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
      <input ref={fileRef} type="file" accept="image/*" hidden
        onChange={(e) => { void pickImage(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      <button type="button" className="cp-tool" onClick={() => fileRef.current?.click()}
        aria-label={w.copilotAttach} title={w.copilotAttach} disabled={sending}>
        <ImageIcon size={16} />
      </button>
      <button type="button" className={`cp-tool${recording ? " rec" : ""}`} onClick={() => void toggleRecording()}
        aria-label={recording ? w.copilotRecStop : w.copilotMic}
        title={recording ? w.copilotRecStop : w.copilotMic} disabled={sending}>
        {recording ? <Square size={14} /> : <Mic size={16} />}
      </button>
      <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={w.copilotPlaceholder}
        aria-label={w.copilotPlaceholder} maxLength={4000} />
      <button type="submit" disabled={sending || (!input.trim() && !image)} aria-label={w.copilotSend}>
        {sending ? <Loader2 size={16} className="spin" /> : <SendHorizonal size={16} />}
      </button>
    </form>
  </aside>;
}
