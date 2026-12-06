"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Download, FlaskConical, Loader2, Play } from "lucide-react";

// Logo Lab V3 — compara o motor determinístico com restauração generativa
// (GPT Image Sunburst / Gemini 3 Pro Image via OpenRouter). Cada provedor
// só é chamado por clique manual e respeita o orçamento por execução.
// Inspeção forense por etapas: original → bruta da IA → pós-contorno →
// master → variantes. BRIA/BiRefNet/remove.bg preservados como futuros.

type Provider = { id: string; nome: string; custoEst: number; env: string | null; notas: string; configurado: boolean; tipo: "extracao" | "generativo"; futuro?: boolean };
type Preset = { id: string; nome: string };
type LogoAsset = { id: string; nome: string; url: string; workspace_id: string };
type RunRecord = {
  ts: string; metodo: string; tipo: string; modelo: string | null; preset?: string | null;
  hashOriginal: string; hashMaster?: string; hashResultado?: string; tempoMs: number;
  custoEstimado: number; custoReal: number | null; status: string;
  haloPx: number; transparenciaNativa: boolean; confianca: number;
};
type RunResult = {
  providerId: string; nome: string; tempoMs: number; custoEstimado?: number; custoEst?: number; custoReal?: number | null;
  metodo: string; modelo?: string | null; status?: string; preset?: string | null; prompt?: string | null;
  transparenciaNativa?: boolean; alphaCoverage?: number; haloPx?: number; confianca?: number;
  corFundoControlada?: string | null; posProcessamento?: string[]; quality?: string;
  warnings: string[]; erro?: string;
  png: string | null; bruta?: string | null; antesContorno?: string | null;
  branca: string | null; preta: string | null;
  statusVariantes?: { branca?: string; preta?: string };
  brancaStatus?: string; pretaStatus?: string;
};

const BGS: { id: string; label: string; css: React.CSSProperties }[] = [
  { id: "branco", label: "Branco", css: { background: "#ffffff" } },
  { id: "preto", label: "Preto", css: { background: "#0b0d12" } },
  { id: "cinza", label: "Cinza", css: { background: "#8a919c" } },
  {
    id: "quadriculado", label: "Quadriculado", css: {
      backgroundColor: "#e6e6e6",
      backgroundImage: "linear-gradient(45deg,#b5b5b5 25%,transparent 25%),linear-gradient(-45deg,#b5b5b5 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#b5b5b5 75%),linear-gradient(-45deg,transparent 75%,#b5b5b5 75%)",
      backgroundSize: "20px 20px", backgroundPosition: "0 0,0 10px,10px -10px,-10px 0",
    },
  },
  { id: "colorido", label: "Colorido", css: { background: "linear-gradient(135deg,#e63946,#f4a261,#2a9d8f,#264653)" } },
];

// Etapas de inspeção (§10.4): bruta → pós-contorno → master → variantes.
const STAGES: { key: "bruta" | "antesContorno" | "png" | "branca" | "preta"; label: string }[] = [
  { key: "bruta", label: "Bruta da IA" },
  { key: "antesContorno", label: "Pós-contorno" },
  { key: "png", label: "Master transp." },
  { key: "branca", label: "Branca" },
  { key: "preta", label: "Preta" },
];
const GRID = `170px repeat(${STAGES.length}, 1fr)`;

