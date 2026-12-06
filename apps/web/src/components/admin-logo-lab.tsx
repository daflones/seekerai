"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Download, FlaskConical, Loader2, Play } from "lucide-react";

// Logo Lab — compara o motor determinístico com provedores externos de
// recorte/alpha-matting. Cada provedor só é chamado por clique manual
// (controle de custo). Resultados lado a lado sobre vários fundos com
// zoom de borda e download dos PNGs reais.

type Provider = { id: string; nome: string; custoEst: number; env: string | null; notas: string; configurado: boolean };
type LogoAsset = { id: string; nome: string; url: string; workspace_id: string };
type RunResult = {
  providerId: string; nome: string; tempoMs: number; custoEst: number;
  metodo: string; alphaCoverage?: number; haloPx?: number; confianca?: number;
  warnings: string[]; erro?: string;
  png: string | null; branca: string | null; brancaStatus?: string;
  preta: string | null; pretaStatus?: string;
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

const VARIANTS: { key: "png" | "branca" | "preta"; label: string }[] = [
  { key: "png", label: "Transparente (cores orig.)" },
  { key: "branca", label: "Branca" },
  { key: "preta", label: "Preta" },
];

export function AdminLogoLab() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [logos, setLogos] = useState<LogoAsset[]>([]);
  const [url, setUrl] = useState("");
  const [bg, setBg] = useState("quadriculado");
  const [zoom, setZoom] = useState(100);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    void fetch("/api/admin/logo-lab").then((r) => r.json()).then((j) => {
      setProviders(j.providers ?? []);
      setLogos(j.logos ?? []);
    }).catch(() => setErr("Falha ao carregar laboratório"));
  }, []);

  async function run(p: Provider) {
    if (!url) { setErr("Escolha uma logo ou cole uma URL"); return; }
    setErr(""); setBusy(p.id);
    const j = await fetch("/api/admin/logo-lab", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: p.id === "engine" ? "engine" : "provider", provider: p.id, url }),
    }).then((r) => r.json()).catch(() => ({ error: "falha de rede" }));
    setBusy(null);
    if (j.error) { setErr(`${p.nome}: ${j.error}`); return; }
    setResults((rs) => [...rs.filter((x) => x.providerId !== p.id), {
      providerId: p.id, nome: p.nome, ...j,
    }]);
  }

  const bgCss = BGS.find((b) => b.id === bg)?.css ?? {};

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

      {/* providers */}
      <section className="ai-card" style={{ padding: 16 }}>
        <h3 style={{ margin: "0 0 10px" }}>Métodos</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {providers.map((p) => (
            <div key={p.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 12, minWidth: 220, flex: "1 1 220px" }}>
              <strong>{p.nome}</strong>
              <p className="so-muted" style={{ margin: "6px 0", fontSize: 12 }}>{p.notas}</p>
              <p style={{ margin: "6px 0", fontSize: 12 }}>
                Custo est.: <b>{p.custoEst ? `US$ ${p.custoEst.toFixed(2)}` : "grátis"}</b>
                {p.env && !p.configurado && <> · <AlertTriangle size={11} /> {p.env} ausente</>}
              </p>
              <button type="button" className="button button-primary button-small"
                disabled={!p.configurado || busy !== null} onClick={() => void run(p)}>
                {busy === p.id ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                {busy === p.id ? "Processando…" : p.id === "engine" ? "Rodar (grátis)" : `Testar (~US$ ${p.custoEst.toFixed(2)})`}
              </button>
            </div>
          ))}
        </div>
        {err && <p style={{ color: "#e88", fontSize: 13, marginTop: 10 }}><AlertTriangle size={12} /> {err}</p>}
      </section>

      {/* controles de visualização */}
      {results.length > 0 && (
        <section className="ai-card" style={{ padding: 12, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 13 }}>Fundo:</span>
          {BGS.map((b) => (
            <button key={b.id} type="button" className={`button button-small ${bg === b.id ? "button-primary" : "button-glass"}`}
              onClick={() => setBg(b.id)}>{b.label}</button>
          ))}
          <span style={{ fontSize: 13, marginLeft: 12 }}>Zoom:</span>
          {[100, 200, 400].map((z) => (
            <button key={z} type="button" className={`button button-small ${zoom === z ? "button-primary" : "button-glass"}`}
              onClick={() => setZoom(z)}>{z}%</button>
          ))}
        </section>
      )}

      {/* comparação lado a lado */}
      {results.length > 0 && (
        <section className="ai-card" style={{ padding: 16 }}>
          {/* linha do original */}
          <div style={{ display: "grid", gridTemplateColumns: `180px repeat(${VARIANTS.length}, 1fr)`, gap: 10, marginBottom: 8 }}>
            <div />
            {VARIANTS.map((v) => <strong key={v.key} style={{ fontSize: 12 }}>{v.label}</strong>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `180px repeat(${VARIANTS.length}, 1fr)`, gap: 10, alignItems: "start", marginBottom: 18 }}>
            <strong>Original</strong>
            {VARIANTS.map((v) => (
              <div key={v.key} style={{ ...bgCss, borderRadius: 8, minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", overflow: "auto" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="original" style={{ width: `${zoom}%`, maxWidth: "none", imageRendering: zoom >= 400 ? "pixelated" : "auto" }} />
              </div>
            ))}
          </div>

          {results.map((r) => (
            <div key={r.providerId} style={{ marginBottom: 18 }}>
              <div style={{ display: "grid", gridTemplateColumns: `180px repeat(${VARIANTS.length}, 1fr)`, gap: 10, alignItems: "start" }}>
                <div>
                  <strong>{r.nome}</strong>
                  <div className="so-muted" style={{ fontSize: 12, marginTop: 6 }}>
                    {r.tempoMs}ms · {r.custoEst ? `US$ ${r.custoEst.toFixed(2)}` : "grátis"}
                    {r.metodo && <> · {r.metodo}</>}
                    {typeof r.alphaCoverage === "number" && <> · alpha {(r.alphaCoverage * 100).toFixed(0)}%</>}
                    {typeof r.haloPx === "number" && <> · halo {r.haloPx}px</>}
                    {typeof r.confianca === "number" && <> · qc {r.confianca.toFixed(2)}</>}
                  </div>
                  {r.warnings?.map((w, i) => (
                    <div key={i} style={{ fontSize: 11, color: "#e0a050", marginTop: 4 }}><AlertTriangle size={10} /> {w}</div>
                  ))}
                </div>
                {VARIANTS.map((v) => {
                  const src = r[v.key];
                  const st = v.key === "branca" ? r.brancaStatus : v.key === "preta" ? r.pretaStatus : null;
                  return (
                    <div key={v.key} style={{ position: "relative" }}>
                      <div style={{ ...bgCss, borderRadius: 8, minHeight: 140, display: "flex", alignItems: "center", justifyContent: "center", overflow: "auto" }}>
                        {src
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={src} alt={v.label} style={{ width: `${zoom}%`, maxWidth: "none", imageRendering: zoom >= 400 ? "pixelated" : "auto" }} />
                          : <span className="so-muted" style={{ fontSize: 12 }}>{st === "indisponivel" ? "indisponível" : "—"}</span>}
                      </div>
                      <div style={{ display: "flex", gap: 6, marginTop: 4, alignItems: "center" }}>
                        {src && (
                          <a href={src} download={`logo-${r.providerId}-${v.key}.png`}
                            className="button button-glass button-small" style={{ fontSize: 11 }}>
                            <Download size={11} /> PNG
                          </a>
                        )}
                        {st && st !== "aprovada" && (
                          <span style={{ fontSize: 11, color: st === "revisao" ? "#e0a050" : "#999" }}>
                            {st === "revisao" ? "em revisão" : "indisponível"}
                          </span>
                        )}
                        {st === "aprovada" && <span style={{ fontSize: 11, color: "#6cc070" }}><Check size={10} /> aprovada</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
