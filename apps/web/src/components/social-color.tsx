"use client";

// Color Intelligence Studio — avaliação das propostas cromáticas do
// Brand Kit. Previews de COMPOSIÇÃO com as fontes reais aprovadas
// (Google Fonts, mesma ensureWebFont do TypoStudio) — não só swatches.
// Zero API de IA: seleção, edição de HEX e laboratório são locais.

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, RefreshCw, Sparkles } from "lucide-react";
import {
  colorDistance, normHex, normalizeKitCores, proposalPalette,
} from "@/lib/social/color-kit";
import { bestInk, contrastRatio } from "@/lib/social/typography-kit";
import { ensureWebFont } from "@/lib/social/webfonts";
import { fontSpec } from "@/lib/social/typography-catalog";

type T = Record<string, string>;
type Rec = Record<string, unknown>;

interface Props {
  cores: Rec | null;
  coresIdentificadas?: unknown[];
  famT: string;            // família de títulos aprovada (tipografia vigente)
  famX: string;            // família de textos aprovada
  wTitulo?: number; wTexto?: number;
  marca: string;
  busy: boolean;
  t: T;
  onSave: (cores: Rec) => void;
  onGenAlts: () => void;
}

const PAPEIS: { k: string; lbl: string }[] = [
  { k: "primaria", lbl: "Primária" }, { k: "secundaria", lbl: "Secundária" },
  { k: "destaque", lbl: "Destaque" }, { k: "fundo_claro", lbl: "Fundo claro" },
  { k: "fundo_escuro", lbl: "Fundo escuro" }, { k: "texto", lbl: "Texto" },
];

const comboBg = (c: Rec) => normHex(c.fundo) || "#1c1c1c";

/** Reescreve um papel na proposta preservando o formato de `cores`
 *  (array [{cor,papel,funcao}] ou mapa papel→HEX). */
function setPapel(p: Rec, papel: string, hex: string): Rec {
  if (Array.isArray(p.cores)) {
    return {
      ...p,
      cores: (p.cores as Rec[]).map((c) =>
        String(c.papel ?? "").toLowerCase().replace(/\s+/g, "_") === papel
          ? { ...c, cor: hex } : c),
    };
  }
  return { ...p, cores: { ...proposalPalette(p as never), [papel]: hex } };
}

/** Mini composição editorial por combinação — fundo/título/texto/acento
 *  reais da combo nas FONTES aprovadas da marca. */
function ComboTile(p: {
  combo: Rec; famT: string; famX: string; wT: number; wX: number;
  display: string; apoio: string;
}) {
  const { combo, famT, famX, wT, wX } = p;
  const bg = comboBg(combo);
  const tit = normHex(combo.titulos) || bestInk(bg, ["#f5f5f5", "#1c1c1c"]);
  const txt = normHex(combo.textos) || tit;
  const ac = normHex(combo.destaque) || tit;
  const rT = contrastRatio(tit, bg), rX = contrastRatio(txt, bg);
  return (
    <div className="so-combo" style={{ background: bg }}>
      <p className="so-combo-t" style={{ color: tit, fontFamily: `"${famT}", serif`, fontWeight: wT }}>
        {p.display}
      </p>
      <p className="so-combo-x" style={{ color: txt, fontFamily: `"${famX}", sans-serif`, fontWeight: wX }}>
        {p.apoio}
      </p>
      {normHex(combo.destaque) && <span className="so-combo-a" style={{ background: ac }} />}
      <em className="so-combo-cr">
        {String(combo.contexto ?? "")} · {rT.toFixed(1)}:1 / {rX.toFixed(1)}:1
        {rX < 3 && " ⚠"}
      </em>
    </div>
  );
}

/** Amostra criativa por direção — a diagramação varia com a harmonia
 *  (monocromática → plano único; complementar → split; análoga → bandas;
 *  demais → editorial assimétrico). Não é template de arte. */
