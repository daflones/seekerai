"use client";

import { useEffect, useState } from "react";
import { copyText } from "./toast-host";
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
  prompt_enviado?: string;
  payload?: Record<string, unknown>;
};
type LabRun = {
  ts: string; ws: string; wsId: string; formato: string;
  modo?: "pipeline" | "direct" | "benchmark" | "intent" | "ucf" | "ucf_fixture";
  briefing: string | null; resultados: LabResult[];
  refs_enviadas?: { url: string; papel: string; permite_ia?: boolean | null }[];
};

type FieldDef = {
  key: string; label: string; desc?: string; placeholder?: string;
  type?: "text" | "number" | "textarea" | "select";
  options?: [string, string][]; def?: string;
};

const SECTIONS: { title: string; desc?: string; fields: FieldDef[] }[] = [
  {
    title: "Modelos de geração",
    desc: "Cadeias de imagem por modo — a ordem define o fallback automático.",
    fields: [
      { key: "social_img_essencial", label: "Cadeia essencial", placeholder: "google/gemini-nano-banana-2.1,openai/gpt-image-2.6-flare" },
      { key: "social_img_premium", label: "Cadeia premium", placeholder: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image" },
      { key: "social_img_avancado", label: "Modelos avançados (candidatas)", placeholder: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image" },
      { key: "social_layer_provider", label: "Provedor de extração (camadas editáveis)", type: "select", def: "auto", options: [
        ["auto", "Auto (Ideogram → Engine → Visão)"],
        ["ideogram", "Ideogram Layerize"],
        ["engine_light", "Layer Engine — leve (OCR + inpaint, CPU)"],
        ["engine_full", "Layer Engine — completo (Qwen-Image-Layered, GPU)"],
        ["vision", "Visão (Gemini OCR + edição generativa)"],
      ] },
    ],
  },
  {
    title: "Modelos de inteligência e direção artística",
    desc: "Vazio = cadeia padrão do provedor (Groq → OpenRouter).",
    fields: [
      { key: "social_modelo_ad", label: "Direção de arte", placeholder: "vazio = ladder Groq/OR padrão" },
      { key: "social_modelo_copy", label: "Copywriting", placeholder: "vazio = padrão" },
      { key: "social_modelo_review", label: "Avaliação visual", placeholder: "vazio = cadeia visão padrão" },
      { key: "social_modelo_edicao", label: "Edição de arte", placeholder: "vazio = mesma cadeia do modo" },
    ],
  },
  {
    title: "Versão do Creative Engine",
    desc: "O diretor de arte que produz o briefing da peça. v3 é o padrão de produção; v4 usa o Creative Brief estruturado.",
    fields: [
      { key: "social_prompt_v", label: "Diretor de arte", type: "select", def: "v3", options: [
        ["v3", "v3 — produção (atual)"],
        ["v4", "v4 — Creative Engine (teste)"],
        ["v2", "v2 — ideação básica"],
        ["v1", "v1 — baseline"],
      ] },
    ],
  },
  {
    title: "Avaliação e controle de qualidade",
    desc: "O avaliador multimodal usa os mesmos critérios, pesos e falhas críticas na geração e na avaliação sob demanda.",
    fields: [
      { key: "social_eval_mode", label: "Avaliação multimodal", type: "select", def: "auto", options: [
        ["auto", "Auto — desligada em modo teste"],
        ["sempre", "Sempre — avalia inclusive em modo teste"],
        ["nunca", "Nunca — nenhuma avaliação"],
      ], desc: "Auto preserva o modo teste econômico." },
      { key: "social_quality_target", label: "Nota mínima (0–10)", type: "number", placeholder: "8.5", desc: "Abaixo disso a peça pede refinamento." },
    ],
  },
  {
    title: "Refinamentos e tentativas",
    desc: "Total máximo de gerações por arte = min(Tentativas, 1 + Máx. refinamentos) — sem multiplicação oculta.",
    fields: [
      { key: "social_refine_mode", label: "Refinamento automático", type: "select", def: "auto", options: [
        ["auto", "Auto — refina após avaliação reprovar"],
        ["nao", "Não — só avalia, sem refinar"],
      ] },
      { key: "social_max_refines", label: "Máx. de refinamentos", type: "number", placeholder: "2", desc: "Edições de imagem após a geração inicial." },
      { key: "social_max_attempts", label: "Tentativas por arte", type: "number", placeholder: "3", desc: "Teto absoluto de chamadas de geração." },
      { key: "social_eval_pos_refino", label: "Reavaliar após refinar", type: "select", def: "sim", options: [
        ["sim", "Sim — cada refino é reavaliado"],
        ["nao", "Não — aceita o refino sem nota"],
      ] },
    ],
  },
  {
    title: "Limites e controle de custos",
    desc: "O limite do laboratório vale SOMENTE para as comparações do laboratório — a geração normal não tem teto em dólares (usa créditos por ação).",
    fields: [
      { key: "social_max_refs", label: "Limite de referências", type: "number", placeholder: "6" },
      { key: "social_lab_max_usd", label: "Limite do laboratório (US$)", type: "number", placeholder: "1.5", desc: "Teto por comparação no laboratório abaixo." },
    ],
  },
  {
    title: "Creative Reference Library",
    desc: "Repertório interno de design profissional — orienta COMO representar, nunca substitui as referências reais do cliente. Desligada por padrão (validação A/B por espaço).",
    fields: [
      { key: "social_reflib", label: "Biblioteca de design", type: "select", def: "0", options: [
        ["0", "Desligada (padrão)"],
        ["1", "Ativa — seleciona refs aprovadas"],
      ], desc: "Seleção automática por metadados — sem custo por geração." },
      { key: "social_reflib_max", label: "Refs de design por arte", type: "number", placeholder: "2", desc: "1 principal + até 1 complementar (teto 3)." },
      { key: "social_design_refs", label: "Pesquisa externa (Serper)", type: "select", def: "1", options: [
        ["1", "Ativa — busca repertório na web"],
        ["0", "Desligada"],
      ], desc: "Independente da biblioteca — custa 1 descrição visual por geração." },
    ],
  },
  {
    title: "Universal Creative Framework (UCF)",
    desc: "UCF é o motor padrão do Social Studio para todos os usuários. O desligamento global é o rollback emergencial — derruba toda resolução UCF para a V4 sem perder o override por espaço.",
    fields: [
      { key: "social_ucf_enabled", label: "UCF em produção", type: "select", def: "1", options: [
        ["1", "Ativo — motor padrão (recomendado)"],
        ["0", "Desligado globalmente — tudo cai na V4"],
      ], desc: "Kill-switch emergencial. Overrides por espaço (Motor em produção abaixo) seguem respeitados." },
      { key: "social_ucf_eval", label: "Avaliação UCF", type: "select", def: "0", options: [
        ["0", "Desligada (padrão — 1 imagem por arte)"],
        ["1", "Ativa — avaliação multimodal após a geração"],
      ], desc: "Custo extra de avaliação quando ativa. Refinamento segue os limites acima." },
      { key: "social_typo_specimens", label: "Espécime tipográfico", type: "select", def: "0", options: [
        ["0", "Desligado"],
        ["1", "Ativo — envia a amostra de fontes do kit ao modelo"],
      ], desc: "Só entra quando o espaço tem kit tipográfico aprovado; sem custo extra." },
    ],
  },
  {
    title: "Prompts avançados",
    desc: "Instruções extras anexadas ao diretor de arte e ao avaliador.",
    fields: [
      { key: "social_ad_prompt_extra", label: "Prompt extra — direção de arte", type: "textarea", placeholder: "Ex.: prefira fotografia realista" },
      { key: "social_negative_prompt", label: "Prompt negativo global", type: "textarea", placeholder: "Ex.: marca d'água, texto pequeno demais" },
      { key: "social_review_prompt_extra", label: "Prompt extra — avaliação", type: "textarea", placeholder: "Ex.: reprove qualquer texto pequeno" },
    ],
  },
];

// Presets manuais — aplicam valores no formulário; nada é salvo sem o
// clique em "Salvar configurações" e nada é aplicado automaticamente.
const PRESETS: { nome: string; desc: string; values: Record<string, string> }[] = [
  {
    nome: "Econômico", desc: "sem avaliação e sem refinamento",
    values: {
      social_eval_mode: "nunca", social_refine_mode: "nao",
      social_eval_pos_refino: "nao", social_max_refines: "0", social_max_attempts: "1",
    },
  },
  {
    nome: "Profissional", desc: "avaliação obrigatória + até 1 refinamento",
    values: {
      social_eval_mode: "sempre", social_refine_mode: "auto",
      social_max_refines: "1", social_eval_pos_refino: "sim", social_max_attempts: "2",
    },
  },
  {
    nome: "Máxima qualidade", desc: "V4 + avaliação obrigatória + até 2 refinamentos reavaliados",
    values: {
      social_prompt_v: "v4", social_eval_mode: "sempre", social_refine_mode: "auto",
      social_max_refines: "2", social_eval_pos_refino: "sim", social_max_attempts: "3",
      social_quality_target: "8.5",
    },
  },
];

function SettingField({ def, value, onChange }: {
  def: FieldDef; value: string; onChange: (v: string) => void;
}) {
  const body = def.type === "select" ? (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {(def.options ?? []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  ) : def.type === "textarea" ? (
    <textarea rows={2} value={value} placeholder={def.placeholder}
      onChange={(e) => onChange(e.target.value)} />
  ) : def.type === "number" ? (
    <input type="number" min={0} step={def.key.includes("usd") || def.key.includes("target") ? 0.1 : 1}
      value={value} placeholder={def.placeholder}
      onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input type="text" value={value} placeholder={def.placeholder}
      onChange={(e) => onChange(e.target.value)} />
  );
  return (
    <label className="lb-field" style={def.type === "textarea" ? { gridColumn: "1 / -1" } : undefined}>
      <span>{def.label}</span>
      {body}
      {def.desc ? <small className="lb-field-desc">{def.desc}</small> : null}
    </label>
  );
}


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
  const [workspaces, setWorkspaces] = useState<{ id: string; nome: string; engine?: string }[]>([]);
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
      <h3 style={{ margin: "0 0 10px" }}>Status das integrações</h3>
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
      <h3 style={{ margin: "0 0 6px" }}>Configuração do motor</h3>
      <p className="dash-hint" style={{ marginTop: 0 }}>
        Presets preenchem o formulário — nada é salvo sem clicar em Salvar.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {PRESETS.map((p) => (
          <button key={p.nome} type="button" className="button button-glass button-small"
            title={p.desc}
            onClick={() => setSettings((s) => ({ ...s, ...p.values }))}>
            {p.nome}
          </button>
        ))}
        <span className="dash-hint" style={{ alignSelf: "center", fontSize: 11 }}>
          Econômico / Profissional / Máxima qualidade — aplicar ≠ salvar
        </span>
      </div>
      {SECTIONS.map((sec) => (
        <div key={sec.title} className="ft-card" style={{ padding: 14, marginBottom: 12 }}>
          <strong style={{ fontSize: 13 }}>{sec.title}</strong>
          {sec.desc ? <p className="dash-hint" style={{ margin: "4px 0 10px" }}>{sec.desc}</p> : <div style={{ marginTop: 6 }} />}
          <div className="lb-grid">
            {sec.fields.map((f) => (
              <SettingField key={f.key} def={f} value={settings[f.key] || f.def || ""}
                onChange={(v) => setSettings((s) => ({ ...s, [f.key]: v }))} />
            ))}
          </div>
        </div>
      ))}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4 }}>
        <button type="button" className="button button-primary button-small" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />} Salvar configurações
        </button>
        {msg && <span className="dash-hint">{msg}</span>}
      </div>

      <DesignLib />

      <Lab workspaces={workspaces} modelos={modelos} onDone={() => void load()} />

      {/* ── Avaliação sob demanda (artes já geradas — sem re-gerar) ── */}
      <h3 style={{ margin: "22px 0 10px" }}>Avaliação e refinamento sob demanda</h3>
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
                <img loading="lazy" decoding="async" src={p.imagem} alt="" style={{ width: "100%", borderRadius: 8, display: "block" }} />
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

function Lab({ workspaces, modelos, onDone }: {
  workspaces: { id: string; nome: string; engine?: string }[];
  modelos: string[]; onDone: () => void;
}) {
  const [wsId, setWsId] = useState("");
  const [formato, setFormato] = useState("feed");
  const [sel, setSel] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [modo, setModo] = useState<"pipeline" | "direct" | "benchmark" | "intent" | "ucf" | "ucf_fixture">("pipeline");
  const [est, setEst] = useState<{ usd: number; limite: number; precisa: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [run, setRun] = useState<LabRun | null>(null);
  const [prevEst, setPrevEst] = useState<number | null>(null);
  const [prev, setPrev] = useState<Record<string, unknown> | null>(null);
  const [snapId, setSnapId] = useState("");
  const [genEst, setGenEst] = useState<number | null>(null);
  const [genImg, setGenImg] = useState<{ url: string; modelo: string | null; costUsd: number | null; tempoMs: number } | null>(null);
  // §9 — refs fixadas na ordem exata (uma URL por linha); vazio = automático.
  const [pinRefs, setPinRefs] = useState("");
  const [kitAviso, setKitAviso] = useState("");
  const pinUrls = pinRefs.split("\n").map((u) => u.trim()).filter(Boolean).slice(0, 6);
  // §4/§6 — controles independentes de referências do lab UCF.
  type RefsCtl = { ig: boolean; assets: boolean; spec: boolean; profs: "off" | "auto" | "pin"; zero: boolean };
  const [refsCtl, setRefsCtl] = useState<RefsCtl>({ ig: true, assets: true, spec: false, profs: "off", zero: false });
  const [refsOpen, setRefsOpen] = useState(false);
  const [refsData, setRefsData] = useState<{
    ig: { url: string; cats: string[]; score: number | null; desc: string | null; usada_recentemente: boolean }[];
    design_lib: { id: string; url: string; nome: string; nichos: string[] }[];
    assets: { url: string; tipo: string; finalidade: string | null; permite_ia: boolean; nome: string | null }[];
  } | null>(null);
  const [igPick, setIgPick] = useState(false);
  const [manualRefs, setManualRefs] = useState<{ url: string; permite_ia: boolean }[]>([]);
  const [profsSel, setProfsSel] = useState<string[]>([]);
  const [refExp, setRefExp] = useState(false); // experimento: gerar snapshot com outras refs
  const refsCfg = {
    ig: (refsCtl.ig ? "auto" : "off") as "auto" | "off",
    assets: refsCtl.assets,
    typoSpec: refsCtl.spec,
    profs: refsCtl.profs,
    profUrls: refsCtl.profs === "pin" && profsSel.length ? profsSel : undefined,
    manual: manualRefs.length ? manualRefs : undefined,
    zero: refsCtl.zero,
  };
  const loadRefs = async (id: string) => {
    const j = await api({ acao: "lab_refs", workspaceId: id });
    if (!j.error) setRefsData(j);
  };

  // Motor de produção do espaço selecionado (v4/intent/ucf) — override
  // vale para qualquer conta; "ucf" só cai para v4 se o kill-switch
  // global social_ucf_enabled estiver desligado (o backend avisa).
  const wsEngine = workspaces.find((w) => w.id === wsId)?.engine ?? "v4";
  const setEngine = async (engine: string) => {
    if (!wsId) return;
    const j = await api({ acao: "ws_engine", workspaceId: wsId, engine });
    if (j.message) setErr(j.engine === "v4" && engine === "ucf" ? j.message : "");
    if (j.error) setErr(j.error);
    onDone();
  };

  const estimate = async (confirmar = false) => {
    if (!wsId || !sel.length) { setErr("Escolha espaço e modelos."); return; }
    setErr(""); setBusy(true);
    const j = await api({ acao: "lab", workspaceId: wsId, formato, modelos: sel, prompt, modo,
      ref_urls: pinUrls.length ? pinUrls : undefined,
      refs_cfg: (modo === "ucf" || modo === "ucf_fixture") ? refsCfg : undefined, confirmar });
    setBusy(false);
    if (j.error) { setErr(j.error); return; }
    if (j.run) { setRun(j.run); setEst(null); onDone(); return; }
    setEst({ usd: j.estimativa_usd, limite: j.limite_usd, precisa: j.precisa_confirmar });
  };

  // Preview Creative Prompt (§20) — monta o prompt UCF SEM gerar imagem.
  const preview = async (confirmar = false) => {
    if (!wsId) { setErr("Escolha o espaço."); return; }
    setErr(""); setBusy(true); setPrev(null);
    const j = await api({
      acao: "ucf_preview", workspaceId: wsId, formato, prompt,
      fixture: modo === "ucf_fixture",
      ref_urls: pinUrls.length ? pinUrls : undefined, refs_cfg: refsCfg, confirmar,
    });
    setBusy(false);
    if (j.error) { setErr(j.error); return; }
    setKitAviso(String(j.aviso_kit ?? ""));
    if (j.preview) { setPrev(j.preview); setSnapId(j.snapshot_id ?? ""); setPrevEst(null); return; }
    setPrevEst(j.estimativa_usd ?? 0);
  };

  // "Gerar com este prompt" (§10) — reuso exato do snapshot do preview.
  const gerarSnapshot = async (confirmar = false) => {
    if (!snapId) return;
    setErr(""); setBusy(true); setGenImg(null);
    const j = await api({
      acao: "ucf_gerar", workspaceId: wsId, snapshotId: snapId,
      modelo: sel[0], confirmar,
      // §6 — experimento controlado: mesmo planejamento, outras refs.
      ref_urls: refExp && pinUrls.length ? pinUrls : undefined,
      refs_cfg: refExp ? refsCfg : undefined,
    });
    setBusy(false);
    if (j.error) { setErr(j.error); return; }
    if (j.gerado) { setGenImg(j.gerado); setGenEst(null); onDone(); return; }
    setGenEst(j.estimativa_usd ?? 0);
  };

  return (
    <>
      <h3 style={{ margin: "26px 0 10px" }}><FlaskConical size={16} style={{ verticalAlign: -3 }} /> Laboratório de comparação</h3>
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
        <label className="lb-field"><span>Motor em produção</span>
          <select value={wsEngine} disabled={!wsId} onChange={(e) => void setEngine(e.target.value)}>
            <option value="v4">V4 — compatibilidade/rollback</option>
            <option value="intent">Intent V1</option>
            <option value="ucf">UCF V1 — motor padrão</option>
          </select>
        </label>
        <label className="lb-field"><span>Modo experimental</span>
          <select value={modo} onChange={(e) => setModo(e.target.value as typeof modo)}>
            <option value="pipeline">Pipeline completo (copy + AD)</option>
            <option value="direct">Direct Creative (AD só intenção)</option>
            <option value="benchmark">Benchmark Brand Kit (prompt direto)</option>
            <option value="intent">Creative Intent Engine (1 chamada)</option>
            <option value="ucf">UCF V1 — automático (planner + builder)</option>
            <option value="ucf_fixture">UCF V1 — criativo fixo (teste C, sem planner)</option>
          </select>
        </label>
        <label className="lb-field" style={{ gridColumn: "1 / -1" }}><span>
          {modo === "benchmark" ? "Prompt natural — vai direto ao modelo, sem reescrita" : "Objetivo do post (opcional)"}
        </span>
          {modo === "benchmark"
            ? <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={10}
                style={{ width: "100%", fontFamily: "inherit", fontSize: 13 }}
                placeholder="Cole aqui o prompt completo — será enviado verbatim ao modelo com as referências" />
            : <input value={prompt} onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ex.: divulgar o rodízio de frutos do mar" />}
        </label>
        {(modo === "ucf" || modo === "ucf_fixture") && (
          <div className="lb-field" style={{ gridColumn: "1 / -1" }}>
            <button type="button" className="button button-glass button-small"
              onClick={() => {
                const open = !refsOpen;
                setRefsOpen(open);
                if (open && wsId && !refsData) void loadRefs(wsId);
              }}>
              {refsOpen ? "▾" : "▸"} Referências — controles de experimento
              <span className="dash-hint" style={{ marginLeft: 8, fontSize: 11 }}>
                {refsCtl.zero ? "nenhuma (zero)" :
                  [refsCtl.ig && "IG", refsCtl.assets && "assets", refsCtl.spec && "espécime",
                    refsCtl.profs === "auto" ? "profs auto" : refsCtl.profs === "pin" ? `profs ${profsSel.length}` : null,
                    manualRefs.length ? `manuais ${manualRefs.length}` : null,
                    pinUrls.length ? `fixadas ${pinUrls.length}` : null,
                  ].filter(Boolean).join(" · ") || "automático"}
              </span>
            </button>
          </div>
        )}
        {(modo === "ucf" || modo === "ucf_fixture") && refsOpen && (
          <div className="ft-card" style={{ gridColumn: "1 / -1", padding: 12 }}>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, alignItems: "center" }}>
              <label><input type="checkbox" checked={refsCtl.ig} disabled={refsCtl.zero}
                onChange={(e) => setRefsCtl((c) => ({ ...c, ig: e.target.checked }))} /> Instagram</label>
              <label><input type="checkbox" checked={refsCtl.assets} disabled={refsCtl.zero}
                onChange={(e) => setRefsCtl((c) => ({ ...c, assets: e.target.checked }))} /> Assets da marca</label>
              <label><input type="checkbox" checked={refsCtl.spec} disabled={refsCtl.zero}
                onChange={(e) => setRefsCtl((c) => ({ ...c, spec: e.target.checked }))} /> Espécime tipográfico</label>
              <label>Refs profissionais{" "}
                <select value={refsCtl.profs} disabled={refsCtl.zero} style={{ marginLeft: 4 }}
                  onChange={(e) => setRefsCtl((c) => ({ ...c, profs: e.target.value as RefsCtl["profs"] }))}>
                  <option value="off">off</option><option value="auto">automático</option><option value="pin">selecionar</option>
                </select></label>
              <label><input type="checkbox" checked={refsCtl.zero}
                onChange={(e) => setRefsCtl((c) => ({ ...c, zero: e.target.checked }))} /> <strong>Zero referências</strong> (explícito)</label>
            </div>
            {!refsCtl.zero && (
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                {refsCtl.ig && (
                  <div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
                      <label><input type="checkbox" checked={igPick}
                        onChange={(e) => {
                          setIgPick(e.target.checked);
                          if (!e.target.checked) setPinRefs("");
                          if (e.target.checked && wsId && !refsData) void loadRefs(wsId);
                        }} /> Selecionar fotos do Instagram manualmente</label>
                      <span className="dash-hint" style={{ fontSize: 11 }}>
                        {pinUrls.length ? `${pinUrls.length} fixadas (ordem de clique)` : "vazio = seleção automática por relevância"}
                      </span>
                    </div>
                    {igPick && refsData && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                        {refsData.ig.map((g) => {
                          const on = pinUrls.includes(g.url);
                          const ord = pinUrls.indexOf(g.url);
                          return (
                            <button key={g.url} type="button" title={`${g.desc ?? ""}\n[${g.cats.join(", ") || "sem categoria"}]${g.usada_recentemente ? "\nusada recentemente" : ""}`}
                              style={{ border: on ? "2px solid var(--accent, #7c5cff)" : "1px solid #333", borderRadius: 8, padding: 2, background: "none", cursor: "pointer", position: "relative" }}
                              onClick={() => setPinRefs(pinUrls.includes(g.url)
                                ? pinUrls.filter((u) => u !== g.url).join("\n")
                                : [...pinUrls, g.url].join("\n"))}>
                              <img loading="lazy" decoding="async" src={g.url} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, display: "block" }} />
                              {on && <span style={{ position: "absolute", top: 2, right: 4, fontSize: 10, fontWeight: 700, color: "#fff", textShadow: "0 0 4px #000" }}>{ord + 1}</span>}
                              <span style={{ display: "block", fontSize: 9, color: "#999", maxWidth: 72, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {g.cats[0] ?? "—"}{g.score != null ? ` ${g.score.toFixed(2)}` : ""}{g.usada_recentemente ? " ↺" : ""}
                              </span>
                            </button>
                          );
                        })}
                        {!refsData.ig.length && <span className="dash-hint" style={{ fontSize: 11 }}>Sem fotos cacheadas do Instagram — rode a análise do lead.</span>}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ fontSize: 12 }}>
                  <span style={{ display: "block", marginBottom: 6 }}>Referências manuais (upload — assunto principal):</span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {manualRefs.map((m, i) => (
                      <div key={m.url} style={{ border: "1px solid #333", borderRadius: 8, padding: 4, textAlign: "center" }}>
                        <img loading="lazy" decoding="async" src={m.url} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, display: "block" }} />
                        <label style={{ fontSize: 10, display: "block", marginTop: 2 }}>
                          <input type="checkbox" checked={m.permite_ia}
                            onChange={(e) => setManualRefs((a) => a.map((x, j) => j === i ? { ...x, permite_ia: e.target.checked } : x))} />
                          {" "}transformar
                        </label>
                        <button type="button" className="button button-glass button-small" style={{ fontSize: 9, padding: "0 4px" }}
                          onClick={() => setManualRefs((a) => a.filter((_, j) => j !== i))}>remover</button>
                      </div>
                    ))}
                    <label className="button button-glass button-small" style={{ cursor: "pointer" }}>
                      + upload
                      <input type="file" accept="image/*" multiple hidden
                        onChange={async (e) => {
                          const files = e.target.files; e.target.value = "";
                          if (!files?.length || !wsId) return;
                          const imagens = (await Promise.all([...files].slice(0, 4).map((f) => new Promise<string>((res) => {
                            const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f);
                          })))).filter((d) => d.startsWith("data:image"));
                          const j = await api({ acao: "lab_upload", workspaceId: wsId, imagens });
                          if (j.urls) setManualRefs((a) => [...a, ...j.urls.map((u: string) => ({ url: u, permite_ia: true }))].slice(0, 4));
                          else setErr(j.error ?? "Falha no upload.");
                        }} />
                    </label>
                  </div>
                </div>
                {refsCtl.profs === "pin" && refsData && (
                  <div>
                    <span style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
                      Creative Reference Library — selecionar ({profsSel.length}/3):
                    </span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {refsData.design_lib.map((r) => {
                        const on = profsSel.includes(r.url);
                        return (
                          <button key={r.id} type="button" title={r.nome}
                            style={{ border: on ? "2px solid var(--accent, #7c5cff)" : "1px solid #333", borderRadius: 8, padding: 2, background: "none", cursor: "pointer" }}
                            onClick={() => setProfsSel((a) => on ? a.filter((u) => u !== r.url) : [...a, r.url].slice(0, 3))}>
                            <img loading="lazy" decoding="async" src={r.url} alt={r.nome} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, display: "block" }} />
                            <span style={{ display: "block", fontSize: 9, color: "#999", maxWidth: 72, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.nome}</span>
                          </button>
                        );
                      })}
                      {!refsData.design_lib.length && <span className="dash-hint" style={{ fontSize: 11 }}>Biblioteca vazia — aprove referências na seção abaixo.</span>}
                    </div>
                  </div>
                )}
                <label className="lb-field"><span>Fixadas por URL (avançado — sobrepõe a seleção automática de IG)</span>
                  <textarea value={pinRefs} onChange={(e) => setPinRefs(e.target.value)} rows={2}
                    style={{ width: "100%", fontFamily: "monospace", fontSize: 11 }}
                    placeholder="https://…/ig/5.jpg&#10;https://…/ig/8.jpg" />
                </label>
              </div>
            )}
          </div>
        )}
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
        {(modo === "ucf" || modo === "ucf_fixture") && (
          <button type="button" className="button button-glass button-small" disabled={busy}
            onClick={() => void preview(false)}>
            Preview do prompt (sem gerar imagem)
          </button>
        )}
        {prevEst != null && !prev && (
          <button type="button" className="button button-primary button-small" disabled={busy}
            onClick={() => void preview(true)}>
            Confirmar preview — US$ {prevEst}
          </button>
        )}
        {err && <span className="form-error">{err}</span>}
      </div>
      {prev && (
        <div className="ft-card" style={{ padding: 14, marginTop: 12 }}>
          <p className="dash-hint" style={{ margin: "0 0 8px" }}>
            <strong>Preview Creative Prompt</strong> — sem geração de imagem
            {prev.fixture ? " · criativo fixo do benchmark (teste C)" : ` · planner: ${String(prev.modelo ?? "—")}`}
          </p>
          {kitAviso && <p className="form-error" style={{ fontSize: 12 }}>{kitAviso}</p>}
          {Array.isArray(prev.validacoes) && prev.validacoes.length ? (
            <p className="dash-hint" style={{ fontSize: 12 }}>Validações: {(prev.validacoes as string[]).join("; ")}</p>
          ) : null}
          {Array.isArray(prev.referencias) && prev.referencias.length ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0 8px" }}>
              {(prev.referencias as { url: string; descricao: string }[]).map((r, i) => (
                <span key={r.url} title={r.descricao}>
                  <img loading="lazy" decoding="async" src={r.url} alt={`REF${i + 1}`} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 6, display: "block" }} />
                  <span className="dash-hint" style={{ fontSize: 9 }}>REF{i + 1}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="dash-hint" style={{ fontSize: 11 }}>Zero referências encaminhadas — o gerador cria a cena do zero.</p>
          )}
          <details open style={{ fontSize: 12 }}>
            <summary style={{ cursor: "pointer" }}>Prompt final (copiável)</summary>
            <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, maxHeight: 320, overflow: "auto", margin: "6px 0" }}>
              {String(prev.prompt_enviado ?? "")}
            </pre>
            <button type="button" className="button button-glass button-small"
              onClick={() => void copyText(String(prev.prompt_enviado ?? ""), "Prompt copiado!")}>
              Copiar prompt
            </button>
            {snapId && !genImg && (
              <span style={{ marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <button type="button" className="button button-primary button-small" disabled={busy}
                  onClick={() => void gerarSnapshot(false)}>
                  Gerar com este prompt
                </button>
                <label className="dash-hint" style={{ fontSize: 10 }}>
                  <input type="checkbox" checked={refExp} onChange={(e) => setRefExp(e.target.checked)} />
                  {" "}experimento com as refs do painel (mesmo planejamento)
                </label>
              </span>
            )}
            {genEst != null && !genImg && (
              <button type="button" className="button button-primary button-small" disabled={busy}
                style={{ marginLeft: 6 }} onClick={() => void gerarSnapshot(true)}>
                Confirmar geração — US$ {genEst}
              </button>
            )}
            {genImg && (
              <div style={{ marginTop: 10 }}>
                <img loading="lazy" decoding="async" src={genImg.url} alt="arte UCF" style={{ maxWidth: 320, width: "100%", borderRadius: 8 }} />
                <p className="dash-hint" style={{ fontSize: 12, marginTop: 6 }}>
                  {genImg.modelo} · {(genImg.tempoMs / 1000).toFixed(1)}s · US$ {genImg.costUsd?.toFixed(3) ?? "—"}
                  {" · snapshot reutilizado (planner não reexecutado)"}
                </p>
              </div>
            )}
          </details>
          <details style={{ fontSize: 12, marginTop: 8 }}>
            <summary style={{ cursor: "pointer" }}>Resposta do planner / decisões criativas</summary>
            <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, maxHeight: 240, overflow: "auto", margin: "6px 0" }}>
              {String(prev.resposta_bruta || JSON.stringify(prev.parsed, null, 1))}
            </pre>
          </details>
          <details style={{ fontSize: 12, marginTop: 8 }}>
            <summary style={{ cursor: "pointer" }}>User prompt ao planner + referências + payload</summary>
            <pre style={{ whiteSpace: "pre-wrap", fontSize: 11, maxHeight: 300, overflow: "auto", margin: "6px 0" }}>
              {String(prev.user ?? "")}{"\n\n"}
              {JSON.stringify({ referencias: prev.referencias, payload: prev.payload_previsto }, null, 1)}
            </pre>
          </details>
        </div>
      )}
      {run && <RunCard run={run} fresh />}
    </>
  );
}

