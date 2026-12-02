"use client";

// Typography Studio — avaliação profissional das propostas tipográficas
// do Brand Kit. Renderiza previews com as FONTES REAIS (Google Fonts
// via webfonts.ts — status explícito, sem fallback silencioso) e um
// laboratório interativo (texto, família, peso, tracking, entrelinha,
// itálico, alinhamento, fundo) sem consumir nenhuma API de IA.

import { useEffect, useMemo, useState } from "react";
import { Check, RefreshCw, Sparkles } from "lucide-react";
import { ART_FONTS } from "@/lib/social/fonts-list";
import { fontSpec, type FontSpec } from "@/lib/social/typography-catalog";
import {
  bestAccent, bestInk, contrastRatio, demoTexts, formatSysSpec,
  normalizeKitFonts, parseSysSpec, proposalFamily, type SysSpec,
} from "@/lib/social/typography-kit";
import { ensureWebFont } from "@/lib/social/webfonts";

type T = Record<string, string>;
type Rec = Record<string, unknown>;

interface Props {
  fontes: Rec | null;
  cores: Rec | null;
  marca: string;
  contexto?: string;   // posicionamento/nicho — usado p/ textos demo
  busy: boolean;
  t: T;
  onSave: (fontes: Rec) => void;
  onGenAlts: () => void;
}

type CtaStyle = "pill" | "texto" | "sublinhado" | "oculto";

interface Lab {
  demo: string;
  wTitulo: number;
  wTexto: number;
  size: number;       // escala de demonstração (fator)
  tracking: number;   // em
  leading: number;    // fator
  italic: boolean;
  align: "left" | "center";
  bg: "claro" | "escuro" | "ambos" | "neutro";
  ctaStyle: CtaStyle;
}

const DEFAULT_LAB: Lab = {
  demo: "", wTitulo: 700, wTexto: 400, size: 1, tracking: 0, leading: 1.45,
  italic: false, align: "left", bg: "ambos", ctaStyle: "pill",
};

const css = (v: unknown, fb: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fb);

// Fundos neutros fixos — avaliação tipográfica independente da paleta.
const NEUTRO_CLARO = "#f2f1ec", NEUTRO_ESCURO = "#16161a";

const isDark = (bg: string) => contrastRatio(bg, "#ffffff") >= 4.5;

/** Fundo do preview: usa a paleta quando a leitura é segura; cai para
 * neutro (claro↔escuro equivalente) quando o contraste < 3:1 — o
 * preview nunca avalia tipografia em fundo ilegível. */
function safeBg(bg: string, inks: string[]): { bg: string; neutro: boolean } {
  if (contrastRatio(bg, bestInk(bg, inks)) >= 3) return { bg, neutro: false };
  return { bg: isDark(bg) ? NEUTRO_ESCURO : NEUTRO_CLARO, neutro: true };
}

/** Lab de demonstração POR PROPOSTA — deriva pesos/tracking/entrelinha/
 * itálico/CTA do sistema tipográfico da proposta (não dos controles do
 * laboratório). É o que diferencia as três amostras: cada direção se
 * apresenta como foi desenhada, não no mesmo template. */
function labForProposal(p: Rec, base: Lab): Lab {
  const sys = (p.sistema && typeof p.sistema === "object" ? p.sistema : {}) as Rec;
  const pesos = (p.pesos && typeof p.pesos === "object" ? p.pesos : {}) as Rec;
  const lo = (v: unknown) => parseInt(String(v ?? "").split(/[-–\s]/)[0], 10);
  const wT = lo(pesos.titulo) || base.wTitulo;
  const wX = lo(pesos.texto) || base.wTexto;
  const dest = parseSysSpec(sys.destaque ?? sys.titulo_secundario);
  const txt = parseSysSpec(sys.texto);
  const ctaS = parseSysSpec(sys.cta);
  return {
    ...base,
    wTitulo: dest ? (Number(dest.peso) || wT) : wT,
    wTexto: txt ? (Number(txt.peso) || wX) : wX,
    tracking: dest ? (Number(dest.tracking) || base.tracking) : base.tracking,
    leading: txt ? (Number(txt.entrelinha) || base.leading) : base.leading,
    italic: dest?.estilo === "itálico",
    ctaStyle: sys.cta ? (ctaS?.caixa === "caixa" ? "pill" : "texto") : "oculto",
  };
}

