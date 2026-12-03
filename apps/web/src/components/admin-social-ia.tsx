"use client";

import { useEffect, useState } from "react";
import {
  Check, Download, FlaskConical, Loader2, Play, Save,
  Star, TestTube, ZoomIn,
} from "lucide-react";

// Painel "Social Studio — Inteligência Artificial": status das
// integrações, settings do motor visual (modelos/limites/prompts),
// teste por modelo e laboratório comparativo com estimativa de custo.

type Status = {
  openrouter: string; openrouter_saldo: number | null;
  gpt_image: string; gemini: string; ideogram: string;
};
type LabResult = {
  modelo: string; provedor: string; url: string | null;
  tempoMs: number; costUsd: number | null; erro?: string;
  review: { total: number; scores: Record<string, number>; critical: string[] } | null;
};
type LabRun = {
  ts: string; ws: string; wsId: string; formato: string;
  briefing: string | null; resultados: LabResult[];
};

const SETTINGS: { key: string; label: string; placeholder: string; textarea?: boolean }[] = [
  { key: "social_img_essencial", label: "Cadeia essencial (ordem = fallback)", placeholder: "google/gemini-nano-banana-2.1,openai/gpt-image-2.6-flare" },
  { key: "social_img_premium", label: "Cadeia premium", placeholder: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image" },
  { key: "social_img_avancado", label: "Modelos avançados (candidatas)", placeholder: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image" },
  { key: "social_modelo_ad", label: "Modelo — direção de arte", placeholder: "vazio = ladder Groq/OR padrão" },
  { key: "social_modelo_copy", label: "Modelo — copywriting", placeholder: "vazio = padrão" },
  { key: "social_modelo_review", label: "Modelo — avaliação visual", placeholder: "vazio = cadeia visão padrão" },
  { key: "social_modelo_edicao", label: "Modelo — edição de arte", placeholder: "vazio = mesma cadeia do modo" },
  { key: "social_prompt_v", label: "Versão do diretor de arte", placeholder: "v3 (atual) ou v4 (Creative Engine — teste)" },
  { key: "social_eval_mode", label: "Avaliação multimodal", placeholder: "auto (padrão) | sempre | nunca" },
  { key: "social_refine_mode", label: "Refinamento automático", placeholder: "auto (padrão) | nao (só avalia)" },
  { key: "social_max_refines", label: "Máx. de refinamentos", placeholder: "vazio = 2" },
  { key: "social_eval_pos_refino", label: "Reavaliar após refinar", placeholder: "sim (padrão) | nao" },
  { key: "social_max_attempts", label: "Tentativas por arte", placeholder: "3" },
  { key: "social_quality_target", label: "Nota mínima (0–10)", placeholder: "8.5" },
  { key: "social_max_refs", label: "Limite de referências", placeholder: "6" },
  { key: "social_lab_max_usd", label: "Limite do laboratório (US$)", placeholder: "1.5" },
  { key: "social_ad_prompt_extra", label: "Prompt extra — direção de arte", placeholder: "Ex.: prefira fotografia realista", textarea: true },
  { key: "social_negative_prompt", label: "Prompt negativo global", placeholder: "Ex.: marca d'água, texto pequeno demais", textarea: true },
  { key: "social_review_prompt_extra", label: "Prompt extra — avaliação", placeholder: "Ex.: reprove qualquer texto pequeno", textarea: true },
];

const LAYER_PROVIDERS: [string, string][] = [
  ["auto", "Auto (Ideogram → Engine → Visão)"],
  ["ideogram", "Ideogram Layerize"],
  ["engine_light", "Layer Engine — leve (OCR + inpaint, CPU)"],
  ["engine_full", "Layer Engine — completo (Qwen-Image-Layered, GPU)"],
  ["vision", "Visão (Gemini OCR + edição generativa)"],
];

async function api(action: Record<string, unknown>) {
  const res = await fetch("/api/admin/social-ia", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  return res.json().catch(() => ({ error: "Falha na requisição." }));
}

export function AdminSocialIa() {
  const [status, setStatus] = useState<Status | null>(null);
  const [layerProviders, setLayerProviders] = useState<Record<string, string>>({});
  const [modelos, setModelos] = useState<string[]>([]);
  const [workspaces, setWorkspaces] = useState<{ id: string; nome: string }[]>([]);
  const [runs, setRuns] = useState<LabRun[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [testRes, setTestRes] = useState<Record<string, unknown> | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  // Avaliação/refinamento sob demanda (artes já geradas — sem re-gerar).
  const [evalWs, setEvalWs] = useState("");
  const [evalPosts, setEvalPosts] = useState<Record<string, unknown>[]>([]);
  const [evalRes, setEvalRes] = useState<Record<string, Record<string, unknown>>>({});
  const [evalBusy, setEvalBusy] = useState<string | null>(null);

  const loadPosts = async (workspaceId: string) => {
    setEvalWs(workspaceId); setEvalPosts([]); setEvalRes({});
    const j = await api({ acao: "posts", workspaceId });
    setEvalPosts(j.posts ?? []);
  };

  const evalAction = async (acao: "avaliar" | "refinar" | "refinar_exec", postId: string) => {
    setEvalBusy(`${acao}:${postId}`);
    const est = await api({ acao, postId });
    if (est.error) { setEvalRes((r) => ({ ...r, [postId]: { erro: est.error } })); setEvalBusy(null); return; }
    const j = await api({ acao, postId, confirmar: true });
    setEvalRes((r) => ({ ...r, [postId]: j }));
    setEvalBusy(null);
  };

  const load = async () => {
    const j = await fetch("/api/admin/social-ia").then((r) => r.json()).catch(() => null);
    if (!j || j.error) return;
    setStatus(j.status); setModelos(j.modelos ?? []);
    setLayerProviders(j.layer_providers ?? {});
    setWorkspaces(j.workspaces ?? []); setRuns(j.lab_runs ?? []);
    const s: Record<string, string> = {};
    for (const [k, v] of Object.entries(j.settings ?? {})) s[k] = typeof v === "string" ? v : JSON.stringify(v);
    setSettings(s);
  };
  useEffect(() => { void load(); }, []);

  const save = async () => {
    setSaving(true); setMsg("");
    const j = await api({ acao: "salvar", settings });
    setMsg(j.message ?? j.error ?? ""); setSaving(false);
  };

  const test = async (tipo: "conexao" | "modelo", modelo?: string) => {
    setTesting(modelo ?? "conexao"); setTestRes(null);
    const j = await api({ acao: "testar", tipo, modelo });
    setTestRes(j.resultado ?? j); setTesting(null);
  };

  return (
    <section className="dash-panel ft-panel">
      {/* ── Status das integrações ── */}
      <div className="lb-grid" style={{ marginBottom: 18 }}>
        <div className="ft-card" style={{ padding: 14 }}>
          <strong>OpenRouter</strong>
          <p className="dash-hint" style={{ margin: "6px 0" }}>
            {status?.openrouter ?? "…"}
            {status?.openrouter_saldo != null ? ` — saldo US$ ${status.openrouter_saldo}` : ""}
          </p>
          <p className="dash-hint" style={{ margin: 0 }}>
            GPT Image: {status?.gpt_image ?? "…"} · Gemini: {status?.gemini ?? "…"}
          </p>
        </div>
        <div className="ft-card" style={{ padding: 14 }}>
          <strong>Ideogram</strong>
          <p className="dash-hint" style={{ margin: "6px 0" }}>{status?.ideogram ?? "…"}</p>
          <p className="dash-hint" style={{ margin: 0 }}>
            Configure a chave em Integrações para ativar Layerize e Ideogram 4.6.
          </p>
        </div>
        <div className="ft-card" style={{ padding: 14 }}>
          <strong>Extração de camadas</strong>
          <p className="dash-hint" style={{ margin: "6px 0", fontSize: 12 }}>
            {Object.entries(layerProviders).map(([k, v]) => (
              <span key={k} style={{ display: "block" }}><strong>{k}</strong>: {v}</span>
            ))}
          </p>
        </div>
        <div className="ft-card" style={{ padding: 14 }}>
          <strong>Teste de integração</strong>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button type="button" className="button button-glass button-small" disabled={!!testing}
              onClick={() => void test("conexao")}>
              {testing === "conexao" ? <Loader2 size={13} className="spin" /> : <TestTube size={13} />} Conexões
            </button>
            <select defaultValue="" style={{ maxWidth: 260 }}
              onChange={(e) => { if (e.target.value) void test("modelo", e.target.value); e.target.value = ""; }}>
              <option value="" disabled>Testar modelo…</option>
              {modelos.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          {testRes && (
            <p className="dash-hint" style={{ marginTop: 8, wordBreak: "break-all" }}>
              {JSON.stringify(testRes)}
            </p>
          )}
        </div>
      </div>

      {/* ── Configurações ── */}
      <h3 style={{ margin: "0 0 10px" }}>Configuração do motor</h3>
      <div className="lb-grid">
        <label className="lb-field"><span>Provedor de extração (camadas editáveis)</span>
          <select value={settings.social_layer_provider ?? "auto"}
            onChange={(e) => setSettings((s) => ({ ...s, social_layer_provider: e.target.value }))}>
            {LAYER_PROVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {SETTINGS.map((f) => (
          <label className="lb-field" key={f.key} style={f.textarea ? { gridColumn: "1 / -1" } : undefined}>
            <span>{f.label}</span>
            {f.textarea
              ? <textarea rows={2} value={settings[f.key] ?? ""} placeholder={f.placeholder}
                  onChange={(e) => setSettings((s) => ({ ...s, [f.key]: e.target.value }))} />
              : <input value={settings[f.key] ?? ""} placeholder={f.placeholder}
                  onChange={(e) => setSettings((s) => ({ ...s, [f.key]: e.target.value }))} />}
          </label>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
        <button type="button" className="button button-primary button-small" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />} Salvar configurações
        </button>
        {msg && <span className="dash-hint">{msg}</span>}
      </div>

      <Lab workspaces={workspaces} modelos={modelos} runs={runs} onDone={() => void load()} />

      {/* ── Avaliação sob demanda (artes já geradas — sem re-gerar) ── */}
      <h3 style={{ margin: "22px 0 10px" }}>Avaliação sob demanda</h3>
      <p className="dash-hint" style={{ marginTop: 0 }}>
        Avalie ou refine uma arte JÁ gerada — a estimativa aparece antes de qualquer chamada paga.
      </p>
      <select value={evalWs} onChange={(e) => void loadPosts(e.target.value)}>
        <option value="">Espaço…</option>
        {workspaces.map((w) => <option key={w.id} value={w.id}>{w.nome}</option>)}
      </select>
      <div className="lb-grid" style={{ marginTop: 10 }}>
        {evalPosts.map((p) => {
          const id = String(p.id);
          const res = evalRes[id] as { revisao?: Record<string, unknown>; refinamento?: Record<string, unknown>; erro?: string } | undefined;
          return (
            <div key={id} className="ft-card" style={{ padding: 10 }}>
              {typeof p.imagem === "string" && (
                <img src={p.imagem} alt="" style={{ width: "100%", borderRadius: 8, display: "block" }} />
              )}
              <p className="dash-hint" style={{ margin: "8px 0", fontSize: 11 }}>
                {String(p.prompt_v ?? "?")} · nota {String(p.nota ?? "—")} · {new Date(String(p.created_at)).toLocaleDateString("pt-BR")}
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="button button-glass button-small"
                  disabled={evalBusy === `avaliar:${id}`}
                  onClick={() => void evalAction("avaliar", id)}>
                  {evalBusy === `avaliar:${id}` ? "…" : "Avaliar (~US$0,02)"}
                </button>
                <button type="button" className="button button-glass button-small"
                  disabled={evalBusy === `refinar:${id}`}
                  onClick={() => void evalAction("refinar", id)}>
                  {evalBusy === `refinar:${id}` ? "…" : "Refinar (~US$0,01)"}
                </button>
                {(res?.refinamento || (p.revisao_manual && (p as Record<string, unknown>).refinamento)) ? (
                  <button type="button" className="button button-glass button-small"
                    disabled={evalBusy === `refinar_exec:${id}`}
                    onClick={() => void evalAction("refinar_exec", id)}>
                    {evalBusy === `refinar_exec:${id}` ? "…" : "Executar refino (~US$0,13)"}
                  </button>
                ) : null}
              </div>
              {res?.erro && <p className="form-error" style={{ fontSize: 11 }}>{res.erro}</p>}
              {res?.revisao ? (
                <pre style={{ fontSize: 10, maxHeight: 200, overflow: "auto", whiteSpace: "pre-wrap", margin: "8px 0 0" }}>
                  {JSON.stringify({ nota: res.revisao.nota, scores: res.revisao.scores, strategy: res.revisao.strategy, critical: res.revisao.critical, fixes: res.revisao.fixes }, null, 1)}
                </pre>
              ) : null}
              {res?.refinamento ? (
                <pre style={{ fontSize: 10, maxHeight: 200, overflow: "auto", whiteSpace: "pre-wrap", margin: "8px 0 0" }}>
                  {JSON.stringify(res.refinamento, null, 1)}
                </pre>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* ── Histórico de runs ── */}
      {runs.length > 0 && (
        <>
          <h3 style={{ margin: "22px 0 10px" }}>Comparações recentes</h3>
          {runs.map((r) => <RunCard key={r.ts + r.ws} run={r} />)}
        </>
      )}
    </section>
  );
}

function Lab({ workspaces, modelos, runs, onDone }: {
  workspaces: { id: string; nome: string }[];
  modelos: string[]; runs: LabRun[]; onDone: () => void;
}) {
  const [wsId, setWsId] = useState("");
  const [formato, setFormato] = useState("feed");
  const [sel, setSel] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [est, setEst] = useState<{ usd: number; limite: number; precisa: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [run, setRun] = useState<LabRun | null>(null);

  const estimate = async (confirmar = false) => {
    if (!wsId || !sel.length) { setErr("Escolha espaço e modelos."); return; }
    setErr(""); setBusy(true);
    const j = await api({ acao: "lab", workspaceId: wsId, formato, modelos: sel, prompt, confirmar });
    setBusy(false);
    if (j.error) { setErr(j.error); return; }
    if (j.run) { setRun(j.run); setEst(null); onDone(); return; }
    setEst({ usd: j.estimativa_usd, limite: j.limite_usd, precisa: j.precisa_confirmar });
  };

  return (
    <>
      <h3 style={{ margin: "26px 0 10px" }}><FlaskConical size={16} style={{ verticalAlign: -3 }} /> Laboratório de IA</h3>
      <p className="dash-hint">
        Mesmo briefing, brand kit e referências para cada modelo — as artes saem lado a lado com nota, tempo e custo.
      </p>
      <div className="lb-grid">
        <label className="lb-field"><span>Espaço / lead</span>
          <select value={wsId} onChange={(e) => setWsId(e.target.value)}>
            <option value="">Escolha…</option>
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.nome}</option>)}
          </select>
        </label>
        <label className="lb-field"><span>Formato</span>
          <select value={formato} onChange={(e) => setFormato(e.target.value)}>
            <option value="feed">Feed 1:1</option><option value="portrait">Retrato 4:5</option>
            <option value="story">Story 9:16</option>
          </select>
        </label>
        <label className="lb-field" style={{ gridColumn: "1 / -1" }}><span>Objetivo do post (opcional)</span>
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ex.: divulgar o rodízio de frutos do mar" />
        </label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        {modelos.map((m) => (
          <button key={m} type="button" className={`button button-small ${sel.includes(m) ? "button-primary" : "button-glass"}`}
            onClick={() => setSel((s) => s.includes(m) ? s.filter((x) => x !== m) : [...s, m].slice(0, 6))}>
            {sel.includes(m) && <Check size={12} />} {m.split("/")[1] ?? m}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void estimate(false)}>
          {busy ? <Loader2 size={13} className="spin" /> : <Play size={13} />} Estimar custo
        </button>
        {est && (
          <span className="dash-hint">
            Estimativa: <strong>US$ {est.usd}</strong> (limite US$ {est.limite})
          </span>
        )}
        {est && !est.precisa && (
          <button type="button" className="button button-primary button-small" disabled={busy} onClick={() => void estimate(true)}>
            Confirmar e gerar
          </button>
        )}
        {est?.precisa && <span className="form-error">Acima do limite — ajuste o campo “Limite do laboratório”.</span>}
        {err && <span className="form-error">{err}</span>}
      </div>
      {run && <RunCard run={run} fresh />}
    </>
  );
}

function RunCard({ run, fresh = false }: { run: LabRun; fresh?: boolean }) {
  const [zoom, setZoom] = useState<string | null>(null);
  const [setted, setSetted] = useState("");
  const setDefault = async (tier: string, modelo: string) => {
    const j = await api({ acao: "padrao", tier, modelo });
    setSetted(j.message ?? j.error ?? "");
  };
  return (
    <div className="ft-card" style={{ padding: 16, marginTop: 14 }}>
      <p className="dash-hint" style={{ margin: "0 0 4px" }}>
        {new Date(run.ts).toLocaleString("pt-BR")} — <strong>{run.ws}</strong> — {run.formato}
        {run.briefing ? ` — conceito: ${run.briefing}` : ""}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 12 }}>
        {run.resultados.map((r) => (
          <div key={r.modelo} className="ft-card" style={{ padding: 10 }}>
            <strong style={{ fontSize: 13 }}>{r.modelo.split("/")[1] ?? r.modelo}</strong>
            <p className="dash-hint" style={{ margin: "2px 0 8px", fontSize: 12 }}>{r.modelo}</p>
            {r.url
              ? <img src={r.url} alt={r.modelo} style={{ width: "100%", borderRadius: 8, cursor: "zoom-in" }}
                  onClick={() => setZoom(r.url ?? null)} />
              : <p className="form-error" style={{ fontSize: 12 }}>{r.erro ?? "falhou"}</p>}
            <p className="dash-hint" style={{ margin: "8px 0 0", fontSize: 12 }}>
              {r.review ? <>
                nota <strong>{r.review.total.toFixed(1)}</strong>
                {r.review.scores?.tipografia != null ? ` · tipografia ${r.review.scores.tipografia}` : ""}
              </> : ""}
              {" · "}{(r.tempoMs / 1000).toFixed(1)}s
              {" · US$ "}{(r.costUsd?.toFixed(3) ?? "—")}
            </p>
            {r.review?.critical?.length ? (
              <p className="form-error" style={{ fontSize: 11, margin: "4px 0 0" }}>
                {r.review.critical.join("; ")}
              </p>
            ) : null}
            {r.url && (
              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                <a className="button button-glass button-small" href={r.url} target="_blank" rel="noreferrer" download>
                  <Download size={12} /> Baixar
                </a>
                <button type="button" className="button button-glass button-small" onClick={() => setZoom(r.url ?? null)}>
                  <ZoomIn size={12} /> Ampliar
                </button>
                <select defaultValue="" style={{ fontSize: 12 }}
                  onChange={(e) => { if (e.target.value) void setDefault(e.target.value, r.modelo); e.target.value = ""; }}>
                  <option value="" disabled><Star size={10} /> padrão…</option>
                  <option value="essencial">Padrão essencial</option>
                  <option value="premium">Padrão premium</option>
                  <option value="avancado">Padrão avançado</option>
                </select>
              </div>
            )}
          </div>
        ))}
      </div>
      {setted && <p className="dash-hint" style={{ marginTop: 8 }}>{setted}</p>}
      {zoom && (
        <div onClick={() => setZoom(null)}
          style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(5,3,15,.9)", display: "grid", placeItems: "center", cursor: "zoom-out" }}>
          <img src={zoom} alt="zoom" style={{ maxWidth: "94vw", maxHeight: "94vh", borderRadius: 10 }} />
        </div>
      )}
      {fresh && <p className="dash-hint" style={{ marginTop: 8 }}>Comparação salva em “Comparações recentes”.</p>}
    </div>
  );
}