function Tile({ src, label, bgCss, zoom, status, download }: {
  src: string | null; label: string; bgCss: React.CSSProperties; zoom: number;
  status?: string | null; download?: string;
}) {
  const compact = !src && status && status !== "aprovada" && status !== "revisao";
  if (compact) {
    return (
      <div style={{
        border: "1px dashed var(--border)", borderRadius: 8, padding: "8px 10px",
        fontSize: 11, color: "#999", maxWidth: 170,
      }}>
        {status === "nao_gerada" ? "não gerada" : status === "indisponivel"
          ? "incompatível — identidade depende das cores" : status}
      </div>
    );
  }
  return (
    <div>
      <div style={{ ...bgCss, borderRadius: 8, minHeight: 130, display: "flex", alignItems: "center", justifyContent: "center", overflow: "auto" }}>
        {src
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={src} alt={label} style={{ width: `${zoom}%`, maxWidth: "none", imageRendering: zoom >= 400 ? "pixelated" : "auto" }} />
          : <span className="so-muted" style={{ fontSize: 11 }}>{status === "revisao" ? "em revisão" : "—"}</span>}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 4, alignItems: "center" }}>
        {src && (
          <a href={src} download={download ?? `logo-${label}.png`}
            className="button button-glass button-small" style={{ fontSize: 11 }}>
            <Download size={11} /> PNG
          </a>
        )}
        {status === "revisao" && <span style={{ fontSize: 11, color: "#e0a050" }}>em revisão</span>}
        {status === "aprovada" && <span style={{ fontSize: 11, color: "#6cc070" }}><Check size={10} /> aprovada</span>}
      </div>
    </div>
  );
}