/** Amostra composta — display/título/subtítulo/corpo/micro/CTA na
 *  hierarquia da marca. Tinta e acento escolhidos por contraste WCAG:
 *  prefere a paleta, cai em neutro legível quando ela falha. */
function Specimen(p: {
  bg: string; inks: string[]; accents: string[];
  famT: string; famX: string; lab: Lab;
  display: string; titulo: string; sub: string; corpo: string; micro: string; cta: string;
}) {
  const { bg, inks, accents, famT, famX, lab } = p;
  const fg = bestInk(bg, inks);
  // Acento só se a paleta oferecer leitura mínima — senão usa a tinta.
  const candAccent = bestAccent(bg, accents.length ? accents : [fg]);
  const accent = contrastRatio(bg, candAccent) >= 1.9 ? candAccent : fg;
  const base: React.CSSProperties = {
    background: bg, color: fg, textAlign: lab.align,
    fontFamily: `"${famX}", sans-serif`, borderRadius: 8,
  };
  const ctaStyle: React.CSSProperties =
    lab.ctaStyle === "pill"
      ? { fontFamily: `"${famT}", sans-serif`, fontWeight: lab.wTitulo, borderColor: accent, color: accent, alignSelf: lab.align === "center" ? "center" : "flex-start" }
      : lab.ctaStyle === "sublinhado"
        ? { fontFamily: `"${famT}", sans-serif`, fontWeight: lab.wTitulo, color: accent, border: "none", borderBottom: `2px solid ${accent}`, borderRadius: 0, padding: "0 0 2px", alignSelf: lab.align === "center" ? "center" : "flex-start" }
        : { fontFamily: `"${famT}", sans-serif`, fontWeight: lab.wTitulo, color: accent, border: "none", padding: 0, letterSpacing: "0.02em", textTransform: "none", fontSize: "13px", alignSelf: lab.align === "center" ? "center" : "flex-start" };
  return (
    <div className="so-tspec" style={base}>
      <p className="so-tspec-d" style={{
        fontFamily: `"${famT}", sans-serif`, fontWeight: lab.wTitulo,
        fontStyle: lab.italic ? "italic" : "normal",
        letterSpacing: `${lab.tracking}em`, lineHeight: 1.05, color: accent,
        fontSize: `${30 * lab.size}px`,
      }}>{p.display}</p>
      <p className="so-tspec-t" style={{
        fontFamily: `"${famT}", sans-serif`, fontWeight: lab.wTitulo,
        fontStyle: lab.italic ? "italic" : "normal",
        letterSpacing: `${lab.tracking}em`, lineHeight: 1.15,
        fontSize: `${20 * lab.size}px`,
      }}>{p.titulo}</p>
      <p className="so-tspec-s" style={{ letterSpacing: `${lab.tracking / 2}em` }}>{p.sub}</p>
      <p className="so-tspec-b" style={{ fontWeight: lab.wTexto, lineHeight: lab.leading }}>{p.corpo}</p>
      <p className="so-tspec-m" style={{ letterSpacing: "0.06em" }}>{p.micro}</p>
      {lab.ctaStyle !== "oculto" && <p className="so-tspec-c" style={ctaStyle}>{p.cta}</p>}
    </div>
  );
}

function famStatusChip(name: string, st: Record<string, string>, t: T) {
  if (!name) return null;
  if (st[name] === "loading") return <span className="so-tag">{t.typoFontLoading}</span>;
  if (st[name] === "fail") return <span className="so-tag so-warn">{`${name}: ${t.typoFontFail}`}</span>;
  return null;
}