type DesignRefRow = {
  id: string; nome: string; arquivo: string; status: string; polaridade: string;
  nichos: string[]; linguagem: string[]; personalidade: string[];
  tipo_conteudo: string[]; formato: string[]; elementos: string[];
  principios: string[]; evitar: string[]; pontos_fortes: string[];
  composicao: string; tipografia: string; fotografia: string; cromatica: string;
  densidade_texto: string; intensidade_grafica: string; humanizacao: string; cta: string;
  uso_count: number; nota_interna: string;
};

const REF_EDIT_ARR: [string, string][] = [
  ["nichos", "Nichos (vírgula)"], ["linguagem", "Linguagem visual"],
  ["personalidade", "Personalidade"], ["tipo_conteudo", "Tipos de conteúdo"],
  ["formato", "Formatos"], ["elementos", "Elementos gráficos"],
  ["pontos_fortes", "Pontos fortes"], ["principios", "Princípios reaproveitáveis"],
  ["evitar", "NÃO reproduzir"],
];
const REF_EDIT_STR: [string, string][] = [
  ["nome", "Nome"], ["composicao", "Composição"], ["tipografia", "Tipografia"],
  ["fotografia", "Fotografia"], ["cromatica", "Estratégia cromática"],
  ["nota_interna", "Nota interna"],
];
const REF_EDIT_ENUM: [string, string, [string, string][]][] = [
  ["densidade_texto", "Densidade de texto", [["nenhuma","Nenhuma"],["baixa","Baixa"],["media","Média"],["alta","Alta"]]],
  ["intensidade_grafica", "Intensidade gráfica", [["nenhuma","Nenhuma"],["baixa","Baixa"],["media","Média"],["alta","Alta"]]],
  ["humanizacao", "Humanização", [["ausente","Ausente"],["sutil","Sutil"],["protagonista","Protagonista"]]],
  ["cta", "CTA", [["ausente","Ausente"],["discreto","Discreto"],["destaque","Destaque"]]],
];