function CreativeSample(p: {
  pal: Record<string, string>; harmonia: string;
  famT: string; famX: string; wT: number; wX: number;
  display: string; apoio: string; micro: string;
}) {
  const { pal, famT, famX, wT, wX } = p;
  const bg = pal.fundo_escuro || "#1c1c1c";
  const claro = pal.fundo_claro || "#f5f0e7";
  const ac = pal.destaque || pal.primaria || "#ffc36b";
  const fg = bestInk(bg, [pal.texto, claro, "#f5f5f5", "#1c1c1c"].filter(Boolean) as string[]);
  const h = (p.harmonia || "").toLowerCase();
  const t = { fontFamily: `"${famT}", serif`, fontWeight: wT } as const;
  const x = { fontFamily: `"${famX}", sans-serif`, fontWeight: wX } as const;
  const inner = (
    <>
      <p className="so-cprev-t" style={{ ...t, color: fg }}>{p.display}</p>
      <p className="so-cprev-x" style={{ ...x, color: bestInk(bg, [fg]) }}>{p.apoio}</p>
      <p className="so-cprev-m" style={{ ...x, color: ac }}>{p.micro}</p>
    </>
  );
  if (h.includes("mono")) {
    return <div className="so-cprev" style={{ background: bg, borderTop: `4px solid ${ac}` }}>{inner}</div>;
  }
  if (h.includes("complementar") || h.includes("triad")) {
    return (
      <div className="so-cprev so-cprev-split" style={{ background: bg }}>
        <span className="so-cprev-block" style={{ background: ac }} />
        <div className="so-cprev-body">{inner}</div>
      </div>
    );
  }
  if (h.includes("analoga") || h.includes("analog")) {
    return (
      <div className="so-cprev" style={{ background: bg }}>
        <span className="so-cprev-band" style={{ background: pal.primaria || ac }} />
        <span className="so-cprev-band b2" style={{ background: ac }} />
        {inner}
      </div>
    );
  }
  return (
    <div className="so-cprev so-cprev-ed" style={{ background: bg }}>
      {inner}
      <span className="so-cprev-rule" style={{ background: ac }} />
    </div>
  );
}