export function TypoStudio({ fontes, cores, marca, contexto, busy, t, onSave, onGenAlts }: Props) {
  const props = useMemo(() => (
    Array.isArray(fontes?.propostas)
      ? (fontes!.propostas as Rec[]).filter((p) => p && typeof p === "object") : []
  ), [fontes]);
  const sel = Math.min(Math.max(Number(fontes?.selecionada) || 0, 0), Math.max(props.length - 1, 0));
  const rec = Number(fontes?.recomendada) || 0;
  const selP = props[sel] ?? null;

  const famT = selP ? proposalFamily(selP, "titulo") : String(fontes?.titulo ?? "Montserrat");
  const famX = selP ? proposalFamily(selP, "texto") : String(fontes?.texto ?? "Inter");
  const specT = fontSpec(famT), specX = fontSpec(famX);

  const [lab, setLab] = useState<Lab>({ ...DEFAULT_LAB, demo: marca });
  const [status, setStatus] = useState<Record<string, string>>({});
  useEffect(() => setLab((l) => ({ ...l, demo: l.demo || marca })), [marca]);

  // Carrega TODAS as famílias em exibição com os pesos reais do editor.
  useEffect(() => {
    const fams = new Set<string>([famT, famX]);
    for (const p of props) {
      const a = proposalFamily(p, "titulo"), b = proposalFamily(p, "texto");
      if (a) fams.add(a); if (b) fams.add(b);
    }
    for (const nome of fams) {
      if (!nome || status[nome] !== undefined) continue;
      const spec = fontSpec(nome);
      const ws = spec?.pesos_editor.length ? spec.pesos_editor : [400];
      setStatus((s) => ({ ...s, [nome]: "loading" }));
      void ensureWebFont(nome, ws, spec?.italico === true)
        .then((ok) => setStatus((s) => ({ ...s, [nome]: ok ? "ok" : "fail" })));
    }
  }, [famT, famX, props, status]);

  const bgClaro = css(cores?.fundo_claro, "#f5f5f5");
  const bgEscuro = css(cores?.fundo_escuro, "#1c1c1c");
  // Tinta/acento candidatos da paleta — o Specimen escolhe por contraste.
  const inks = [cores?.texto, cores?.fundo_claro, cores?.fundo_escuro, cores?.secundaria]
    .filter((c): c is string => typeof c === "string");
  const accents = [cores?.destaque, cores?.primaria, cores?.secundaria, cores?.texto]
    .filter((c): c is string => typeof c === "string");
  // Textos demonstrativos no ESTILO do nicho (sem ofertas inventadas).
  const demo = demoTexts(`${marca} ${contexto ?? ""}`);
  const sub = demo.sub || (t.typoDemoSub ?? "");
  const corpo = demo.corpo || (t.typoDemoBody ?? "");
  const micro = demo.micro || (t.typoDemoMicro ?? "");
  const display = demo.display || (t.typoDemoDisplay ?? "");
  const cta = demo.cta || (t.typoDemoCta ?? "");
  const title = lab.demo || marca;

  const save = (next: Rec, origem: "selecao" | "edicao-manual") =>
    onSave(normalizeKitFonts(next, origem));

  const selectProposal = (i: number) =>
    fontes && save({ ...fontes, selecionada: i }, "selecao");

  /** Edita a família de um papel na proposta selecionada (ou no topo
   *  quando o kit não tem propostas — kits legados). */
  const editFamily = (papel: "titulo" | "texto", nome: string) => {
    if (!fontes) return;
    if (props.length && selP) {
      const propostas = props.map((p, i) => i === sel ? { ...p, [papel]: nome } : p);
      save({ ...fontes, propostas }, "edicao-manual");
    } else {
      save({ ...fontes, [papel]: nome }, "edicao-manual");
    }
  };

  /** Persiste o peso de um papel na proposta vigente (ou no topo em
   *  kits legados) e reflete no preview. */
  const saveWeight = (papel: "titulo" | "texto", w: number) => {
    setLab((l) => ({ ...l, [papel === "titulo" ? "wTitulo" : "wTexto"]: w }));
    if (!fontes) return;
    if (props.length && selP) {
      const propostas = props.map((p, i) => i === sel
        ? { ...p, pesos: { ...(p.pesos && typeof p.pesos === "object" ? p.pesos as Rec : {}), [papel]: String(w) } }
        : p);
      save({ ...fontes, propostas }, "edicao-manual");
    } else {
      const pesos = fontes.pesos && typeof fontes.pesos === "object" ? fontes.pesos as Rec : {};
      save({ ...fontes, pesos: { ...pesos, [papel]: String(w) } }, "edicao-manual");
    }
  };

  /** Edita um campo identificado do sistema tipográfico por função
   *  (serializa de volta "fam/peso/estilo/entrelinha/tracking/caixa"). */
  const editSys = (func: string, ns: SysSpec) => {
    if (!fontes || !selP) return;
    const propostas = props.map((p, i) => i === sel
      ? { ...p, sistema: { ...((p.sistema && typeof p.sistema === "object" ? p.sistema : {}) as Rec), [func]: formatSysSpec(ns) } }
      : p);
    save({ ...fontes, propostas }, "edicao-manual");
  };

  const weightOpts = (spec: FontSpec | null) =>
    (spec?.pesos_editor.length ? spec.pesos_editor : [400]);

  const hist = Array.isArray(fontes?.historico) ? (fontes!.historico as Rec[]).slice(-4).reverse() : [];

  return (
    <>
      {/* ── Propostas tipográficas (schema v4) ─────────────── */}
      {props.length > 0 && (
        <div className="so-tprops">
          {props.map((p, i) => {
            const pt = proposalFamily(p, "titulo"), px = proposalFamily(p, "texto");
            const unica = !p.texto || String(p.texto) === String(p.titulo);
            // Cada proposta se apresenta com SEU sistema (pesos, tracking,
            // entrelinha, caixa, CTA) — não com o template compartilhado.
            const plab = labForProposal(p, lab);
            const aval = p.avaliacao && typeof p.avaliacao === "object"
              ? p.avaliacao as Rec : null;
            const bgC = safeBg(bgClaro, inks), bgE = safeBg(bgEscuro, inks);
            return (
              <div key={i} className={`so-tprop${i === sel ? " sel" : ""}`}>
                <div className="so-tprop-h">
                  <strong>{String(p.nome ?? `${t.typoProposal ?? "Proposta"} ${i + 1}`)}</strong>
                  {i === rec && <span className="so-tag so-rec">{t.typoRecommended}</span>}
                  {i === sel && <span className="so-tag"><Check size={11} /> {t.typoSelected}</span>}
                  {Number.isFinite(Number(aval?.nota)) && (
                    <span className="so-tag" title={String(aval?.criterio ?? "")}>
                      {Number(aval!.nota)}/10
                    </span>
                  )}
                </div>
                <p className="so-muted">
                  {pt}{unica ? ` (${t.typoSingle})` : ` + ${px}`}
                  {typeof p.personalidade === "string" ? ` · ${p.personalidade}` : ""}
                </p>
                <div className="so-tprop-tiles">
                  <Specimen bg={bgC.bg} inks={inks} accents={accents} famT={pt} famX={px}
                    lab={plab} display={display} titulo={title} sub={sub} corpo={corpo} micro={micro} cta={cta} />
                  <Specimen bg={bgE.bg} inks={inks} accents={accents} famT={pt} famX={px}
                    lab={plab} display={display} titulo={title} sub={sub} corpo={corpo} micro={micro} cta={cta} />
                </div>
                {(bgC.neutro || bgE.neutro) && (
                  <p className="so-muted">{t.typoBgNeutro}</p>
                )}
                {typeof p.justificativa === "string" && <p className="so-muted">{p.justificativa}</p>}
                {Array.isArray(p.contextos) && (
                  <div className="so-chips">
                    {(p.contextos as unknown[]).slice(0, 4).map((c, j) => (
                      <span key={j} className="so-chip">{String(c)}</span>
                    ))}
                  </div>
                )}
                <div className="so-row">
                  {famStatusChip(pt, status, t)}{famStatusChip(px, status, t)}
                  {i !== sel && (
                    <button className="so-mini" disabled={busy} onClick={() => selectProposal(i)}>
                      {t.typoUse}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Laboratório tipográfico ─────────────────────────── */}
      <div className="so-tlab">
        <div className="so-tlab-ctl">
          <label className="so-lab">
            {t.typoDemoText}
            <input className="so-minisel so-wide" value={lab.demo} placeholder={marca}
              onChange={(e) => setLab((l) => ({ ...l, demo: e.target.value.slice(0, 60) }))} />
          </label>
          <label className="so-lab">
            {t.titlesLbl}
            <select className="so-minisel" value={famT} onChange={(e) => editFamily("titulo", e.target.value)}>
              {ART_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="so-lab">
            {t.textsLbl}
            <select className="so-minisel" value={famX} onChange={(e) => editFamily("texto", e.target.value)}>
              {ART_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="so-lab">
            {t.typoWeight}
            <select className="so-minisel" value={lab.wTitulo}
              onChange={(e) => saveWeight("titulo", Number(e.target.value))}>
              {weightOpts(specT).map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
          <label className="so-lab">
            {t.typoWeightText}
            <select className="so-minisel" value={lab.wTexto}
              onChange={(e) => saveWeight("texto", Number(e.target.value))}>
              {weightOpts(specX).map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
          <label className="so-lab">
            {t.typoSize}
            <input type="range" min={0.75} max={1.5} step={0.05} value={lab.size}
              onChange={(e) => setLab((l) => ({ ...l, size: Number(e.target.value) }))} />
          </label>
          <label className="so-lab">
            {t.typoTracking}
            <input type="range" min={-0.05} max={0.15} step={0.005} value={lab.tracking}
              onChange={(e) => setLab((l) => ({ ...l, tracking: Number(e.target.value) }))} />
          </label>
          <label className="so-lab">
            {t.typoLeading}
            <input type="range" min={1.05} max={1.9} step={0.05} value={lab.leading}
              onChange={(e) => setLab((l) => ({ ...l, leading: Number(e.target.value) }))} />
          </label>
          <label className="so-lab so-check">
            <input type="checkbox" checked={lab.italic}
              disabled={!specT?.italico}
              onChange={(e) => setLab((l) => ({ ...l, italic: e.target.checked }))} />
            {t.typoItalic}{!specT?.italico && ` (${t.typoNoItalic})`}
          </label>
          <label className="so-lab">
            {t.typoAlign}
            <select className="so-minisel" value={lab.align}
              onChange={(e) => setLab((l) => ({ ...l, align: e.target.value as Lab["align"] }))}>
              <option value="left">←</option><option value="center">↔</option>
            </select>
          </label>
          <label className="so-lab">
            {t.typoBg}
            <select className="so-minisel" value={lab.bg}
              onChange={(e) => setLab((l) => ({ ...l, bg: e.target.value as Lab["bg"] }))}>
              <option value="ambos">{t.typoBgBoth}</option>
              <option value="claro">{t.fundoClaro}</option>
              <option value="escuro">{t.fundoEscuro}</option>
              <option value="neutro">{t.typoBgNeutro}</option>
            </select>
          </label>
          <label className="so-lab">
            {t.typoCtaStyle}
            <select className="so-minisel" value={lab.ctaStyle}
              onChange={(e) => setLab((l) => ({ ...l, ctaStyle: e.target.value as CtaStyle }))}>
              <option value="pill">{t.typoCtaPill}</option>
              <option value="texto">{t.typoCtaTexto}</option>
              <option value="sublinhado">{t.typoCtaUnder}</option>
              <option value="oculto">{t.typoCtaNone}</option>
            </select>
          </label>
          <button className="so-mini" onClick={() => setLab((l) => ({ ...DEFAULT_LAB, demo: l.demo }))}>
            <RefreshCw size={11} /> {t.typoRestore}
          </button>
        </div>
        <div className="so-tlab-stage">
          {(lab.bg === "ambos" ? [bgClaro, bgEscuro]
            : lab.bg === "neutro" ? [NEUTRO_CLARO, NEUTRO_ESCURO]
            : lab.bg === "claro" ? [bgClaro] : [bgEscuro]
          ).map((bg) => (
            <Specimen key={bg} bg={bg} inks={inks} accents={accents} famT={famT} famX={famX}
              lab={lab} display={display} titulo={title} sub={sub} corpo={corpo} micro={micro} cta={cta} />
          ))}
        </div>
        <div className="so-row">
          {famStatusChip(famT, status, t)}{famStatusChip(famX, status, t)}
          <em className="so-muted">
            {specT ? `${famT} · ${specT.classe} · ${t.typoWeights}: ${specT.pesos_editor.join("/")}${specT.italico ? " + itálico" : ""}` : ""}
            {specX && famX !== famT ? `  |  ${famX} · ${specX.classe}` : ""}
          </em>
        </div>
      </div>

      {/* Sistema da proposta vigente — funções com propriedades
          identificadas e EDITÁVEIS (persiste sem regerar o kit). */}
      {selP?.sistema && typeof selP.sistema === "object" && (
        <div className="so-tsys">
          <em className="so-muted">{t.typoSystem}</em>
          <div className="so-tsys-head">
            <em>{t.typoSysFam}</em><em>{t.typoSysPeso}</em><em>{t.typoSysEstilo}</em>
            <em>{t.typoSysLeading}</em><em>{t.typoSysTracking}</em><em>{t.typoSysCaixa}</em>
          </div>
          {Object.entries(selP.sistema as Rec).slice(0, 9).map(([k, v]) => {
            const spec = parseSysSpec(v);
            if (!spec) return (
              <div key={k} className="so-frow"><em>{k}</em><p>{String(v)}</p></div>
            );
            const fs = fontSpec(spec.familia);
            return (
              <div key={k} className="so-tsys-row">
                <em>{k}</em>
                <select className="so-minisel" value={spec.familia}
                  onChange={(e) => editSys(k, { ...spec, familia: e.target.value })}>
                  {[...new Set([spec.familia, ...ART_FONTS])].map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <select className="so-minisel" value={spec.peso}
                  onChange={(e) => editSys(k, { ...spec, peso: e.target.value })}>
                  {(fs?.pesos_editor.length ? fs.pesos_editor : [400, 700]).map((w) => <option key={w} value={String(w)}>{w}</option>)}
                </select>
                <select className="so-minisel" value={spec.estilo}
                  onChange={(e) => editSys(k, { ...spec, estilo: e.target.value })}>
                  <option value="normal">{t.typoStyleNormal}</option>
                  <option value="itálico" disabled={!fs?.italico}>{t.typoStyleItalic}{!fs?.italico ? ` (${t.typoNoItalic})` : ""}</option>
                </select>
                <input className="so-minisel so-num" type="number" step="0.05" min="0.8" max="2.4"
                  defaultValue={spec.entrelinha}
                  onBlur={(e) => { const v = e.target.value; if (v !== spec.entrelinha) editSys(k, { ...spec, entrelinha: v }); }} />
                <input className="so-minisel so-num" type="number" step="0.005" min="-0.1" max="0.3"
                  defaultValue={spec.tracking}
                  onBlur={(e) => { const v = e.target.value; if (v !== spec.tracking) editSys(k, { ...spec, tracking: v }); }} />
                <select className="so-minisel" value={spec.caixa}
                  onChange={(e) => editSys(k, { ...spec, caixa: e.target.value })}>
                  <option value="normal">{t.typoCaseNormal}</option>
                  <option value="caixa">{t.typoCaseUpper}</option>
                </select>
              </div>
            );
          })}
        </div>
      )}
      {typeof selP?.aparencia_imagem === "string" && (
        <p className="so-muted"><em>{t.typoAppearance}: </em>{selP.aparencia_imagem}</p>
      )}

      {/* Ações + histórico */}
      <div className="so-row">
        <button className="so-mini" disabled={busy} onClick={onGenAlts}>
          <Sparkles size={12} /> {t.typoGenAlts}
        </button>
        <em className="so-muted">{t.typoGenAltsCost}</em>
      </div>
      {hist.length > 0 && (
        <div className="so-chips">
          {hist.map((h, i) => (
            <span key={i} className="so-chip">
              {String(h.origem ?? "")} · {String(h.quando ?? "").slice(0, 16).replace("T", " ")}
            </span>
          ))}
        </div>
      )}
      {typeof fontes?.justificativa === "string" && props.length === 0 && (
        <p className="so-muted">{fontes.justificativa}</p>
      )}
      {typeof fontes?.hierarquia === "string" && props.length === 0 && (
        <p className="so-muted">{fontes.hierarquia}</p>
      )}
    </>
  );
}