function DesignLib() {
  const [refs, setRefs] = useState<DesignRefRow[]>([]);
  const [fStatus, setFStatus] = useState("");
  const [fPol, setFPol] = useState("");
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [patch, setPatch] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  const load = async () => {
    const j = await api({ acao: "refs_listar", ...(fStatus ? { status: fStatus } : {}), ...(fPol ? { polaridade: fPol } : {}), ...(q ? { q } : {}) });
    setRefs(j.refs ?? []);
  };
  useEffect(() => { void load(); }, [fStatus, fPol]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("upload"); setMsg("");
    const imagens = (await Promise.all([...files].slice(0, 10).map((f) => new Promise<string>((res) => {
      const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(f);
    })))).filter((d) => d.startsWith("data:image"));
    if (imagens.length) {
      const j = await api({ acao: "refs_upload", imagens });
      setMsg(j.error ?? `${j.total ?? 0} referência(s) enviada(s) — edite a catalogação e aprove.`);
    }
    setBusy(null); void load();
  };

  const savePatch = async (id: string, extra?: Record<string, unknown>) => {
    setBusy(id); const j = await api({ acao: "refs_editar", id, patch: { ...patch, ...extra } });
    setMsg(j.message ?? j.error ?? ""); setBusy(null);
    if (extra) setPatch({}); void load();
  };

  const excluir = async (id: string) => {
    setBusy(id); const j = await api({ acao: "refs_excluir", id });
    setMsg(j.message ?? j.error ?? ""); setBusy(null); void load();
  };

  return (
    <>
      <h3 style={{ margin: "26px 0 6px" }}>Creative Reference Library — referências de design</h3>
      <p className="dash-hint" style={{ marginTop: 0 }}>
        Galeria interna: envie artes profissionais, catalogue a ficha de design e aprove.
        Somente refs <strong>positivas aprovadas</strong> entram como imagem; negativas viram “o que evitar”.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <label className="button button-primary button-small" style={{ cursor: "pointer" }}>
          {busy === "upload" ? "Enviando…" : "Enviar imagens"}
          <input type="file" accept="image/*" multiple hidden
            onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
        </label>
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
          <option value="">Todos os status</option>
          <option value="pendente">Pendentes</option>
          <option value="aprovada">Aprovadas</option>
          <option value="inativa">Inativas</option>
        </select>
        <select value={fPol} onChange={(e) => setFPol(e.target.value)}>
          <option value="">Positivas + negativas</option>
          <option value="positiva">Positivas</option>
          <option value="negativa">Negativas</option>
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void load()}
          placeholder="Filtrar por nicho/linguagem…" style={{ minWidth: 200 }} />
        {msg && <span className="dash-hint">{msg}</span>}
      </div>
      <div className="lb-grid">
        {refs.map((r) => (
          <div key={r.id} className="ft-card" style={{ padding: 10 }}>
            <img loading="lazy" decoding="async" src={r.arquivo} alt={r.nome} style={{ width: "100%", borderRadius: 8, display: "block", aspectRatio: "1", objectFit: "cover" }} />
            <p style={{ margin: "8px 0 2px", fontSize: 12 }}><strong>{r.nome}</strong></p>
            <p className="dash-hint" style={{ margin: 0, fontSize: 11 }}>
              {r.polaridade === "negativa" ? "⛔ negativa · " : ""}{r.status} · {r.nichos.slice(0, 3).join(", ") || "sem nicho"} · usada {r.uso_count}×
            </p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              <button type="button" className="button button-glass button-small"
                onClick={() => { setEditId(editId === r.id ? null : r.id); setPatch({}); }}>
                {editId === r.id ? "Fechar" : "Catalogar"}
              </button>
              {r.status !== "aprovada" && (
                <button type="button" className="button button-glass button-small" disabled={busy === r.id}
                  onClick={() => void savePatch(r.id, { status: "aprovada" })}>Aprovar</button>
              )}
              {r.status === "aprovada" && (
                <button type="button" className="button button-glass button-small" disabled={busy === r.id}
                  onClick={() => void savePatch(r.id, { status: "inativa" })}>Desativar</button>
              )}
              {r.status === "inativa" && (
                <button type="button" className="button button-glass button-small" disabled={busy === r.id}
                  onClick={() => void savePatch(r.id, { status: "aprovada" })}>Reativar</button>
              )}
              <button type="button" className="button button-glass button-small" disabled={busy === r.id}
                onClick={() => void savePatch(r.id, { polaridade: r.polaridade === "negativa" ? "positiva" : "negativa" })}>
                {r.polaridade === "negativa" ? "→ positiva" : "→ negativa"}
              </button>
              <button type="button" className="button button-glass button-small" disabled={busy === r.id}
                onClick={() => void excluir(r.id)}>Excluir</button>
            </div>
            {editId === r.id && (
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                {REF_EDIT_STR.map(([k, l]) => (
                  <label key={k} className="lb-field"><span>{l}</span>
                    <input defaultValue={String(r[k as keyof DesignRefRow] ?? "")}
                      onChange={(e) => setPatch((p) => ({ ...p, [k]: e.target.value }))} />
                  </label>
                ))}
                {REF_EDIT_ARR.map(([k, l]) => (
                  <label key={k} className="lb-field"><span>{l}</span>
                    <input defaultValue={(r[k as keyof DesignRefRow] as string[] ?? []).join(", ")}
                      placeholder="separe por vírgula"
                      onChange={(e) => setPatch((p) => ({ ...p, [k]: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) }))} />
                  </label>
                ))}
                {REF_EDIT_ENUM.map(([k, l, opts]) => (
                  <label key={k} className="lb-field"><span>{l}</span>
                    <select defaultValue={String(r[k as keyof DesignRefRow] ?? opts[0][0])}
                      onChange={(e) => setPatch((p) => ({ ...p, [k]: e.target.value }))}>
                      {opts.map(([v, ll]) => <option key={v} value={v}>{ll}</option>)}
                    </select>
                  </label>
                ))}
                <button type="button" className="button button-primary button-small" disabled={busy === r.id}
                  onClick={() => void savePatch(r.id)}>Salvar catalogação</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {!refs.length && <p className="dash-hint">Nenhuma referência cadastrada — envie as primeiras acima.</p>}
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
        {run.modo && run.modo !== "pipeline" ? ` — ${run.modo === "direct" ? "Direct Creative" : run.modo === "intent" ? "Creative Intent Engine" : run.modo === "ucf" ? "UCF V1" : run.modo === "ucf_fixture" ? "UCF V1 Fixture (teste C)" : "Benchmark Brand Kit"}` : ""}
        {run.briefing ? ` — conceito: ${run.briefing}` : ""}
      </p>
      {run.refs_enviadas?.length ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "4px 0 8px" }}>
          {run.refs_enviadas.map((r, i) => (
            <span key={r.url} title={`${r.papel}${r.permite_ia === false ? " (preservar)" : r.permite_ia ? " (transformar)" : ""}`}>
              <img loading="lazy" decoding="async" src={r.url} alt={`REF${i + 1}`} style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6, display: "block" }} />
              <span className="dash-hint" style={{ fontSize: 9 }}>{r.papel.replace(/referencia_|especime_/, "")}</span>
            </span>
          ))}
        </div>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 12 }}>
        {run.resultados.map((r) => (
          <div key={r.modelo} className="ft-card" style={{ padding: 10 }}>
            <strong style={{ fontSize: 13 }}>{r.modelo.split("/")[1] ?? r.modelo}</strong>
            <p className="dash-hint" style={{ margin: "2px 0 8px", fontSize: 12 }}>{r.modelo}</p>
            {r.url
              ? <img loading="lazy" decoding="async" src={r.url} alt={r.modelo} style={{ width: "100%", borderRadius: 8, cursor: "zoom-in" }}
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
            {r.prompt_enviado && (
              <details style={{ marginTop: 6, fontSize: 11 }}>
                <summary style={{ cursor: "pointer" }}>prompt enviado</summary>
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 10, maxHeight: 180, overflow: "auto", margin: "4px 0" }}>{r.prompt_enviado}</pre>
                {r.payload && (
                  <pre style={{ whiteSpace: "pre-wrap", fontSize: 10, maxHeight: 180, overflow: "auto", margin: "4px 0" }}>{JSON.stringify(r.payload, null, 1)}</pre>
                )}
              </details>
            )}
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
          <img loading="lazy" decoding="async" src={zoom} alt="zoom" style={{ maxWidth: "94vw", maxHeight: "94vh", borderRadius: 10 }} />
        </div>
      )}
      {fresh && <p className="dash-hint" style={{ marginTop: 8 }}>Comparação salva em “Comparações recentes”.</p>}
    </div>
  );
}