export function AdminLogoLab() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [logos, setLogos] = useState<LogoAsset[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [orcamento, setOrcamento] = useState(0.15);
  const [url, setUrl] = useState("");
  const [bg, setBg] = useState("quadriculado");
  const [bgCustom, setBgCustom] = useState("#3a5a8c");
  const [useCustomBg, setUseCustomBg] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);
  const [err, setErr] = useState("");
  // controles experimentais (§10.3)
  const [preset, setPreset] = useState("faithful-v1");
  const [customPrompt, setCustomPrompt] = useState("");
  const [quality, setQuality] = useState<"low" | "medium" | "high">("high");
  const [nativoAlpha, setNativoAlpha] = useState(true);
  const [bgColor, setBgColor] = useState("#2ee6a8");
  const [postProcess, setPostProcess] = useState<"auto" | "none" | "full">("auto");
  const [genVariantes, setGenVariantes] = useState(true);

  useEffect(() => {
    void fetch("/api/admin/logo-lab").then((r) => r.json()).then((j) => {
      setProviders(j.providers ?? []);
      setPresets(j.presets ?? []);
      setLogos(j.logos ?? []);
      setRuns(j.runs ?? []);
      if (j.orcamentoUsd) setOrcamento(j.orcamentoUsd);
    }).catch(() => setErr("Falha ao carregar laboratório"));
  }, []);

  async function run(p: Provider) {
    if (!url) { setErr("Escolha uma logo ou cole uma URL"); return; }
    setErr(""); setBusy(p.id);
    const j = await fetch("/api/admin/logo-lab", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: p.id, url, preset,
        customPrompt: preset === "custom" ? customPrompt : undefined,
        opts: { quality, nativoAlpha, bgColor, postProcess, genVariantes },
      }),
    }).then((r) => r.json()).catch(() => ({ error: "falha de rede" }));
    setBusy(null);
    if (j.error) { setErr(`${p.nome}: ${j.error}`); return; }
    setResults((rs) => [...rs.filter((x) => x.providerId !== p.id), {
      providerId: p.id, nome: p.nome, ...j,
    }]);
  }

  const bgCss = useCustomBg ? { background: bgCustom } : (BGS.find((b) => b.id === bg)?.css ?? {});
  const estAtual = (p: Provider) => p.tipo === "generativo"
    ? p.custoEst * (quality === "high" ? 1.3 : quality === "low" ? 0.6 : 1) : p.custoEst;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* entrada: logo do storage ou URL */}
      <section className="ai-card" style={{ padding: 16 }}>
        <h3 style={{ margin: "0 0 10px" }}><FlaskConical size={16} /> Fonte da logo</h3>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input value={url} onChange={(e) => setUrl(e.target.value)}
            placeholder="URL da imagem (ou clique numa logo abaixo)"
            style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "inherit" }} />
        </div>
        <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
          {logos.map((l) => (
            <button key={l.id} type="button" onClick={() => setUrl(l.url)}
              title={l.nome}
              style={{
                border: url === l.url ? "2px solid #7c6cf0" : "1px solid var(--border)",
                borderRadius: 10, padding: 6, background: "var(--surface)", cursor: "pointer", flex: "0 0 auto",
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.url} alt={l.nome} style={{ height: 56, maxWidth: 120, objectFit: "contain", display: "block" }} />
            </button>
          ))}
        </div>
      </section>

      {/* controles experimentais (§10.3) */}
      <section className="ai-card" style={{ padding: 16 }}>
        <h3 style={{ margin: "0 0 10px" }}>Configuração do experimento</h3>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, alignItems: "flex-end" }}>
          <label style={{ display: "grid", gap: 4 }}>
            Preset de prompt
            <select value={preset} onChange={(e) => setPreset(e.target.value)}
              style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--surface)", color: "inherit" }}>
              {presets.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              {!presets.length && <option value="faithful-v1">Faithful Logo Restoration V1</option>}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            Qualidade (GPT)
            <select value={quality} onChange={(e) => setQuality(e.target.value as "low" | "medium" | "high")}
              style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--surface)", color: "inherit" }}>
              <option value="low">low (~×0.6 custo)</option>
              <option value="medium">medium</option>
              <option value="high">high (~×1.3 custo)</option>
            </select>
          </label>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={nativoAlpha} onChange={(e) => setNativoAlpha(e.target.checked)} />
            Alpha nativo (GPT)
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            Fundo sólido (sem alpha)
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)}
              style={{ width: 44, height: 30, border: "1px solid var(--border)", borderRadius: 6, background: "var(--surface)" }} />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            Pós-processamento
            <select value={postProcess} onChange={(e) => setPostProcess(e.target.value as "auto" | "none" | "full")}
              style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--surface)", color: "inherit" }}>
              <option value="auto">adaptativo (auto)</option>
              <option value="none">nenhum (bruta → master)</option>
              <option value="full">completo (extractAdaptive)</option>
            </select>
          </label>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={genVariantes} onChange={(e) => setGenVariantes(e.target.checked)} />
            Gerar variantes mono
          </label>
          <span className="so-muted" style={{ marginLeft: "auto" }}>
            Orçamento/execução: <b>US$ {orcamento.toFixed(2)}</b>
          </span>
        </div>
        {preset === "custom" && (
          <textarea value={customPrompt} onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="Prompt personalizado de restauração…"
            rows={6}
            style={{ marginTop: 10, width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", color: "inherit", fontFamily: "monospace", fontSize: 12 }} />
        )}
      </section>

      {/* providers */}
      <section className="ai-card" style={{ padding: 16 }}>
        <h3 style={{ margin: "0 0 10px" }}>Métodos</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {providers.map((p) => {
            const est = estAtual(p);
            const over = est > orcamento;
            return (
              <div key={p.id} style={{
                border: "1px solid var(--border)", borderRadius: 10, padding: 12,
                minWidth: 220, flex: "1 1 220px", opacity: p.futuro ? 0.55 : 1,
              }}>
                <strong>{p.nome}</strong>
                <span style={{
                  display: "inline-block", marginLeft: 6, fontSize: 10, padding: "2px 6px",
                  borderRadius: 6, background: p.tipo === "generativo" ? "#4a3a8a" : "#2d4a3a", color: "#fff",
                }}>{p.tipo === "generativo" ? "generativo" : "extração"}</span>
                {p.futuro && <span style={{ fontSize: 10, marginLeft: 4, color: "#999" }}>(futuro)</span>}
                <p className="so-muted" style={{ margin: "6px 0", fontSize: 12 }}>{p.notas}</p>
                <p style={{ margin: "6px 0", fontSize: 12 }}>
                  Custo est.: <b style={over ? { color: "#e88" } : undefined}>{est ? `US$ ${est.toFixed(3)}` : "grátis"}</b>
                  {over && <> · <AlertTriangle size={11} /> acima do orçamento</>}
                  {p.env && !p.configurado && <> · <AlertTriangle size={11} /> {p.env} ausente (Integrações)</>}
                </p>
                <button type="button" className="button button-primary button-small"
                  disabled={!p.configurado || busy !== null || over} onClick={() => void run(p)}>
                  {busy === p.id ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                  {busy === p.id ? "Processando…" : p.id === "engine" ? "Rodar (grátis)" : `Testar (~US$ ${est.toFixed(2)})`}
                </button>
              </div>
            );
          })}
        </div>
        {err && <p style={{ color: "#e88", fontSize: 13, marginTop: 10 }}><AlertTriangle size={12} /> {err}</p>}
      </section>

      {/* controles de visualização */}
      {results.length > 0 && (
        <section className="ai-card" style={{ padding: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 13 }}>Fundo:</span>
          {BGS.map((b) => (
            <button key={b.id} type="button"
              className={`button button-small ${bg === b.id && !useCustomBg ? "button-primary" : "button-glass"}`}
              onClick={() => { setBg(b.id); setUseCustomBg(false); }}>{b.label}</button>
          ))}
          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
            <input type="checkbox" checked={useCustomBg} onChange={(e) => setUseCustomBg(e.target.checked)} />
            Personalizado
            <input type="color" value={bgCustom} onChange={(e) => { setBgCustom(e.target.value); setUseCustomBg(true); }}
              style={{ width: 30, height: 24, border: "1px solid var(--border)", borderRadius: 5, background: "var(--surface)" }} />
          </label>
          <span style={{ fontSize: 13, marginLeft: 12 }}>Zoom:</span>
          {[100, 200, 400].map((z) => (
            <button key={z} type="button" className={`button button-small ${zoom === z ? "button-primary" : "button-glass"}`}
              onClick={() => setZoom(z)}>{z}%</button>
          ))}
        </section>
      )}

      {/* comparação lado a lado por etapas */}
      {results.length > 0 && (
        <section className="ai-card" style={{ padding: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: GRID, gap: 10, marginBottom: 8 }}>
            <div />
            {STAGES.map((s) => <strong key={s.key} style={{ fontSize: 12 }}>{s.label}</strong>)}
          </div>
          {/* original — referência única, não repetida nas colunas */}
          <div style={{ display: "grid", gridTemplateColumns: GRID, gap: 10, alignItems: "start", marginBottom: 18 }}>
            <strong style={{ fontSize: 13 }}>Original</strong>
            <Tile src={url} label="original" bgCss={bgCss} zoom={zoom} download="logo-original.png" />
            {STAGES.slice(1).map((s) => <div key={s.key} />)}
          </div>

          {results.map((r) => (
            <div key={r.providerId} style={{ marginBottom: 18 }}>
              <div style={{ display: "grid", gridTemplateColumns: GRID, gap: 10, alignItems: "start" }}>
                <div>
                  <strong style={{ fontSize: 13 }}>{r.nome}</strong>
                  {r.status === "reconstruida_pendente" && (
                    <div style={{ fontSize: 11, color: "#c9a0e0", marginTop: 4 }}>
                      <AlertTriangle size={10} /> reconstruída por IA — pendente de revisão manual
                    </div>
                  )}
                  <div className="so-muted" style={{ fontSize: 12, marginTop: 6 }}>
                    {r.tempoMs}ms · {r.custoReal != null ? `US$ ${r.custoReal.toFixed(3)} real` : (r.custoEstimado ?? r.custoEst) ? `US$ ${(r.custoEstimado ?? r.custoEst)!.toFixed(3)} est.` : "grátis"}
                    {r.modelo && <> · {r.modelo.split("/")[1] ?? r.modelo}</>}
                    {r.preset && <> · {r.preset}</>}
                    {r.quality && <> · {r.quality}</>}
                    {r.transparenciaNativa === false && <> · transp. pós-proc.</>}
                    {r.corFundoControlada && <> · fundo {r.corFundoControlada}</>}
                    {typeof r.alphaCoverage === "number" && <> · alpha {(r.alphaCoverage * 100).toFixed(0)}%</>}
                    {typeof r.haloPx === "number" && <> · halo {r.haloPx}px</>}
                    {typeof r.confianca === "number" && <> · qc {r.confianca.toFixed(2)}</>}
                  </div>
                  {r.posProcessamento?.length ? (
                    <div className="so-muted" style={{ fontSize: 11, marginTop: 4 }}>
                      pós-proc: {r.posProcessamento.join(" → ")}
                    </div>
                  ) : null}
                  {r.prompt && (
                    <details style={{ marginTop: 6, fontSize: 11 }}>
                      <summary className="so-muted" style={{ cursor: "pointer" }}>prompt enviado</summary>
                      <pre style={{ whiteSpace: "pre-wrap", fontSize: 10, maxHeight: 160, overflow: "auto", background: "var(--surface)", padding: 8, borderRadius: 6 }}>{r.prompt}</pre>
                    </details>
                  )}
                  {r.warnings?.map((w, i) => (
                    <div key={i} style={{ fontSize: 11, color: "#e0a050", marginTop: 4 }}><AlertTriangle size={10} /> {w}</div>
                  ))}
                </div>
                {STAGES.map((s) => {
                  const src = s.key === "png" ? r.png : r[s.key] ?? null;
                  const st = s.key === "branca" ? (r.statusVariantes?.branca ?? r.brancaStatus)
                    : s.key === "preta" ? (r.statusVariantes?.preta ?? r.pretaStatus) : null;
                  return (
                    <Tile key={s.key} src={src} label={`${r.providerId}-${s.key}`} bgCss={bgCss} zoom={zoom}
                      status={st} download={`logo-${r.providerId}-${s.key}.png`} />
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* histórico de auditoria dos testes */}
      {runs.length > 0 && (
        <section className="ai-card" style={{ padding: 16 }}>
          <h3 style={{ margin: "0 0 10px" }}>Histórico de testes (auditoria)</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--muted, #999)" }}>
                  <th style={{ padding: "4px 8px" }}>data</th>
                  <th style={{ padding: "4px 8px" }}>método</th>
                  <th style={{ padding: "4px 8px" }}>modelo</th>
                  <th style={{ padding: "4px 8px" }}>preset</th>
                  <th style={{ padding: "4px 8px" }}>hash orig→master</th>
                  <th style={{ padding: "4px 8px" }}>tempo</th>
                  <th style={{ padding: "4px 8px" }}>custo</th>
                  <th style={{ padding: "4px 8px" }}>halo</th>
                  <th style={{ padding: "4px 8px" }}>alpha</th>
                  <th style={{ padding: "4px 8px" }}>status</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r, i) => (
                  <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: "4px 8px", whiteSpace: "nowrap" }}>{r.ts?.slice(0, 16).replace("T", " ")}</td>
                    <td style={{ padding: "4px 8px" }}>{r.metodo}</td>
                    <td style={{ padding: "4px 8px" }}>{r.modelo ? (r.modelo.split("/")[1] ?? r.modelo) : "—"}</td>
                    <td style={{ padding: "4px 8px" }}>{r.preset ?? "—"}</td>
                    <td style={{ padding: "4px 8px", fontFamily: "monospace" }}>{r.hashOriginal}→{r.hashMaster ?? r.hashResultado}</td>
                    <td style={{ padding: "4px 8px" }}>{r.tempoMs}ms</td>
                    <td style={{ padding: "4px 8px" }}>{r.custoReal != null ? `$${r.custoReal.toFixed(3)}` : r.custoEstimado ? `~$${r.custoEstimado.toFixed(2)}` : "0"}</td>
                    <td style={{ padding: "4px 8px" }}>{r.haloPx}px</td>
                    <td style={{ padding: "4px 8px" }}>{r.transparenciaNativa ? "nativa" : "pós-proc."}</td>
                    <td style={{ padding: "4px 8px", color: r.status === "reconstruida_pendente" ? "#c9a0e0" : "#e0a050" }}>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