export function ColorStudio({ cores, coresIdentificadas, famT, famX, wTitulo = 600, wTexto = 400, marca, busy, t, onSave, onGenAlts }: Props) {
  const props = useMemo(() => (
    Array.isArray(cores?.propostas)
      ? (cores!.propostas as Rec[]).filter((p) => p && typeof p === "object") : []
  ), [cores]);
  const sel = Math.min(Math.max(Number(cores?.selecionada) || 0, 0), Math.max(props.length - 1, 0));
  const rec = Number(cores?.recomendada) || 0;
  const selP = props[sel] ?? null;
  const [hexEdit, setHexEdit] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, string>>({});

  // Fontes reais aprovadas — carregadas uma vez, como no TypoStudio.
  useEffect(() => {
    for (const nome of [famT, famX]) {
      if (!nome || status[nome] !== undefined) continue;
      const spec = fontSpec(nome);
      setStatus((s) => ({ ...s, [nome]: "loading" }));
      void ensureWebFont(nome, spec?.pesos_editor.length ? spec.pesos_editor : [400, 700], spec?.italico === true)
        .then((ok) => setStatus((s) => ({ ...s, [nome]: ok ? "ok" : "fail" })));
    }
  }, [famT, famX, status]);

  const save = (next: Rec) => onSave(normalizeKitCores(next));
  const selectProposal = (i: number) => cores && save({ ...cores, selecionada: i });

  /** Edita um papel da proposta selecionada (HEX validado) ou o campo
   *  top-level em kits legados sem propostas. */
  const editPapel = (papel: string, hex: string) => {
    const h = normHex(hex);
    setHexEdit((e) => ({ ...e, [papel]: hex }));
    if (!cores || !h) return;
    if (props.length && selP) {
      const propostas = props.map((p, i) => i === sel ? setPapel(p, papel, h) : p);
      save({ ...cores, propostas });
    } else {
      save({ ...cores, [papel]: h });
    }
  };

  const addAux = () => {
    if (!cores) return;
    const aux = Array.isArray(cores.auxiliares) ? [...cores.auxiliares as unknown[]] : [];
    aux.push("#888888");
    save({ ...cores, auxiliares: aux });
  };
  const editAux = (i: number, hex: string) => {
    const h = normHex(hex);
    if (!cores) return;
    const aux = [...(Array.isArray(cores.auxiliares) ? cores.auxiliares as unknown[] : [])];
    if (h) aux[i] = h;
    save({ ...cores, auxiliares: aux });
  };
  const delAux = (i: number) => {
    if (!cores) return;
    const aux = [...(Array.isArray(cores.auxiliares) ? cores.auxiliares as unknown[] : [])];
    aux.splice(i, 1);
    save({ ...cores, auxiliares: aux });
  };

  const restore = () => {
    if (!cores || !selP) return;
    save({ ...cores }); // re-deriva da proposta vigente (limpa edições manuais de papel)
    setHexEdit({});
  };

  // Paleta vigente para preview/lab: proposta selecionada ou legados.
  const vig = selP ? proposalPalette(selP as never) : Object.fromEntries(
    PAPEIS.map(({ k }) => [k, normHex(cores?.[k])]).filter(([, v]) => v)) as Record<string, string>;
  const funcoes = selP && selP.funcoes && typeof selP.funcoes === "object" ? selP.funcoes as Rec : {};
  const combosVig = selP && Array.isArray(selP.combinacoes) ? selP.combinacoes as Rec[]
    : Array.isArray(cores?.combinacoes) ? cores!.combinacoes as Rec[] : [];
  const demo = {
    display: marca || "Identidade",
    apoio: t.colorDemoApoio ?? "Uma presença que se reconhece de longe.",
    micro: t.colorDemoMicro ?? "texto de apoio · exemplo",
  };
  // Redundância perceptual na paleta vigente (aviso visual, não bloqueio).
  const redundant = useMemo(() => {
    const hs = Object.values(vig).filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const d = colorDistance(hs[i], hs[j]);
      if (d > 0 && d < 0.05) out.push(`${hs[i]}≈${hs[j]}`);
    }
    return out;
  }, [vig]);

  if (!cores) return null;

  return (
    <div className="so-cstudio">
      {/* Identificadas × proposta — separação explícita (§5) */}
      {Array.isArray(coresIdentificadas) && coresIdentificadas.length > 0 && (
        <div className="so-row">
          <em className="so-tag">{t.colorIdentified ?? "Identificadas na marca"}</em>
          {coresIdentificadas.slice(0, 6).map((c, i) => {
            const o = (c && typeof c === "object" ? c : { cor: c }) as Rec;
            const h = normHex(o.cor ?? o.hex);
            if (!h) return null;
            return (
              <span key={i} className="so-chip so-chip-hex" title={String(o.origem ?? "")}>
                <i className="so-pal-swatch" style={{ background: h }} />{h.toUpperCase()}
              </span>
            );
          })}
        </div>
      )}

      {/* ── Propostas cromáticas ── */}
      {props.length > 0 && (
        <div className="so-tprops">
          {props.map((p, i) => {
            const pal = proposalPalette(p as never);
            const aval = p.avaliacao && typeof p.avaliacao === "object" ? p.avaliacao as Rec : null;
            const inv = typeof p.invalida === "string" && p.invalida ? String(p.invalida) : "";
            const desa = typeof p.desalinhada === "string" && p.desalinhada ? String(p.desalinhada) : "";
            return (
              <div key={i} className={`so-tprop${i === sel ? " sel" : ""}${inv ? " so-invalid" : ""}`}>
                <div className="so-tprop-h">
                  <strong>{String(p.nome ?? `${t.typoProposal ?? "Proposta"} ${i + 1}`)}</strong>
                  {inv && <span className="so-tag so-warn"><AlertTriangle size={11} /> {inv}</span>}
                  {desa && !inv && <span className="so-tag so-warn"><AlertTriangle size={11} /> {desa}</span>}
                  {i === rec && !inv && <span className="so-tag so-rec">{t.typoRecommended}</span>}
                  {i === sel && <span className="so-tag"><Check size={11} /> {t.typoSelected}</span>}
                  {Number.isFinite(Number(aval?.nota)) && (
                    <span className="so-tag" title={`${t.colorNotaEst ?? "autoavaliação do modelo"} — ${[
                      "adequacao", "hierarquia", "harmonia", "personalidade",
                      "versatilidade", "originalidade", "legibilidade",
                    ].filter((k) => Number.isFinite(Number(aval?.[k])))
                      .map((k) => `${k} ${Number(aval?.[k])}`).join(" · ")
                      || String(aval?.criterio ?? "")}`}>{Number(aval!.nota)}/10 · {t.colorNotaEst ?? "estimativa"}</span>
                  )}
                </div>
                <p className="so-muted">
                  {typeof p.harmonia === "string" ? p.harmonia : ""}
                  {typeof p.personalidade === "string" ? ` · ${p.personalidade}` : ""}
                </p>
                {/* Paleta + funções */}
                <div className="so-cpals">
                  {PAPEIS.map(({ k, lbl }) => pal[k] ? (
                    <span key={k} className="so-chip so-chip-hex" title={`${lbl}${funcoes[pal[k]] ? ` · ${funcoes[pal[k]]}` : ""}`}>
                      <i className="so-pal-swatch" style={{ background: pal[k] }} />{pal[k]}
                      <em className="so-muted"> {lbl}</em>
                    </span>
                  ) : null)}
                  {(Array.isArray(p.auxiliares) ? p.auxiliares : []).map((a, j) => {
                    const h = normHex(a);
                    return h ? (
                      <span key={j} className="so-chip so-chip-hex" title="auxiliar">
                        <i className="so-pal-swatch" style={{ background: h }} />{h}
                      </span>
                    ) : null;
                  })}
                </div>
                {/* Amostra criativa da direção + combos autorizadas */}
                <CreativeSample pal={pal} harmonia={String(p.harmonia ?? "")}
                  famT={famT} famX={famX} wT={wTitulo} wX={wTexto}
                  display={demo.display} apoio={demo.apoio} micro={demo.micro} />
                {typeof p.justificativa === "string" && <p className="so-muted">{p.justificativa}</p>}
                {typeof p.restricoes === "string" && <p className="so-muted">{t.colorRestrict ?? "Restrições"}: {p.restricoes}</p>}
                <div className="so-row">
                  {i !== sel && (
                    <button className="so-mini" disabled={busy || !!inv} onClick={() => selectProposal(i)}>
                      {t.typoUse}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Combinações autorizadas da paleta vigente ── */}
      {combosVig.length > 0 && (
        <div className="so-tlab">
          <em className="so-muted">{t.colorCombos ?? "Combinações autorizadas"}</em>
          <div className="so-combos">
            {combosVig.slice(0, 6).map((c, i) => (
              <ComboTile key={i} combo={c} famT={famT} famX={famX} wT={wTitulo} wX={wTexto}
                display={demo.display} apoio={demo.apoio} />
            ))}
          </div>
        </div>
      )}

      {/* ── Laboratório cromático (local, opcional) ── */}
      <div className="so-tlab">
        <div className="so-tlab-ctl">
          {PAPEIS.map(({ k, lbl }) => vig[k] || hexEdit[k] !== undefined ? (
            <label key={k} className="so-lab">
              {lbl}
              <span className="so-hexedit">
                <i className="so-pal-swatch" style={{ background: normHex(hexEdit[k] ?? "") || vig[k] || "#000" }} />
                <input className="so-minisel" defaultValue={hexEdit[k] ?? vig[k] ?? ""}
                  placeholder="#rrggbb" onBlur={(e) => editPapel(k, e.target.value)} />
              </span>
            </label>
          ) : null)}
          <button className="so-mini" onClick={addAux}>+ {t.colorAddAux ?? "auxiliar"}</button>
          <button className="so-mini" onClick={restore}><RefreshCw size={11} /> {t.typoRestore}</button>
          <button className="so-mini" disabled={busy} onClick={onGenAlts}>
            <Sparkles size={11} /> {t.colorGenAlts ?? "Gerar alternativas de paleta"}
          </button>
        </div>
        {(Array.isArray(cores.auxiliares) ? cores.auxiliares : []).length > 0 && (
          <div className="so-cpals">
            {(cores.auxiliares as unknown[]).map((a, i) => (
              <span key={i} className="so-chip so-chip-hex">
                <i className="so-pal-swatch" style={{ background: normHex(a) || "#000" }} />
                <input className="so-hexin" defaultValue={String(a)} onBlur={(e) => editAux(i, e.target.value)} />
                <button className="so-mini" onClick={() => delAux(i)}>×</button>
              </span>
            ))}
          </div>
        )}
        {redundant.length > 0 && (
          <p className="so-muted so-warn">
            {t.colorRedundant ?? "Cores quase idênticas na paleta vigente"}: {redundant.join(", ")}
          </p>
        )}
        {status[famT] === "fail" || status[famX] === "fail" ? (
          <p className="so-muted so-warn">{t.typoFontFail}</p>
        ) : null}
      </div>
    </div>
  );
}
