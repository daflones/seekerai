"use client";

// Preview DOM do slide — renderiza o MESMO SlideSpec que o satori usa
// pro PNG, então o que a pessoa edita aqui é o que sai na imagem.
// Com `editing`, cada camada é clicável (seleciona) e arrastável (move
// livre em % do canvas); a alça no canto redimensiona a largura.
import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { ElId, PostPalette, SlideSpec } from "@/lib/posts/layout";
import { elRect } from "@/lib/posts/layout";

export const CANVAS_W = 1080;
export function canvasH(formato: string) { return formato === "feed" ? 1080 : 1350; }

const TEXT_IDS: ElId[] = ["brand", "kicker", "title", "text", "badge", "foot"];
const EL_LABEL: Record<ElId, string> = {
  photo: "Foto", brand: "Marca", kicker: "Chamada", title: "Título",
  text: "Texto", badge: "Selo", foot: "Rodapé",
};
export { EL_LABEL };

interface Props {
  spec: SlideSpec;
  palette: PostPalette;
  biz: string;
  index: number;
  total: number;
  formato: string;
  width: number;              // largura renderizada em px
  editing?: boolean;
  sel?: ElId | null;
  onSelect?(id: ElId | null): void;
  onPatchEl?(id: ElId, patch: { x?: number; y?: number; w?: number; h?: number }): void;
}

export function PostSlideDom({ spec, palette: p, biz, index, total, formato, width, editing, sel, onSelect, onPatchEl }: Props) {
  const W = CANVAS_W, H = canvasH(formato);
  const k = width / W;
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: ElId; mode: "move" | "resize"; startX: number; startY: number; el0: { x: number; y: number; w?: number } } | null>(null);

  const textOf = (id: ElId): string | null => {
    if (id === "brand") return biz || null;
    if (id === "foot") return `${biz} · ${index + 1}/${total}`;
    const v = spec[id === "kicker" ? "kicker" : id === "title" ? "title" : id === "text" ? "text" : "badge"];
    return v?.trim() || null;
  };

  function roleStyle(id: ElId, r: { x: number; y: number; w?: number; size: number; align?: string }, ov?: { color?: string; weight?: number }): CSSProperties {
    const light = spec.layout === "hero";
    const base: CSSProperties = {
      position: "absolute", left: `${r.x}%`, top: `${r.y}%`,
      ...(r.w !== undefined ? { width: `${r.w}%` } : {}),
      fontSize: r.size * k, textAlign: (r.align as CSSProperties["textAlign"]) ?? "left",
      lineHeight: 1.15, cursor: editing ? "move" : "default",
      whiteSpace: "pre-wrap", wordBreak: "break-word",
    };
    let role: CSSProperties = {};
    if (id === "kicker") role = { fontWeight: 800, color: p.accent, textTransform: "uppercase", letterSpacing: 2.4 * k, lineHeight: 1.2 };
    else if (id === "title") role = { fontWeight: 800, color: light ? "#fff" : p.fg, lineHeight: 1.08 };
    else if (id === "text") role = { fontWeight: 400, color: light ? "#ffffffdd" : `${p.fg}cc`, lineHeight: 1.45 };
    else if (id === "brand" || id === "foot") role = { fontWeight: 700, color: light ? "#ffffffbb" : `${p.fg}99`, textTransform: "uppercase", letterSpacing: 1.8 * k };
    else if (id === "badge") role = { fontWeight: 800, background: p.accent, color: "#161022", padding: `${10 * k}px ${18 * k}px`, borderRadius: 999, lineHeight: 1.1, display: "inline-block", width: "fit-content", maxWidth: "100%" };
    return { ...base, ...role, ...(ov?.color ? { color: ov.color } : {}), ...(ov?.weight ? { fontWeight: ov.weight } : {}) };
  }

  function down(e: ReactPointerEvent, id: ElId, mode: "move" | "resize") {
    if (!editing) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect?.(id);
    const r = elRect(spec.layout, id, spec.els);
    if (!r) return;
    dragRef.current = { id, mode, startX: e.clientX, startY: e.clientY, el0: { x: r.x, y: r.y, w: r.w } };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function move(e: ReactPointerEvent) {
    const d = dragRef.current;
    if (!d || !editing || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - d.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - d.startY) / rect.height) * 100;
    if (d.mode === "move") {
      onPatchEl?.(d.id, { x: Math.round((d.el0.x + dxPct) * 10) / 10, y: Math.round((d.el0.y + dyPct) * 10) / 10 });
    } else {
      onPatchEl?.(d.id, { w: Math.max(8, Math.round(((d.el0.w ?? 30) + dxPct) * 10) / 10) });
    }
  }
  function up() { dragRef.current = null; }

  const photoR = elRect(spec.layout, "photo", spec.els);
  const selStyle: CSSProperties = sel ? { outline: "1.5px solid #a57cff", outlineOffset: 1 } : {};

  return (
    <div
      ref={canvasRef}
      className="pe-slide"
      style={{ width, height: H * k, background: p.bg, color: p.fg, ...selStyle }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerDown={() => onSelect?.(null)}
    >
      {spec.photo && photoR && (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async"
          src={spec.photo} alt=""
          draggable={false}
          onPointerDown={(e) => down(e, "photo", "move")}
          style={{
            position: "absolute",
            left: `${photoR.x}%`, top: `${photoR.y}%`,
            width: `${photoR.w ?? 100}%`, height: `${photoR.h ?? 100}%`,
            objectFit: "cover", pointerEvents: editing ? "auto" : "none",
            ...(spec.layout === "hero" ? { opacity: 0.55 } : {}),
            ...(sel === "photo" ? { outline: "1.5px solid #a57cff", outlineOffset: -1 } : {}),
          }}
        />
      )}
      {spec.layout === "hero" && (
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(10,6,18,.18) 0%, rgba(10,6,18,0) 30%, rgba(10,6,18,.55) 62%, rgba(10,6,18,.95) 100%)", pointerEvents: "none" }} />
      )}
      {spec.layout !== "hero" && (
        <>
          <div style={{ position: "absolute", left: "68%", top: "-19%", width: "48%", aspectRatio: "1", borderRadius: "50%", background: `${p.accent}26`, pointerEvents: "none" }} />
          <div style={{ position: "absolute", left: "-20%", top: "82%", width: "37%", aspectRatio: "1", borderRadius: "50%", background: `${p.fg}14`, pointerEvents: "none" }} />
        </>
      )}
      {spec.layout === "cta" && (
        <div style={{ position: "absolute", left: "35%", top: "56.5%", width: "30%", height: Math.max(1.5, 3 * k), background: p.accent, borderRadius: 999, pointerEvents: "none" }} />
      )}
      {TEXT_IDS.map((id) => {
        const content = textOf(id);
        const r = elRect(spec.layout, id, spec.els);
        if (!content || !r) return null;
        const ov = spec.els?.[id];
        const isSel = sel === id;
        return (
          <div
            key={id}
            onPointerDown={(e) => down(e, id, "move")}
            style={{ ...roleStyle(id, r, ov), ...(isSel ? { outline: "1.5px solid #a57cff", outlineOffset: 2 } : {}) }}
          >
            {content}
            {editing && isSel && (
              <span
                className="pe-handle"
                onPointerDown={(e) => down(e, id, "resize")}
                style={{ width: Math.max(8, 10 * k), height: Math.max(8, 10 * k) }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
