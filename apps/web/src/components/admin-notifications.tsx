"use client";

// Follow-up & Push — templates de notificação com preview ao vivo
// (toast estilo Windows) e disparo por segmento via /api/admin/push/send.
import { useCallback, useEffect, useState } from "react";
import {
  Bell, BellRing, CheckCircle2, Loader2, Megaphone, MonitorSmartphone,
  Plus, Save, Send, Trash2,
} from "lucide-react";

type Template = {
  id: number;
  titulo: string;
  corpo: string;
  imagem_url: string | null;
  link_url: string;
  segmento: string;
  tipo: "promo" | "followup" | "info";
  ativo: boolean;
};

const SEGMENTOS: Record<string, string> = {
  todos: "Todos os usuários",
  winback_15min: "Auto: 15min após cadastro sem plano",
  inativos_7d: "Inativos há 7+ dias",
  inativos_15d: "Inativos há 15+ dias",
  inativos_30d: "Inativos há 30+ dias",
  sem_assinatura: "Sem assinatura ativa",
  sem_sites: "Sem site publicado",
};
// Segmentos automáticos — o cron dispara sozinho; sem botão manual.
const AUTO_SEG = new Set(["winback_15min"]);
const TIPOS: Record<string, string> = { promo: "Promoção", followup: "Follow-up", info: "Informativa" };

const EMPTY: Omit<Template, "id"> = {
  titulo: "", corpo: "", imagem_url: "", link_url: "/app",
  segmento: "todos", tipo: "promo", ativo: true,
};

