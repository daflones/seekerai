"use client";

// Editor visual do Social Studio: painel de camadas (criar, ocultar,
// bloquear, reordenar, remover), canvas com drag/resize e inspector de
// propriedades. O spec editado volta pro pai que faz PUT re-render.
import { useState } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Eye, EyeOff,
  Image as ImageIcon, Lock, LockOpen, Plus, Shapes, Trash2, Type,
} from "lucide-react";
import type { ArtLayer, ArtSpec } from "@/lib/social/layers";
import { ART_FONTS } from "@/lib/social/fonts-list";
import { SocialSlideDom } from "./social-slide-dom";

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
let nid = 100;
const newId = () => `u${++nid}`;

interface Props {
  spec: ArtSpec;
  formato: string;
  images?: string[];
  onChange(next: ArtSpec): void;
}

export function SocialEditor({ spec, formato, images = [], onChange }: Props) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const slide = spec.slides[Math.min(slideIdx, spec.slides.length - 1)];
  if (!slide) return null;

  const patchSlide = (patch: Partial<typeof slide>) => {
    onChange({ ...spec, slides: spec.slides.map((s, i) => (i === slideIdx ? { ...s, ...patch } : s)) });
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
      ? { id: newId(), type, role: "body", text: "Novo texto", x: 10, y: 45, w: 60, size: 32, weight: 600, color: spec.palette.fg }
      : type === "shape"
        ? { id: newId(), type, shape: "rect", x: 10, y: 10, w: 25, h: 6, fill: spec.palette.accent, radius: 12 }
        : { id: newId(), type, src: images[0] ?? "", x: 55, y: 10, w: 38, h: 34, radius: 16 };
    if (type === "image" && !base.src) return;
    patchSlide({ layers: [...slide.layers, base] });
    setSel(base.id);
  };
  const patchPalette = (k: keyof ArtSpec["palette"], v: string) =>
    onChange({ ...spec, palette: { ...spec.palette, [k]: v } });

  const layer = sel ? slide.layers.find((l) => l.id === sel) ?? null : null;

  return (
    <div className="pe-root so-editor">
      <aside className="pe-layers">
        <h4>Camadas</h4>
        {[...slide.layers].reverse().map((l) => (
          <div key={l.id} className={`pe-layer ${sel === l.id ? "on" : ""}`} role="button" tabIndex={0}
            onClick={() => setSel(sel === l.id ? null : l.id)}
            onKeyDown={(e) => e.key === "Enter" && setSel(l.id)}>
            {l.type === "text" ? <Type size={13} /> : l.type === "image" ? <ImageIcon size={13} /> : <Shapes size={13} />}
            <span>{l.name ?? l.role ?? l.type}{l.type === "text" ? ` · ${(l.text ?? "").slice(0, 18)}` : ""}</span>
            <span className="pe-eye" title="Bloquear" onClick={(e) => { e.stopPropagation(); patchLayer(l.id, { locked: !l.locked }); }}>
              {l.locked ? <Lock size={12} /> : <LockOpen size={12} />}
            </span>
            <span className="pe-eye" title="Mostrar/ocultar" onClick={(e) => { e.stopPropagation(); patchLayer(l.id, { hidden: !l.hidden }); }}>
              {l.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
            </span>
          </div>
        ))}
        <div className="pe-row3" style={{ marginTop: 8 }}>
          <button className="pe-mini" onClick={() => addLayer("text")}><Plus size={11} /> Texto</button>
          <button className="pe-mini" onClick={() => addLayer("shape")}><Plus size={11} /> Forma</button>
          <button className="pe-mini" onClick={() => addLayer("image")} disabled={!images.length}><Plus size={11} /> Imagem</button>
        </div>
        <h4 style={{ marginTop: 14 }}>Paleta</h4>
        {(["bg", "fg", "accent", "muted", "surface"] as const).map((k) => (
          <label key={k} className="pe-color">
            <input type="color" value={(spec.palette[k] ?? "#888888").slice(0, 7)}
              onChange={(e) => patchPalette(k, e.target.value)} />
            <span>{{ bg: "Fundo", fg: "Texto", accent: "Destaque", muted: "Suave", surface: "Superfície" }[k]}</span>
            <code>{spec.palette[k] ?? "—"}</code>
          </label>
        ))}
      </aside>

      <div className="pe-stage">
        <div className="pe-canvas-wrap">
          <SocialSlideDom slide={slide} spec={spec} formato={formato}
            width={Math.min(440, 1080)} editing sel={sel} onSelect={setSel}
            onPatchLayer={patchLayer} />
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

      <aside className="pe-inspector">
        {!layer ? (
          <div className="pe-empty-insp">
            <h4>Slide {slideIdx + 1}</h4>
            <p>Clique numa camada pra editar texto, fonte, cor e posição — ou arraste direto no canvas.</p>
          </div>
        ) : (
          <div className="pe-insp">
            <h4>
              {layer.name ?? layer.role ?? layer.type}
              <span style={{ display: "inline-flex", gap: 4 }}>
                <button className="pe-reset" onClick={() => moveLayer(layer.id, 1)} title="Subir"><ArrowUp size={12} /></button>
                <button className="pe-reset" onClick={() => moveLayer(layer.id, -1)} title="Descer"><ArrowDown size={12} /></button>
                <button className="pe-reset" onClick={() => removeLayer(layer.id)} title="Remover"><Trash2 size={12} /></button>
              </span>
            </h4>
            {layer.type === "text" && (
              <>
                <label className="pe-field"><span>Conteúdo</span>
                  <textarea rows={3} value={layer.text ?? ""} onChange={(e) => patchLayer(layer.id, { text: e.target.value })} />
                </label>
                <div className="pe-row2">
                  <label className="pe-field"><span>Fonte</span>
                    <select value={layer.font ?? ""} onChange={(e) => patchLayer(layer.id, { font: e.target.value || undefined })}>
                      <option value="">Padrão</option>
                      {ART_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </label>
                  <label className="pe-field"><span>Peso</span>
                    <select value={layer.weight ?? ""} onChange={(e) => patchLayer(layer.id, { weight: e.target.value ? Number(e.target.value) : undefined })}>
                      <option value="">Auto</option>
                      {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                </div>
                <label className="pe-field"><span>Tamanho <code>{Math.round(layer.size ?? 36)}</code></span>
                  <input type="range" min={10} max={220} value={layer.size ?? 36}
                    onChange={(e) => patchLayer(layer.id, { size: Number(e.target.value) })} />
                </label>
                <div className="pe-row2">
                  <label className="pe-field"><span>Cor</span>
                    <span className="pe-color-inline">
                      <input type="color" value={(layer.color ?? "#ffffff").slice(0, 7)}
                        onChange={(e) => patchLayer(layer.id, { color: e.target.value })} />
                      {layer.color && <button className="pe-mini" onClick={() => patchLayer(layer.id, { color: undefined })}>auto</button>}
                    </span>
                  </label>
                  <label className="pe-field"><span>Papel</span>
                    <select value={layer.role ?? ""} onChange={(e) => patchLayer(layer.id, { role: (e.target.value || undefined) as ArtLayer["role"] })}>
                      <option value="">—</option>
                      {["brand", "kicker", "title", "subtitle", "body", "badge", "cta", "foot"].map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                </div>
                <div className="pe-field"><span>Alinhamento</span>
                  <div className="pe-align">
                    {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
                      <button key={a} className={(layer.align ?? "left") === a ? "on" : ""}
                        onClick={() => patchLayer(layer.id, { align: a === "left" ? undefined : a })}>
                        <Icon size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            {layer.type === "shape" && (
              <>
                <label className="pe-field"><span>Preenchimento</span>
                  <span className="pe-color-inline">
                    <input type="color" value={(layer.fill ?? "#888888").slice(0, 7)}
                      onChange={(e) => patchLayer(layer.id, { fill: e.target.value })} />
                    <input type="text" value={layer.fill ?? ""} placeholder="#hex ou gradiente"
                      onChange={(e) => patchLayer(layer.id, { fill: e.target.value || undefined })} />
                  </span>
                </label>
                <label className="pe-field"><span>Formato</span>
                  <select value={layer.shape ?? "rect"} onChange={(e) => patchLayer(layer.id, { shape: e.target.value as ArtLayer["shape"] })}>
                    {["rect", "pill", "circle", "line"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label className="pe-field"><span>Arredondamento <code>{Math.round(layer.radius ?? 0)}</code></span>
                  <input type="range" min={0} max={200} value={layer.radius ?? 0}
                    onChange={(e) => patchLayer(layer.id, { radius: Number(e.target.value) })} />
                </label>
              </>
            )}
            {layer.type === "image" && (
              <div className="pe-field"><span>Imagem</span>
                <div className="pe-photos">
                  {images.map((u) => (
                    <button key={u} className={`pe-photo ${layer.src === u ? "on" : ""}`}
                      onClick={() => patchLayer(layer.id, { src: u })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" />
                    </button>
                  ))}
                </div>
                <label className="pe-field" style={{ marginTop: 6 }}><span>Arredondamento <code>{Math.round(layer.radius ?? 0)}</code></span>
                  <input type="range" min={0} max={200} value={layer.radius ?? 0}
                    onChange={(e) => patchLayer(layer.id, { radius: Number(e.target.value) })} />
                </label>
              </div>
            )}
            <label className="pe-field"><span>Opacidade <code>{Math.round((layer.opacity ?? 1) * 100)}%</code></span>
              <input type="range" min={5} max={100} value={Math.round((layer.opacity ?? 1) * 100)}
                onChange={(e) => patchLayer(layer.id, { opacity: Number(e.target.value) / 100 })} />
            </label>
            <label className="pe-field"><span>Rotação <code>{Math.round(layer.rotation ?? 0)}°</code></span>
              <input type="range" min={-30} max={30} value={layer.rotation ?? 0}
                onChange={(e) => patchLayer(layer.id, { rotation: Number(e.target.value) || undefined })} />
            </label>
            <div className="pe-row3">
              <label className="pe-field"><span>X %</span>
                <input type="number" value={Math.round(layer.x * 10) / 10} onChange={(e) => patchLayer(layer.id, { x: Number(e.target.value) })} />
              </label>
              <label className="pe-field"><span>Y %</span>
                <input type="number" value={Math.round(layer.y * 10) / 10} onChange={(e) => patchLayer(layer.id, { y: Number(e.target.value) })} />
              </label>
              <label className="pe-field"><span>Larg %</span>
                <input type="number" value={layer.w ?? ""} placeholder="auto"
                  onChange={(e) => patchLayer(layer.id, { w: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
