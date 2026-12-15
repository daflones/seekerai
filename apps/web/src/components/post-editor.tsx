"use client";

// Editor visual de posts ("mini-Photoshop"): camadas à esquerda, canvas
// central com drag livre e redimensionamento, inspector de tipografia/cor
// à direita, paleta e troca de foto por slide.
import { useState } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, Eye, EyeOff, Image as ImageIcon,
  RotateCcw, Type,
} from "lucide-react";
import type { ElId, ElSpec, PostSpec, SlideSpec } from "@/lib/posts/layout";
import { elRect } from "@/lib/posts/layout";
import { PostSlideDom, EL_LABEL, canvasH, CANVAS_W } from "./post-slide-dom";

const ELS: ElId[] = ["photo", "brand", "kicker", "title", "text", "badge", "foot"];
const TEXTABLE: ElId[] = ["kicker", "title", "text", "badge"];
const WEIGHTS = [400, 500, 600, 700, 800, 900];

interface Props {
  spec: PostSpec;
  formato: string;
  biz: string;
  photos: string[];
  onChange(next: PostSpec): void;
}

export function PostEditor({ spec, formato, biz, photos, onChange }: Props) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [sel, setSel] = useState<ElId | null>(null);
  const slide = spec.slides[Math.min(slideIdx, spec.slides.length - 1)];
  if (!slide) return null;

  const patchSlide = (patch: Partial<SlideSpec>) => {
    const slides = spec.slides.map((s, i) => (i === slideIdx ? { ...s, ...patch } : s));
    onChange({ ...spec, slides });
  };
  const patchEl = (id: ElId, patch: ElSpec) => {
    const els = { ...(slide.els ?? {}), [id]: { ...(slide.els?.[id] ?? {}), ...patch } };
    patchSlide({ els });
  };
  const resetEl = (id: ElId) => {
    const els = { ...(slide.els ?? {}) };
    delete els[id];
    patchSlide({ els: Object.keys(els).length ? els : undefined });
  };
  const patchPalette = (k: keyof PostSpec["palette"], v: string) =>
    onChange({ ...spec, palette: { ...spec.palette, [k]: v } });

  const selRect = sel ? elRect(slide.layout, sel, slide.els) : null;
  const selOv = sel ? slide.els?.[sel] : undefined;
  const selText = sel && TEXTABLE.includes(sel) ? (slide[sel as "kicker" | "title" | "text" | "badge"] ?? "") : null;

  return (
    <div className="pe-root">
      {/* Camadas */}
      <aside className="pe-layers">
        <h4>Camadas</h4>
        {ELS.map((id) => {
          const r = elRect(slide.layout, id, slide.els);
          const hidden = !r || slide.els?.[id]?.hide;
          const missing = id === "photo" ? !slide.photo : !layerText(slide, id, biz);
          return (
            <button
              key={id}
              className={`pe-layer ${sel === id ? "on" : ""} ${missing ? "pe-layer-empty" : ""}`}
              onClick={() => setSel(sel === id ? null : id)}
              title={missing ? "Sem conteúdo neste slide" : undefined}
            >
              {id === "photo" ? <ImageIcon size={13} /> : <Type size={13} />}
              <span>{EL_LABEL[id]}</span>
              <span
                className="pe-eye"
                onClick={(e) => { e.stopPropagation(); if (id !== "photo" || slide.photo) patchEl(id, { hide: !hidden }); }}
              >
                {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </span>
            </button>
          );
        })}
        <h4 style={{ marginTop: 14 }}>Paleta</h4>
        {(["bg", "fg", "accent"] as const).map((k) => (
          <label key={k} className="pe-color">
            <input type="color" value={spec.palette[k]} onChange={(e) => patchPalette(k, e.target.value)} />
            <span>{{ bg: "Fundo", fg: "Texto", accent: "Destaque" }[k]}</span>
            <code>{spec.palette[k]}</code>
          </label>
        ))}
      </aside>

      {/* Canvas + thumbs */}
      <div className="pe-stage">
        <div className="pe-canvas-wrap">
          <PostSlideDom
            spec={slide} palette={spec.palette} biz={biz}
            index={slideIdx} total={spec.slides.length} formato={formato}
            width={Math.min(460, CANVAS_W)} editing
            sel={sel} onSelect={setSel}
            onPatchEl={(id, patch) => patchEl(id, patch)}
          />
        </div>
        {spec.slides.length > 1 && (
          <div className="pe-thumbs">
            {spec.slides.map((s, i) => (
              <button key={i} className={`pe-thumb ${i === slideIdx ? "on" : ""}`} onClick={() => { setSlideIdx(i); setSel(null); }}>
                <PostSlideDom spec={s} palette={spec.palette} biz={biz} index={i} total={spec.slides.length} formato={formato} width={72} />
                <em>{i + 1}</em>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inspector */}
      <aside className="pe-inspector">
        {!sel || !selRect ? (
          <div className="pe-empty-insp">
            <h4>Slide {slideIdx + 1}</h4>
            <p>Clique num elemento do post pra editar texto, fonte, cor e posição — ou arraste direto no canvas.</p>
            {photos.length > 1 && (
              <>
                <h4 style={{ marginTop: 12 }}>Foto do slide</h4>
                <div className="pe-photos">
                  <button className={`pe-photo ${!slide.photo ? "on" : ""}`} onClick={() => patchSlide({ photo: null })}>∅</button>
                  {photos.map((u) => (
                     
                    <button key={u} className={`pe-photo ${slide.photo === u ? "on" : ""}`} onClick={() => patchSlide({ photo: u })}>
                      <img loading="lazy" decoding="async" src={u} alt="" />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="pe-insp">
            <h4>{EL_LABEL[sel]} <button className="pe-reset" onClick={() => resetEl(sel)} title="Voltar ao padrão"><RotateCcw size={12} /></button></h4>

            {selText !== null && (
              <label className="pe-field">
                <span>Conteúdo</span>
                <textarea
                  rows={sel === "title" ? 3 : 2}
                  value={selText}
                  onChange={(e) => patchSlide({ [sel]: e.target.value } as Partial<SlideSpec>)}
                />
              </label>
            )}

            {sel === "photo" && photos.length > 0 && (
              <div className="pe-field">
                <span>Foto</span>
                <div className="pe-photos">
                  <button className={`pe-photo ${!slide.photo ? "on" : ""}`} onClick={() => patchSlide({ photo: null })}>∅</button>
                  {photos.map((u) => (
                     
                    <button key={u} className={`pe-photo ${slide.photo === u ? "on" : ""}`} onClick={() => patchSlide({ photo: u })}>
                      <img loading="lazy" decoding="async" src={u} alt="" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sel !== "photo" && (
              <>
                <label className="pe-field">
                  <span>Tamanho <code>{Math.round(selRect.size)}</code></span>
                  <input type="range" min={10} max={160} value={selRect.size}
                    onChange={(e) => patchEl(sel, { size: Number(e.target.value) })} />
                </label>
                <div className="pe-row2">
                  <label className="pe-field">
                    <span>Peso</span>
                    <select value={selOv?.weight ?? ""} onChange={(e) => patchEl(sel, { weight: e.target.value ? Number(e.target.value) : undefined })}>
                      <option value="">Auto</option>
                      {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                  <label className="pe-field">
                    <span>Cor</span>
                    <span className="pe-color-inline">
                      <input type="color" value={selOv?.color ?? "#ffffff"} onChange={(e) => patchEl(sel, { color: e.target.value })} />
                      {selOv?.color && <button className="pe-mini" onClick={() => patchEl(sel, { color: undefined })}>auto</button>}
                    </span>
                  </label>
                </div>
                <div className="pe-field">
                  <span>Alinhamento</span>
                  <div className="pe-align">
                    {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
                      <button key={a} className={selRect.align === a || (!selRect.align && a === "left") ? "on" : ""}
                        onClick={() => patchEl(sel, { align: a === "left" ? undefined : a })}>
                        <Icon size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="pe-row3">
              <label className="pe-field"><span>X %</span>
                <input type="number" value={Math.round(selRect.x * 10) / 10} onChange={(e) => patchEl(sel, { x: Number(e.target.value) })} />
              </label>
              <label className="pe-field"><span>Y %</span>
                <input type="number" value={Math.round(selRect.y * 10) / 10} onChange={(e) => patchEl(sel, { y: Number(e.target.value) })} />
              </label>
              <label className="pe-field"><span>Larg %</span>
                <input type="number" value={selRect.w ?? ""} placeholder="auto"
                  onChange={(e) => patchEl(sel, { w: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
            </div>
            {sel === "photo" && (
              <label className="pe-field"><span>Altura %</span>
                <input type="number" value={selRect.h ?? ""} placeholder="auto"
                  onChange={(e) => patchEl(sel, { h: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function layerText(slide: SlideSpec, id: ElId, biz: string): boolean {
  if (id === "brand" || id === "foot") return Boolean(biz);
  return Boolean(slide[id as "kicker" | "title" | "text" | "badge"]?.trim());
}

export { canvasH };
