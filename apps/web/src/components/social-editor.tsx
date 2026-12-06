"use client";

// Editor visual do Social Studio: painel de camadas (criar, ocultar,
// bloquear, reordenar, remover), canvas com drag/resize + zoom e undo,
// inspector de propriedades em abas e barra "Peça uma edição" (refine
// via IA) com variações geradas. O spec editado volta pro pai (PUT).
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Eye, EyeOff,
  Image as ImageIcon, Loader2, Lock, LockOpen, Redo2, Shapes,
  Sparkles, Trash2, Type, Undo2, Send, ChevronLeft, ChevronRight,
  Layers, ScanSearch, X, RotateCcw,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { ArtLayer, ArtSpec } from "@/lib/social/layers";
import { ART_FONTS } from "@/lib/social/fonts-list";
import { OVERLAY_TYPES, batchTextIds, extractionRoute } from "@/lib/social/editor/routing";
import { SocialSlideDom } from "./social-slide-dom";

type T = Messages["studio"]["social"];

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const SHADOW_PRESET = "0 8 26 #00000066";
let nid = 100;
const newId = () => `u${++nid}`;

type InspTab = "conteudo" | "estilo" | "efeitos" | "avancado" | "copiloto";

// Elemento detectado pelo analyzer — espelha schema.ts sem puxar zod
// pro bundle do cliente.
export interface EditorElement {
  id: string; tipo: string; nome: string; papel: string; descricao: string;
  bbox: { x: number; y: number; w: number; h: number };
  confianca: number;
  editabilidade: "tipado" | "raster" | "fundo";
  acao_sugerida: string;
  grupo?: string;
  texto?: string;
}

// Ação sugerida pelo copiloto — extração de elemento detectado ou
// instrução generativa pré-preenchida. O clique é sempre do usuário.
export type CopilotAct =
  | { kind: "extract"; ids: string[]; label: string }
  | { kind: "gen"; instrucao: string; label: string };

export interface CopilotCtx {
  slideIdx: number;
  selecao?: {
    layerId?: string | null; layerNome?: string | null;
    elementId?: string | null; elementNome?: string | null;
  };
}

interface Props {
  spec: ArtSpec;
  formato: string;
  images?: string[];
  t: T;
  aiBusy?: boolean;
  onRefine?(text: string, modo: "pontual" | "refino"): void;
  refSlot?: ReactNode;
  variations?: { id: string; img: string | null }[];
  onPickVariation?(id: string): void;
  versoes?: { img: string; origem: string }[];
  versaoAtual?: number;
  onRestoreVersao?(idx: number): void;
  onZoomVersao?(img: string): void;
  // Intelligent Layer Engine
  elementos?: EditorElement[];
  elementosBusy?: boolean;
  onIdentificar?(): void;
  selElemento?: string | null;
  onSelectElemento?(id: string | null): void;
  onExtrairElemento?(ids: string[]): void;
  extraindo?: boolean;
  copilotMsgs?: { de: "u" | "a"; txt: string; act?: CopilotAct }[];
  copilotBusy?: boolean;
  onCopilotSend?(msg: string, ctx?: CopilotCtx): void;
  onCopilotAct?(act: CopilotAct): void;
  /** Elemento fotográfico → edição generativa direta (semeia a barra). */
  onSeedRefine?(texto: string): void;
  /** Famílias aprovadas no Brand Kit — destacadas no seletor de fonte
   * e usadas como padrão em textos novos (título/texto). */
  kitFontes?: { titulo?: string; texto?: string } | null;
  onEditarCamada?(layerId: string, instrucao: string): void;
  editandoCamada?: boolean;
  // Copiloto preenche a barra de edição — confirmação de cobrança do
  // usuário acontece no fluxo normal de refine.
  prefillRefine?: string;
  onChange(next: ArtSpec): void;
}