export function AdminNotifications() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selId, setSelId] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<Omit<Template, "id">>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/notifications").catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (res?.ok && j?.templates) {
      setTemplates(j.templates as Template[]);
      if (!j.templates.length) { setSelId("new"); setForm(EMPTY); }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function select(t: Template | "new") {
    if (t === "new") { setSelId("new"); setForm(EMPTY); }
    else {
      setSelId(t.id);
      setForm({
        titulo: t.titulo, corpo: t.corpo, imagem_url: t.imagem_url ?? "",
        link_url: t.link_url, segmento: t.segmento, tipo: t.tipo, ativo: t.ativo,
      });
    }
    setError(""); setNotice("");
  }

  async function save() {
    setBusy(true); setError(""); setNotice("");
    const isNew = selId === "new";
    const res = await fetch("/api/admin/notifications", {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isNew ? form : { id: selId, ...form }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) { setError(j?.error ?? "Não foi possível salvar."); return; }
    setNotice("Template salvo.");
    await load();
    if (isNew && j?.template?.id) setSelId(j.template.id);
  }

  async function remove() {
    if (selId === "new" || selId === null) return;
    if (!confirm("Apagar este template?")) return;
    setBusy(true);
    await fetch(`/api/admin/notifications?id=${selId}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    setSelId(null);
    await load();
  }

  async function send() {
    if (!form.titulo.trim() || !form.corpo.trim()) { setError("Preencha título e mensagem."); return; }
    if (!confirm(`Disparar "${form.titulo}" para: ${SEGMENTOS[form.segmento]}?`)) return;
    setSending(true); setError(""); setNotice("");
    const res = await fetch("/api/admin/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titulo: form.titulo, corpo: form.corpo,
        imagem_url: form.imagem_url || null,
        link_url: form.link_url, segmento: form.segmento,
      }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    setSending(false);
    if (!res?.ok) { setError(j?.error ?? "Falha no disparo."); return; }
    setNotice(`Enviadas ${j.sent ?? 0} de ${j.total ?? 0} assinaturas${j.removidas ? ` (${j.removidas} mortas removidas)` : ""}.`);
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return <div className="admin-notify">
    {/* ── Lista de templates ── */}
    <section className="dash-panel notify-list">
      <h2><Megaphone size={16} /> Templates</h2>
      <p className="dash-hint">Pré-mensagens prontas pra promoções e reativação. Clique pra editar.</p>
      <div className="notify-tpl-list">
        {templates.map((t) => (
          <button key={t.id} type="button"
            className={`notify-tpl${selId === t.id ? " on" : ""}${t.ativo ? "" : " off"}`}
            onClick={() => select(t)}>
            <strong>{t.titulo}</strong>
            <span>{t.corpo.slice(0, 60)}{t.corpo.length > 60 ? "…" : ""}</span>
            <small>{TIPOS[t.tipo]} · {SEGMENTOS[t.segmento]}{t.ativo ? "" : " · desativado"}</small>
          </button>
        ))}
        <button type="button" className={`notify-tpl new${selId === "new" ? " on" : ""}`} onClick={() => select("new")}>
          <Plus size={15} /> Novo template
        </button>
      </div>
    </section>

    {/* ── Editor + preview ── */}
    {selId !== null && <section className="dash-panel notify-edit">
      <h2><Bell size={16} /> {selId === "new" ? "Novo template" : "Editar template"}</h2>
      <div className="notify-grid">
        <div className="editor-fields">
          <label className="editor-block-label">Título
            <input value={form.titulo} onChange={set("titulo")} maxLength={120} placeholder="Ex.: 30% OFF em créditos" />
          </label>
          <label className="editor-block-label">Mensagem
            <textarea value={form.corpo} onChange={set("corpo")} maxLength={500} rows={3}
              placeholder="Texto curto que aparece na notificação do Windows/Android/iOS" />
          </label>
          <label className="editor-block-label">Imagem (URL, opcional)
            <input value={form.imagem_url ?? ""} onChange={set("imagem_url")} placeholder="https://… banner da promoção" />
          </label>
          <label className="editor-block-label">Abre em (rota do app)
            <input value={form.link_url} onChange={set("link_url")} placeholder="/app/planos" />
          </label>
          <div className="notify-row">
            <label className="editor-block-label">Tipo
              <select value={form.tipo} onChange={set("tipo")}>
                {Object.entries(TIPOS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <fieldset className="editor-block-label">Segmento
              <select value={form.segmento} onChange={set("segmento")}>
                {Object.entries(SEGMENTOS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </fieldset>
          </div>
          <div className="editor-checks">
            <label>
              <input type="checkbox" checked={form.ativo}
                onChange={(e) => setForm((f) => ({ ...f, ativo: e.target.checked }))} />
              Template ativo
            </label>
          </div>
          <div className="notify-btns">
            <button type="button" className="button button-primary" disabled={busy} onClick={() => void save()}>
              {busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
              {selId === "new" ? "Criar template" : "Salvar"}
            </button>
            {selId !== "new" && <button type="button" className="button" disabled={busy} onClick={() => void remove()}>
              <Trash2 size={14} /> Apagar
            </button>}
            {AUTO_SEG.has(form.segmento) ? (
              <span className="dash-hint notify-auto">
                <BellRing size={13} /> Disparo automático: chega 15min após o cadastro pra quem ainda não tem plano (push + sino).
              </span>
            ) : (
              <button type="button" className="button notify-send" disabled={sending} onClick={() => void send()}>
                {sending ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
                {sending ? "Disparando…" : `Disparar · ${SEGMENTOS[form.segmento]}`}
              </button>
            )}
          </div>
          {error && <p role="alert" className="auth-error">{error}</p>}
          {notice && <p role="status" className="editor-saved"><CheckCircle2 size={15} />{notice}</p>}
        </div>

        {/* Preview Windows 11 toast */}
        <div className="notify-preview">
          <span className="eyebrow"><MonitorSmartphone size={12} /> PRÉ-VISUALIZAÇÃO</span>
          <div className="win-toast" aria-hidden="true">
            <div className="win-toast-head">
              <img src="/icons/icon-192.png" alt="" />
              <span>SeekerAI</span>
              <i>agora</i>
            </div>
            <strong>{form.titulo || "Título da notificação"}</strong>
            <p>{form.corpo || "A mensagem aparece aqui."}</p>
            {form.imagem_url && <img src={form.imagem_url} alt="" className="win-toast-img"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
              onLoad={(e) => { e.currentTarget.style.display = "block"; }} />}
            <div className="win-toast-foot">
              <BellRing size={11} /> seekerai.digital
            </div>
          </div>
          <p className="dash-hint">É assim que chega no Windows / Android. No iOS chega pelo app instalado.</p>
        </div>
      </div>
    </section>}
  </div>;
}
