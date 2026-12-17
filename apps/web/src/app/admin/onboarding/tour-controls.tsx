"use client";

// Config do tour guiado: liga/desliga, narração, versão, bônus e
// CRUD das etapas + métricas. Tudo via /api/admin/onboarding-tour.
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2, GripVertical, Loader2, Pencil, Plus, Save,
  Trash2, UserCheck, Users, Volume2, XCircle, Zap,
} from "lucide-react";

type Step = {
  id: number; ordem: number; chave: string; titulo: string; texto: string;
  rota: string | null; seletor: string | null; audio_url: string | null;
  narracao_texto: string | null; ativo: boolean;
};
type Config = { enabled: boolean; narracao: boolean; versao: string; bonus: number; welcomeAudio: string };
type Stats = Record<"convidado" | "iniciado" | "concluido" | "recusado" | "abandonado" | "creditos", number>;

const EMPTY_STEP: Omit<Step, "id"> = {
  ordem: 1, chave: "", titulo: "", texto: "", rota: "", seletor: "",
  audio_url: "", narracao_texto: "", ativo: true,
};

export function TourControls() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [edit, setEdit] = useState<Partial<Step> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/onboarding-tour").catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (r?.ok && d) { setCfg(d.config); setSteps(d.steps); setStats(d.stats); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function saveConfig() {
    if (!cfg) return;
    setBusy(true); setError(""); setNotice("");
    const r = await fetch("/api/admin/onboarding-tour", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "config", config: cfg }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) setError("Falha ao salvar configuração."); else setNotice("Configuração salva.");
  }

  async function saveStep() {
    if (!edit?.chave || !edit.titulo || !edit.texto) { setError("Chave, título e texto são obrigatórios."); return; }
    setBusy(true); setError(""); setNotice("");
    const r = await fetch("/api/admin/onboarding-tour", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "step", step: { ...EMPTY_STEP, ...edit } }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) setError("Falha ao salvar etapa.");
    else { setNotice("Etapa salva."); setEdit(null); await load(); }
  }

  async function delStep(id: number) {
    if (!confirm("Apagar esta etapa?")) return;
    await fetch("/api/admin/onboarding-tour", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: "delete", id }),
    }).catch(() => null);
    await load();
  }

  const taxa = stats ? Math.round((stats.concluido / Math.max(1, stats.iniciado + stats.concluido + stats.abandonado)) * 100) : 0;

  return <section className="dash-panel" style={{ marginTop: 34 }}>
    <span className="eyebrow">EXPERIÊNCIA</span>
    <h1>Tour guiado<span className="gradient-text">.</span></h1>
    <p className="private-intro">
      Boas-vindas com narração, spotlight nas páginas reais e recompensa de créditos. O bônus cai no <strong>início</strong> — cobre exatamente uma busca. Brand Kit, site e mensagem são só apresentados no tour.
    </p>

    {stats && <div className="stat-grid" style={{ marginBottom: 18 }}>
      <section className="stat-card"><span className="stat-icon"><Users size={18} /></span>
        <strong>{stats.iniciado + stats.concluido + stats.abandonado}</strong>
        <span className="stat-sub">iniciaram o tour</span></section>
      <section className="stat-card"><span className="stat-icon"><UserCheck size={18} /></span>
        <strong>{stats.concluido}</strong>
        <span className="stat-sub">concluíram · taxa {taxa}%</span></section>
      <section className="stat-card"><span className="stat-icon"><XCircle size={18} /></span>
        <strong>{stats.recusado} · {stats.abandonado}</strong>
        <span className="stat-sub">recusaram · abandonaram</span></section>
      <section className="stat-card"><span className="stat-icon"><Zap size={18} /></span>
        <strong>{stats.creditos}</strong>
        <span className="stat-sub">créditos de bônus concedidos</span></section>
    </div>}

    {cfg && <div className="editor-fields" style={{ maxWidth: 640 }}>
      <div className="editor-checks" style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
        <label><input type="checkbox" checked={cfg.enabled}
          onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} /> Tour ativo</label>
        <label><input type="checkbox" checked={cfg.narracao}
          onChange={(e) => setCfg({ ...cfg, narracao: e.target.checked })} /> Narração (voz)</label>
      </div>
      <div className="notify-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 12 }}>
        <label className="editor-block-label">Versão do tour
          <input value={cfg.versao} onChange={(e) => setCfg({ ...cfg, versao: e.target.value })} />
          <small className="dash-hint">Mudar a versão reapresenta pra todo mundo.</small>
        </label>
        <label className="editor-block-label">Bônus (créditos)
          <input type="number" min={0} max={200} value={cfg.bonus}
            onChange={(e) => setCfg({ ...cfg, bonus: Number(e.target.value) || 0 })} />
          <small className="dash-hint">Concedido no início do tour, 1x por usuário.</small>
        </label>
        <label className="editor-block-label">Áudio de boas-vindas (URL)
          <input value={cfg.welcomeAudio} onChange={(e) => setCfg({ ...cfg, welcomeAudio: e.target.value })}
            placeholder="vazio = ElevenLabs fala a frase com o nome" />
          <small className="dash-hint">Vazio: a voz narra &ldquo;Seja bem-vindo&hellip;, {"{nome}"}!&rdquo;. URL fixa serve de fallback.</small>
        </label>
      </div>
      <div style={{ marginTop: 12 }}>
        <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void saveConfig()}>
          {busy ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Salvar configuração
        </button>
        {notice && <span className="editor-saved" style={{ marginLeft: 10 }}><CheckCircle2 size={14} /> {notice}</span>}
        {error && <span className="auth-error" style={{ marginLeft: 10 }}>{error}</span>}
      </div>
    </div>}

    <h2 style={{ marginTop: 26 }}><Volume2 size={16} /> Etapas do tour</h2>
    <div className="notify-tpl-list">
      {steps.map((s) => (
        <button key={s.id} type="button" className={`notify-tpl${s.ativo ? "" : " off"}`} onClick={() => setEdit({ ...s })}>
          <strong><GripVertical size={12} /> {s.ordem}. {s.titulo}</strong>
          <span>{s.texto.slice(0, 70)}{s.texto.length > 70 ? "…" : ""}</span>
          <small>{s.rota ?? "qualquer página"} · {s.seletor ?? "tela cheia"}{s.audio_url ? " · 🔊" : ""}{s.ativo ? "" : " · desativada"}</small>
        </button>
      ))}
      <button type="button" className="notify-tpl new" onClick={() => setEdit({ ...EMPTY_STEP, ordem: steps.length + 1 })}>
        <Plus size={15} /> Nova etapa
      </button>
    </div>

    {edit && <div className="dash-panel" style={{ marginTop: 14, maxWidth: 680 }}>
      <h3><Pencil size={14} /> {edit.id ? `Editar etapa ${edit.chave}` : "Nova etapa"}</h3>
      <div className="editor-fields">
        <div className="notify-row" style={{ display: "grid", gridTemplateColumns: "80px 1fr 1fr", gap: 10 }}>
          <label className="editor-block-label">Ordem
            <input type="number" min={0} value={edit.ordem ?? 1} onChange={(e) => setEdit({ ...edit, ordem: Number(e.target.value) || 0 })} />
          </label>
          <label className="editor-block-label">Chave (estável)
            <input value={edit.chave ?? ""} onChange={(e) => setEdit({ ...edit, chave: e.target.value })} placeholder="busca" />
          </label>
          <label className="editor-block-label">Título
            <input value={edit.titulo ?? ""} onChange={(e) => setEdit({ ...edit, titulo: e.target.value })} />
          </label>
        </div>
        <label className="editor-block-label">Texto exibido no tooltip
          <textarea rows={3} value={edit.texto ?? ""} onChange={(e) => setEdit({ ...edit, texto: e.target.value })} />
        </label>
        <div className="notify-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label className="editor-block-label">Rota (vazio = fica na página)
            <input value={edit.rota ?? ""} onChange={(e) => setEdit({ ...edit, rota: e.target.value })} placeholder="/app/buscar" />
          </label>
          <label className="editor-block-label">Seletor do destaque (vazio = tooltip central)
            <input value={edit.seletor ?? ""} onChange={(e) => setEdit({ ...edit, seletor: e.target.value })} placeholder='[data-onboarding="busca"]' />
          </label>
        </div>
        <div className="notify-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label className="editor-block-label">Áudio da etapa (URL)
            <input value={edit.audio_url ?? ""} onChange={(e) => setEdit({ ...edit, audio_url: e.target.value })} placeholder="https://… mp3" />
          </label>
          <label className="editor-block-label">Texto da narração (legenda)
            <input value={edit.narracao_texto ?? ""} onChange={(e) => setEdit({ ...edit, narracao_texto: e.target.value })} />
          </label>
        </div>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" checked={edit.ativo !== false} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} /> Etapa ativa
        </label>
        <div className="notify-btns">
          <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void saveStep()}>
            {busy ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Salvar etapa
          </button>
          <button type="button" className="button button-glass button-small" onClick={() => setEdit(null)}>Cancelar</button>
          {edit.id && <button type="button" className="button button-glass button-small" onClick={() => void delStep(edit.id!)}>
            <Trash2 size={13} /> Apagar
          </button>}
        </div>
      </div>
    </div>}
  </section>;
}