export function SocialEditor({ spec, formato, images = [], t, aiBusy = false, onRefine, refSlot, variations = [], onPickVariation, versoes = [], versaoAtual = -1, onRestoreVersao, onZoomVersao, elementos = [], elementosBusy = false, onIdentificar, selElemento, onSelectElemento, onExtrairElemento, extraindo = false, copilotMsgs = [], copilotBusy = false, onCopilotSend, onCopilotAct, onSeedRefine, kitFontes, onEditarCamada, editandoCamada = false, prefillRefine = "", onChange }: Props) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<InspTab>("conteudo");
  const [zoom, setZoom] = useState(100);
  const [aiText, setAiText] = useState("");
  const [aiMode, setAiMode] = useState<"pontual" | "refino">("pontual");
  const [showEls, setShowEls] = useState(false);
  const [coText, setCoText] = useState("");
  const [leText, setLeText] = useState("");
  const aiRef = useRef<HTMLInputElement>(null);
  const lastSeed = useRef("");
  useEffect(() => {
    if (prefillRefine && prefillRefine !== lastSeed.current) {
      lastSeed.current = prefillRefine;
      setAiText(prefillRefine);
      aiRef.current?.focus();
    }
  }, [prefillRefine]);
  const past = useRef<ArtSpec[]>([]);
  const future = useRef<ArtSpec[]>([]);
  const [, force] = useState(0);

  const slide = spec.slides[Math.min(slideIdx, spec.slides.length - 1)];
  if (!slide) return null;

  // Fontes do Brand Kit casadas com o catálogo (substring normalizada
  // — mesmo critério do mapFontToCatalog do analyzer, sem server-only).
  const normF = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const kitMatch = (nome?: string) => {
    if (!nome) return undefined;
    const alvo = normF(nome);
    return ART_FONTS.find((f) => normF(f) === alvo)
      ?? ART_FONTS.find((f) => normF(f).length >= 4 && (alvo.includes(normF(f)) || normF(f).includes(alvo)));
  };
  const kitFontsMatched = [...new Set(
    [kitFontes?.titulo, kitFontes?.texto].map(kitMatch).filter(Boolean) as string[],
  )];
  const otherFonts = ART_FONTS.filter((f) => !kitFontsMatched.includes(f));

  const emit = (next: ArtSpec) => {
    past.current.push(spec);
    future.current = [];
    onChange(next);
    force((n) => n + 1);
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(spec);
    onChange(prev);
    force((n) => n + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(spec);
    onChange(next);
    force((n) => n + 1);
  };

  const patchSlide = (patch: Partial<typeof slide>) => {
    emit({ ...spec, slides: spec.slides.map((s, i) => (i === slideIdx ? { ...s, ...patch } : s)) });
  };
  const patchLayer = (id: string, patch: Partial<ArtLayer>) => {
    patchSlide({ layers: slide.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  };
  const removeLayer = (id: string) => {
    patchSlide({ layers: slide.layers.filter((l) => l.id !== id) });
    if (sel === id) setSel(null);
  };
  const moveLayer = (id: string, dir: 1 | -1) => {
    const i = slide.layers.findIndex((l) => l.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= slide.layers.length) return;
    const layers = [...slide.layers];
    [layers[i], layers[j]] = [layers[j], layers[i]];
    patchSlide({ layers });
  };
  const addLayer = (type: ArtLayer["type"]) => {
    const base: ArtLayer = type === "text"
      ? { id: newId(), type, role: "body", text: t.newText, x: 10, y: 45, w: 60, size: 32, weight: 600,
          color: spec.palette.fg, font: kitMatch(kitFontes?.texto) ?? kitFontsMatched[0] }
      : type === "shape"
        ? { id: newId(), type, shape: "rect", x: 10, y: 10, w: 25, h: 6, fill: spec.palette.accent, radius: 12 }
        : { id: newId(), type, src: images[0] ?? "", x: 55, y: 10, w: 38, h: 34, radius: 16 };
    if (type === "image" && !base.src) return;
    patchSlide({ layers: [...slide.layers, base] });
    setSel(base.id);
  };
  const patchPalette = (k: keyof ArtSpec["palette"], v: string) =>
    emit({ ...spec, palette: { ...spec.palette, [k]: v } });

  const layer = sel ? slide.layers.find((l) => l.id === sel) ?? null : null;
  const canvasW = Math.round(440 * (zoom / 100));

  const sendAi = (text: string) => {
    const v = text.trim();
    if (!v || aiBusy || !onRefine) return;
    onRefine(v, aiMode);
    setAiText("");
  };

  // Sugestões rápidas só preenchem o campo — nunca disparam chamada
  // paga sozinhas (§12). O usuário confirma no botão/Enter.
  const fillSugg = (text: string) => {
    setAiText(text);
    aiRef.current?.focus();
  };

  const TABS: { id: InspTab; label: string }[] = [
    { id: "conteudo", label: t.tabConteudo },
    { id: "estilo", label: t.tabEstilo },
    { id: "efeitos", label: t.tabEfeitos },
    { id: "avancado", label: t.tabAvancado },
    ...(onCopilotSend ? [{ id: "copiloto" as InspTab, label: t.coTab }] : []),
  ];

  const elSel = selElemento ? elementos.find((e) => e.id === selElemento) ?? null : null;
  // Contexto real de seleção para o copiloto: camada editável ×
  // elemento detectado são coisas diferentes (§30 da spec V1.1).
  const sendCo = (txt: string) => onCopilotSend?.(txt, {
    slideIdx,
    selecao: {
      layerId: sel, layerNome: layer?.name ?? null,
      elementId: elSel?.id ?? null, elementNome: elSel?.nome ?? null,
    },
  });
  const elKind = (e: EditorElement) =>
    e.editabilidade === "tipado" ? t.elKindTipado : e.editabilidade === "raster" ? t.elKindRaster : t.elKindFundo;

  return (
    <div className="so-ed">
      <div className="so-ed-cols">
        {/* ── Camadas ── */}
        <aside className="so-ed-layers">
          <h4>{t.edLayers}
            <span className="so-ed-add">
              <button className="pe-reset" title={t.edTexto} onClick={() => addLayer("text")}><Type size={12} /></button>
              <button className="pe-reset" title={t.shapeLbl} onClick={() => addLayer("shape")}><Shapes size={12} /></button>
              <button className="pe-reset" title={t.imgLbl} disabled={!images.length} onClick={() => addLayer("image")}><ImageIcon size={12} /></button>
            </span>
          </h4>
          <div className="so-ed-layerlist">
            {[...slide.layers].reverse().map((l) => (
              <div key={l.id} className={`so-ed-layer ${sel === l.id ? "on" : ""}`} role="button" tabIndex={0}
                onClick={() => setSel(sel === l.id ? null : l.id)}
                onKeyDown={(e) => e.key === "Enter" && setSel(l.id)}>
                {l.type === "text" ? <Type size={12} /> : l.type === "image" ? <ImageIcon size={12} /> : <Shapes size={12} />}
                <span>{l.name ?? l.role ?? l.type}{l.type === "text" ? ` · ${(l.text ?? "").slice(0, 16)}` : ""}</span>
                <span className="pe-eye" title={t.edAllowAi}
                  onClick={(e) => { e.stopPropagation(); patchLayer(l.id, { aiEdit: !l.aiEdit }); }}>
                  <Sparkles size={11} style={{ opacity: l.aiEdit ? 1 : 0.3 }} />
                </span>
                <span className="pe-eye" onClick={(e) => { e.stopPropagation(); patchLayer(l.id, { hidden: !l.hidden }); }}>
                  {l.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
                </span>
                <span className="pe-eye" onClick={(e) => { e.stopPropagation(); patchLayer(l.id, { locked: !l.locked }); }}>
                  {l.locked ? <Lock size={12} /> : <LockOpen size={12} />}
                </span>
                {!l.locked && (
                  <span className="pe-eye" title={t.delLayer}
                    onClick={(e) => { e.stopPropagation(); removeLayer(l.id); }}>
                    <Trash2 size={12} />
                  </span>
                )}
              </div>
            ))}
          </div>
          <h4 style={{ marginTop: 12 }}>{t.paletteLbl2}</h4>
          {(["bg", "fg", "accent", "muted", "surface"] as const).map((k) => (
            <label key={k} className="pe-color">
              <input type="color" value={(spec.palette[k] ?? "#888888").slice(0, 7)}
                onChange={(e) => patchPalette(k, e.target.value)} />
              <span>{{ bg: t.bgLbl, fg: t.edTexto, accent: t.accentLbl, muted: t.mutedLbl, surface: t.surfaceLbl }[k]}</span>
              <code>{spec.palette[k] ?? "—"}</code>
            </label>
          ))}
          <label className="pe-color">
            <input type="text" value={slide.bg ?? ""} placeholder={t.bgLbl}
              onChange={(e) => patchSlide({ bg: e.target.value || undefined })} />
            <span>{t.bgLbl} (slide)</span>
          </label>
        </aside>

        {/* ── Stage ── */}
        <div className="so-ed-stage">
          <div className="so-ed-toolbar">
            <button className="pe-reset" disabled={!past.current.length} onClick={undo}><Undo2 size={14} /></button>
            <button className="pe-reset" disabled={!future.current.length} onClick={redo}><Redo2 size={14} /></button>
            <select className="so-ed-zoom" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
              {[50, 75, 100, 125, 150].map((z) => <option key={z} value={z}>{z}%</option>)}
            </select>
            <span className="so-ed-flex" />
            {onIdentificar && (
              <button className="st-btn sm" disabled={elementosBusy || aiBusy}
                title={t.elIdentifyHint}
                onClick={() => {
                  if (elementos.length) { setShowEls(!showEls); return; }
                  setShowEls(true); onIdentificar();
                }}>
                {elementosBusy ? <Loader2 size={12} className="spin" /> : <ScanSearch size={12} />} {t.elIdentify}
              </button>
            )}
            {elementos.length > 0 && onExtrairElemento && batchTextIds(elementos).length > 0 && (
              <button className="st-btn st-btn-primary sm" disabled={extraindo || aiBusy}
                title={`${t.elExtractHint} — ${t.elCreditsOne}`}
                onClick={() => { setShowEls(true); onExtrairElemento(batchTextIds(elementos)); }}>
                {extraindo ? <Loader2 size={12} className="spin" /> : <Type size={12} />} {t.elTextLayers} ({batchTextIds(elementos).length})
              </button>
            )}
            {onRefine && (
              <button className="st-btn st-btn-primary sm" disabled={aiBusy}
                onClick={() => aiRef.current?.focus()}>
                {aiBusy ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} {t.edRefine}
              </button>
            )}
            {versaoAtual > 0 && onRestoreVersao && (
              <button className="st-btn sm" disabled={aiBusy}
                title={t.versOriginal}
                onClick={() => onRestoreVersao(0)}>
                <RotateCcw size={12} /> {t.versOriginal}
              </button>
            )}
          </div>
          <div className="pe-canvas-wrap" style={{ width: canvasW }}>
            <div className="pe-elwrap" style={{ position: "relative" }}>
              <SocialSlideDom slide={slide} spec={spec} formato={formato}
                width={canvasW} editing sel={sel} onSelect={setSel}
                onPatchLayer={patchLayer} />
              {showEls && elementos.filter((e) => OVERLAY_TYPES.has(e.tipo)).map((e) => (
                <button key={e.id} type="button"
                  className={`pe-elbox ${selElemento === e.id ? "on" : ""}`}
                  style={{
                    left: `${e.bbox.x}%`, top: `${e.bbox.y}%`,
                    width: `${e.bbox.w}%`, height: `${e.bbox.h}%`,
                  }}
                  title={`${e.nome} · ${elKind(e)}`}
                  onPointerDown={(ev) => { ev.stopPropagation(); onSelectElemento?.(e.id === selElemento ? null : e.id); setSel(null); }}
                >
                  <span>{e.nome}</span>
                </button>
              ))}
            </div>
            {showEls && elementos.length > 0 && (
              <div className="pe-ellist">
                <em>{elementos.length} {t.elFound}</em>
                {elementos.map((e) => (
                  <button key={e.id} type="button"
                    className={`pe-elchip ${selElemento === e.id ? "on" : ""}`}
                    title={`${e.nome} · ${elKind(e)}`}
                    onClick={() => { onSelectElemento?.(e.id === selElemento ? null : e.id); setSel(null); }}>
                    {e.nome}
                  </button>
                ))}
              </div>
            )}
            {showEls && elSel && (
              <div className="pe-elcard">
                <strong>{elSel.nome}</strong>
                <em>{elSel.tipo} · {elKind(elSel)} · {Math.round(elSel.confianca * 100)}%</em>
                <p>{elSel.descricao}</p>
                <div className="pe-elacts">
                  {extractionRoute(elSel).kind === "generative" && onSeedRefine && (
                    <button className="st-btn st-btn-primary sm" disabled={aiBusy}
                      title={t.elGenHint}
                      onClick={() => onSeedRefine(`${t.coEditThis}: ${elSel.descricao || elSel.nome} — `)}>
                      <Sparkles size={11} /> {t.elEditAi}
                    </button>
                  )}
                  {extractionRoute(elSel).kind !== "generative" && onCopilotSend && (
                    <button className="so-chip-btn" disabled={copilotBusy}
                      onClick={() => { setTab("copiloto"); sendCo(`${t.coEditThis}: ${elSel.nome}`); }}>
                      <Sparkles size={11} /> {t.elEditAi}
                    </button>
                  )}
                  <button className="pe-reset" onClick={() => onSelectElemento?.(null)}><X size={11} /></button>
                </div>
              </div>
            )}
          </div>
          {spec.slides.length > 1 && (
            <div className="pe-thumbs">
              {spec.slides.map((s, i) => (
                <button key={i} className={`pe-thumb ${i === slideIdx ? "on" : ""}`}
                  onClick={() => { setSlideIdx(i); setSel(null); }}>
                  <SocialSlideDom slide={s} spec={spec} formato={formato} width={72} />
                  <em>{i + 1}</em>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Propriedades ── */}
        <aside className="so-ed-insp">
          <h4>{t.edProps}{layer ? ` — ${layer.name ?? layer.role ?? layer.type}` : ""}</h4>
          <div className="so-ed-tabs">
            {TABS.map(({ id, label }) => (
              <button key={id} className={`so-ed-tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          {tab === "copiloto" ? (
            <div className="pe-copilot">
              <div className="pe-copilot-msgs">
                {!copilotMsgs.length && <p className="pe-empty-insp">{t.coEmpty}</p>}
                {copilotMsgs.map((m, i) => (
                  <div key={i} className={`pe-comsg ${m.de}`}>
                    <p>{m.txt}</p>
                    {m.act && onCopilotAct && (
                      <button className="st-btn sm" disabled={copilotBusy || extraindo || aiBusy}
                        onClick={() => onCopilotAct(m.act!)}>
                        {m.act.kind === "extract" ? <Layers size={11} /> : <Sparkles size={11} />} {m.act.label}
                      </button>
                    )}
                  </div>
                ))}
                {copilotBusy && <div className="pe-comsg a"><Loader2 size={12} className="spin" /></div>}
              </div>
              {(layer || elSel) && (
                <div className="pe-cosugs">
                  {layer?.type === "text" && [t.coSugTxt1, t.coSugTxt2, t.coSugTxt3].map((sug) => (
                    <button key={sug} className="so-chip-btn" disabled={copilotBusy}
                      onClick={() => sendCo(sug)}>{sug}</button>
                  ))}
                  {layer?.type === "shape" && [t.coSugShp1, t.coSugShp2, t.coSugShp3].map((sug) => (
                    <button key={sug} className="so-chip-btn" disabled={copilotBusy}
                      onClick={() => sendCo(sug)}>{sug}</button>
                  ))}
                  {layer?.type === "image" && (
                    <button className="so-chip-btn" disabled={copilotBusy}
                      onClick={() => sendCo(t.coSugImg1)}>{t.coSugImg1}</button>
                  )}
                  {!layer && elSel && (
                    <button className="so-chip-btn" disabled={copilotBusy}
                      onClick={() => sendCo(`${t.coEditThis}: ${elSel.nome}`)}>
                      {t.elEditAi}: {elSel.nome}
                    </button>
                  )}
                </div>
              )}
              <div className="so-ed-aiin">
                <input value={coText} placeholder={t.coPh} disabled={copilotBusy}
                  onChange={(e) => setCoText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && coText.trim() && onCopilotSend) {
                      sendCo(coText.trim()); setCoText("");
                    }
                  }} />
                <button className="st-btn st-btn-primary sm" disabled={copilotBusy || !coText.trim()}
                  onClick={() => { if (coText.trim() && onCopilotSend) { sendCo(coText.trim()); setCoText(""); } }}>
                  {copilotBusy ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
                </button>
              </div>
            </div>
          ) : !layer ? (
            <div className="pe-empty-insp">
              <p>{t.selLayerHint}</p>
            </div>
          ) : (
            <div className="pe-insp">
              {tab === "conteudo" && (
                <>
                  {layer.type === "text" && (
                    <label className="pe-field"><span>{t.edTexto}</span>
                      <textarea rows={3} value={layer.text ?? ""} onChange={(e) => patchLayer(layer.id, { text: e.target.value })} />
                    </label>
                  )}
                  {layer.type === "image" && (
                    <div className="pe-field"><span>{t.imgLbl}</span>
                      <div className="pe-photos">
                        {images.map((u) => (
                          <button key={u} className={`pe-photo ${layer.src === u ? "on" : ""}`}
                            onClick={() => patchLayer(layer.id, { src: u })}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt="" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {layer.type === "image" && onEditarCamada && (
                    <div className="pe-field"><span>{t.lyAiEdit}</span>
                      <div className="so-ed-aiin">
                        <input value={leText} placeholder={t.lyAiPh} disabled={editandoCamada || aiBusy}
                          onChange={(e) => setLeText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && leText.trim()) {
                              onEditarCamada(layer.id, leText.trim()); setLeText("");
                            }
                          }} />
                        <button className="st-btn sm" disabled={editandoCamada || aiBusy || !leText.trim()}
                          title={t.lyAiCost}
                          onClick={() => { if (leText.trim()) { onEditarCamada(layer.id, leText.trim()); setLeText(""); } }}>
                          {editandoCamada ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                        </button>
                      </div>
                    </div>
                  )}
                  {layer.type === "shape" && (
                    <label className="pe-field"><span>{t.shapeLbl}</span>
                      <select value={layer.shape ?? "rect"} onChange={(e) => patchLayer(layer.id, { shape: e.target.value as ArtLayer["shape"] })}>
                        {["rect", "pill", "circle", "line"].map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="pe-field"><span>{t.roleLbl}</span>
                    <select value={layer.role ?? ""} onChange={(e) => patchLayer(layer.id, { role: (e.target.value || undefined) as ArtLayer["role"] })}>
                      <option value="">—</option>
                      {["brand", "kicker", "title", "subtitle", "body", "badge", "cta", "foot"].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                </>
              )}

              {tab === "estilo" && (
                <>
                  {layer.type === "text" && (
                    <>
                      <div className="pe-row2">
                        <label className="pe-field"><span>{t.edFonte}</span>
                          <select value={layer.font ?? ""} onChange={(e) => patchLayer(layer.id, { font: e.target.value || undefined })}>
                            <option value="">{t.defaultLbl}</option>
                            {kitFontsMatched.length > 0 && (
                              <optgroup label={t.edKitFonts}>
                                {kitFontsMatched.map((f) => <option key={f} value={f}>{f}</option>)}
                              </optgroup>
                            )}
                            <optgroup label={kitFontsMatched.length ? t.edAllFonts : t.edFonte}>
                              {otherFonts.map((f) => <option key={f} value={f}>{f}</option>)}
                            </optgroup>
                          </select>
                        </label>
                        <label className="pe-field"><span>{t.weightLbl}</span>
                          <select value={layer.weight ?? ""} onChange={(e) => patchLayer(layer.id, { weight: e.target.value ? Number(e.target.value) : undefined })}>
                            <option value="">Auto</option>
                            {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="pe-field"><span>{t.edTamanho} <code>{Math.round(layer.size ?? 36)}</code></span>
                        <input type="range" min={10} max={220} value={layer.size ?? 36}
                          onChange={(e) => patchLayer(layer.id, { size: Number(e.target.value) })} />
                      </label>
                      <label className="pe-field"><span>{t.edCor}</span>
                        <span className="pe-color-inline">
                          <input type="color" value={(layer.color ?? "#ffffff").slice(0, 7)}
                            onChange={(e) => patchLayer(layer.id, { color: e.target.value })} />
                          {layer.color && <button className="pe-mini" onClick={() => patchLayer(layer.id, { color: undefined })}>{t.autoLbl}</button>}
                        </span>
                      </label>
                      <div className="pe-field"><span>{t.edAlignLbl}</span>
                        <div className="pe-align">
                          {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
                            <button key={a} className={(layer.align ?? "left") === a ? "on" : ""}
                              onClick={() => patchLayer(layer.id, { align: a === "left" ? undefined : a })}>
                              <Icon size={14} />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="pe-row2">
                        <label className="pe-field"><span>{t.edLetterSp} <code>{Math.round(layer.letterSpacing ?? 0)}</code></span>
                          <input type="range" min={-4} max={30} value={layer.letterSpacing ?? 0}
                            onChange={(e) => patchLayer(layer.id, { letterSpacing: Number(e.target.value) || undefined })} />
                        </label>
                        <label className="pe-field"><span>{t.edLineSp} <code>{(layer.lineHeight ?? 1.1).toFixed(1)}</code></span>
                          <input type="range" min={0.9} max={2.4} step={0.1} value={layer.lineHeight ?? 1.1}
                            onChange={(e) => patchLayer(layer.id, { lineHeight: Number(e.target.value) })} />
                        </label>
                      </div>
                      <label className="so-check">
                        <input type="checkbox" checked={layer.uppercase === true}
                          onChange={(e) => patchLayer(layer.id, { uppercase: e.target.checked || undefined })} />
                        {t.upperLbl}
                      </label>
                    </>
                  )}
                  {layer.type === "shape" && (
                    <label className="pe-field"><span>{t.fillLbl}</span>
                      <span className="pe-color-inline">
                        <input type="color" value={(layer.fill ?? "#888888").slice(0, 7)}
                          onChange={(e) => patchLayer(layer.id, { fill: e.target.value })} />
                        <input type="text" value={layer.fill ?? ""} placeholder="#hex / gradiente"
                          onChange={(e) => patchLayer(layer.id, { fill: e.target.value || undefined })} />
                      </span>
                    </label>
                  )}
                  {(layer.type === "shape" || layer.type === "image") && (
                    <label className="pe-field"><span>{t.radiusLbl} <code>{Math.round(layer.radius ?? 0)}</code></span>
                      <input type="range" min={0} max={200} value={layer.radius ?? 0}
                        onChange={(e) => patchLayer(layer.id, { radius: Number(e.target.value) })} />
                    </label>
                  )}
                  {layer.type === "image" && (
                    <label className="pe-field"><span>{t.imgLbl} fit</span>
                      <select value={layer.fit ?? "cover"} onChange={(e) => patchLayer(layer.id, { fit: e.target.value as ArtLayer["fit"] })}>
                        <option value="cover">cover</option>
                        <option value="contain">contain</option>
                      </select>
                    </label>
                  )}
                </>
              )}

              {tab === "efeitos" && (
                <>
                  <label className="so-check">
                    <input type="checkbox" checked={Boolean(layer.shadow)}
                      onChange={(e) => patchLayer(layer.id, { shadow: e.target.checked ? SHADOW_PRESET : undefined })} />
                    {t.edShadow}
                  </label>
                  {layer.shadow && (
                    <label className="pe-field"><span>{t.edShadow}</span>
                      <input type="text" value={layer.shadow} onChange={(e) => patchLayer(layer.id, { shadow: e.target.value || undefined })} />
                    </label>
                  )}
                  <label className="pe-field"><span>{t.opacityLbl} <code>{Math.round((layer.opacity ?? 1) * 100)}%</code></span>
                    <input type="range" min={5} max={100} value={Math.round((layer.opacity ?? 1) * 100)}
                      onChange={(e) => patchLayer(layer.id, { opacity: Number(e.target.value) / 100 })} />
                  </label>
                  <label className="pe-field"><span>{t.rotationLbl} <code>{Math.round(layer.rotation ?? 0)}°</code></span>
                    <input type="range" min={-30} max={30} value={layer.rotation ?? 0}
                      onChange={(e) => patchLayer(layer.id, { rotation: Number(e.target.value) || undefined })} />
                  </label>
                  <div className="pe-row2">
                    <label className="pe-field"><span>Borda</span>
                      <input type="color" value={(layer.borderColor ?? "#ffffff").slice(0, 7)}
                        onChange={(e) => patchLayer(layer.id, { borderColor: e.target.value })} />
                    </label>
                    <label className="pe-field"><span>px <code>{layer.borderWidth ?? 0}</code></span>
                      <input type="range" min={0} max={40} value={layer.borderWidth ?? 0}
                        onChange={(e) => patchLayer(layer.id, { borderWidth: Number(e.target.value) || undefined })} />
                    </label>
                  </div>
                </>
              )}

              {tab === "avancado" && (
                <>
                  <div className="pe-row3">
                    <label className="pe-field"><span>X %</span>
                      <input type="number" value={Math.round(layer.x * 10) / 10} onChange={(e) => patchLayer(layer.id, { x: Number(e.target.value) })} />
                    </label>
                    <label className="pe-field"><span>Y %</span>
                      <input type="number" value={Math.round(layer.y * 10) / 10} onChange={(e) => patchLayer(layer.id, { y: Number(e.target.value) })} />
                    </label>
                    <label className="pe-field"><span>L %</span>
                      <input type="number" value={layer.w ?? ""} placeholder="auto"
                        onChange={(e) => patchLayer(layer.id, { w: e.target.value ? Number(e.target.value) : undefined })} />
                    </label>
                  </div>
                  <label className="pe-field"><span>{t.edLayers}</span>
                    <input type="text" value={layer.name ?? ""} placeholder={layer.role ?? layer.type}
                      onChange={(e) => patchLayer(layer.id, { name: e.target.value || undefined })} />
                  </label>
                  <label className="so-check">
                    <input type="checkbox" checked={layer.aiEdit === true}
                      onChange={(e) => patchLayer(layer.id, { aiEdit: e.target.checked || undefined })} />
                    {t.edAllowAi}
                  </label>
                  <div className="pe-row3">
                    <button className="pe-mini" onClick={() => moveLayer(layer.id, 1)}><ArrowUp size={11} /> {t.moveUp}</button>
                    <button className="pe-mini" onClick={() => moveLayer(layer.id, -1)}><ArrowDown size={11} /> {t.moveDown}</button>
                    <button className="pe-mini" onClick={() => removeLayer(layer.id)}><Trash2 size={11} /> {t.removeL}</button>
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ── Peça uma edição + variações ── */}
      {onRefine && (
        <div className="so-ed-bottom">
          <div className="so-ed-ai">
            <h4><Sparkles size={13} /> {t.askEdit}</h4>
            <p>{t.askEditSub}</p>
            {/* Modalidades de edição com IA (§3): pontual = só o pedido;
                refino = polimento sem mudar conteúdo. */}
            <div className="so-ed-modes">
              <button type="button" className={`so-chip-btn${aiMode === "pontual" ? " on" : ""}`}
                disabled={aiBusy} title={t.edModePHint}
                onClick={() => setAiMode("pontual")}>{t.edModeP}</button>
              <button type="button" className={`so-chip-btn${aiMode === "refino" ? " on" : ""}`}
                disabled={aiBusy} title={t.edModeRHint}
                onClick={() => setAiMode("refino")}>{t.edModeR}</button>
            </div>
            {refSlot}
            <div className="so-ed-aiin">
              <input ref={aiRef} value={aiText} placeholder={t.askEditPh} disabled={aiBusy}
                onChange={(e) => setAiText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendAi(aiText)} />
              <button className="st-btn st-btn-primary sm" disabled={aiBusy || !aiText.trim()}
                onClick={() => sendAi(aiText)}>
                {aiBusy ? <Loader2 size={13} className="spin" /> : <Send size={13} />}
              </button>
            </div>
            <div className="so-ed-sugg">
              <em>{t.suggLbl}</em>
              {[t.sugg1, t.sugg2, t.sugg3, t.sugg4, t.sugg5, t.sugg6].map((sug) => (
                <button key={sug} className="so-chip-btn" disabled={aiBusy} onClick={() => fillSugg(sug)}>{sug}</button>
              ))}
            </div>
          </div>
          {versoes.length > 1 && (
            <div className="so-ed-vars">
              <h4>{t.versLbl} ({versoes.length})</h4>
              <div className="so-ed-varrow">
                {versoes.map((v, i) => (
                  <div key={`${v.img}-${i}`} className="so-ed-vers">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.img} alt="" loading="lazy" style={{ cursor: "pointer" }}
                      onClick={() => onZoomVersao?.(v.img)} />
                    <span>v{i + 1}{i === versaoAtual ? ` · ${t.versNow}` : ""}</span>
                    {i !== versaoAtual && onRestoreVersao && (
                      <button className="so-chip-btn" disabled={aiBusy}
                        onClick={() => onRestoreVersao(i)}>{t.versRestore}</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {variations.length > 0 && (
            <div className="so-ed-vars">
              <h4>{t.varGen} ({variations.length})
                <button className="pe-reset"><ChevronLeft size={13} /></button>
                <button className="pe-reset"><ChevronRight size={13} /></button>
              </h4>
              <div className="so-ed-varrow">
                {variations.map((v) => v.img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={v.id} src={v.img} alt="" loading="lazy" onClick={() => onPickVariation?.(v.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
