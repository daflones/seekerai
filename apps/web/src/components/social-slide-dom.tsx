"use client";

// Preview DOM do slide do Social Studio — renderiza o MESMO ArtSpec que
// o satori usa pro PNG. Com `editing`, cada camada é clicável e
// arrastável; a alça no canto redimensiona largura/altura.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { ArtLayer, ArtSlide, ArtSpec } from "@/lib/social/layers";
import { canvasSize } from "@/lib/social/layers";
import { ensureWebFont } from "@/lib/social/webfonts";

// Preview usa famílias próximas às carregadas no render — fidelidade
// visual razoável sem baixar Google Fonts no cliente.
export const PREVIEW_FONTS: Record<string, string> = {
  Montserrat: "'Outfit Variable', 'Outfit', sans-serif",
  Poppins: "'Outfit Variable', 'Outfit', sans-serif",
  Inter: "'DM Sans Variable', 'DM Sans', sans-serif",
  Oswald: "'Sora Variable', 'Sora', sans-serif",
  Anton: "'Sora Variable', 'Sora', sans-serif",
  "Bebas Neue": "'Sora Variable', 'Sora', sans-serif",
  "Playfair Display": "Georgia, 'Times New Roman', serif",
  Lora: "Georgia, serif",
  Merriweather: "Georgia, serif",
  "DM Sans": "'DM Sans Variable', 'DM Sans', sans-serif",
  Sora: "'Sora Variable', 'Sora', sans-serif",
  Outfit: "'Outfit Variable', 'Outfit', sans-serif",
  Nunito: "'Outfit Variable', 'Outfit', sans-serif",
  Raleway: "'Outfit Variable', 'Outfit', sans-serif",
  "Roboto Condensed": "'Sora Variable', 'Sora', sans-serif",
  Archivo: "'Outfit Variable', 'Outfit', sans-serif",
};

const ROLE_STYLE: Record<string, Partial<CSSProperties>> = {
  brand: { fontWeight: 700, letterSpacing: 2.4, textTransform: "uppercase" },
  kicker: { fontWeight: 800, letterSpacing: 2.4, textTransform: "uppercase" },
  title: { fontWeight: 800, lineHeight: 1.08 },
  subtitle: { fontWeight: 500, lineHeight: 1.25 },
  body: { fontWeight: 400, lineHeight: 1.45 },
  badge: { fontWeight: 800, textTransform: "uppercase" },
  cta: { fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.6 },
  foot: { fontWeight: 600, letterSpacing: 1.8, textTransform: "uppercase" },
};

interface Props {
  slide: ArtSlide;
  spec: ArtSpec;
  formato: string;
  width: number;
  editing?: boolean;
  sel?: string | null;
  onSelect?(id: string | null): void;
  onPatchLayer?(id: string, patch: Partial<ArtLayer>): void;
}

export function SocialSlideDom({ slide, spec, formato, width, editing, sel, onSelect, onPatchLayer }: Props) {
  const { w: W, h: H } = canvasSize(formato);
  const k = width / W;
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string; mode: "move" | "resize" | "resizeh";
    startX: number; startY: number; el0: { x: number; y: number; w?: number; h?: number };
  } | null>(null);

  // Carrega de verdade as famílias do catálogo usadas nas camadas —
  // PREVIEW_FONTS só cobre algumas e o resto caía num fallback fixo.
  const [loadedFonts, setLoadedFonts] = useState<Set<string>>(new Set());
  const wanted = slide.layers
    .filter((l) => l.type === "text" && l.font)
    .map((l) => l.font as string);
  useEffect(() => {
    for (const f of wanted) {
      void ensureWebFont(f, [300, 400, 500, 600, 700, 800, 900], true).then((ok) => {
        if (ok) setLoadedFonts((s) => (s.has(f) ? s : new Set(s).add(f)));
      });
    }
  }, [wanted.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const famStyle = (f?: string): string => {
    if (!f) return "'DM Sans Variable', 'DM Sans', sans-serif";
    if (loadedFonts.has(f)) return `"${f}", ${PREVIEW_FONTS[f] ?? "sans-serif"}`;
    return PREVIEW_FONTS[f] ?? `'DM Sans Variable', 'DM Sans', sans-serif`;
  };

  function down(e: ReactPointerEvent, l: ArtLayer, mode: "move" | "resize" | "resizeh") {
    if (!editing || l.locked) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect?.(l.id);
    dragRef.current = {
      id: l.id, mode, startX: e.clientX, startY: e.clientY,
      el0: { x: l.x, y: l.y, w: l.w, h: l.h },
    };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function move(e: ReactPointerEvent) {
    const d = dragRef.current;
    if (!d || !editing || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - d.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - d.startY) / rect.height) * 100;
    if (d.mode === "move") {
      onPatchLayer?.(d.id, {
        x: Math.round((d.el0.x + dxPct) * 10) / 10,
        y: Math.round((d.el0.y + dyPct) * 10) / 10,
      });
    } else if (d.mode === "resize") {
      onPatchLayer?.(d.id, { w: Math.max(4, Math.round(((d.el0.w ?? 30) + dxPct) * 10) / 10) });
    } else {
      onPatchLayer?.(d.id, {
        w: Math.max(4, Math.round(((d.el0.w ?? 30) + dxPct) * 10) / 10),
        h: Math.max(2, Math.round(((d.el0.h ?? 10) + dyPct) * 10) / 10),
      });
    }
  }
  function up() { dragRef.current = null; }

  const selStyle = (id: string): CSSProperties =>
    sel === id ? { outline: "1.5px solid #a57cff", outlineOffset: 1.5 } : {};

  return (
    <div
      ref={canvasRef}
      className="pe-slide"
      style={{
        width, height: H * k,
        background: slide.bg ?? spec.palette.bg, color: spec.palette.fg,
        ...(sel && !editing ? {} : {}),
      }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerDown={() => onSelect?.(null)}
    >
      {slide.layers.filter((l) => !l.hidden).map((l) => {
        const isSel = sel === l.id;
        const base: CSSProperties = {
          position: "absolute", left: `${l.x}%`, top: `${l.y}%`,
          ...(l.w !== undefined ? { width: `${l.w}%` } : {}),
          ...(l.h !== undefined ? { height: `${l.h}%` } : {}),
          ...(l.opacity !== undefined ? { opacity: l.opacity } : {}),
          ...(l.rotation ? { transform: `rotate(${l.rotation}deg)` } : {}),
          cursor: editing && !l.locked ? "move" : "default",
        };
        if (l.type === "image" && l.src) {
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={l.id} src={l.src} alt="" draggable={false}
              onPointerDown={(e) => down(e, l, "move")}
              style={{
                ...base, objectFit: l.fit ?? "cover",
                borderRadius: (l.radius ?? 0) * k,
                ...(l.borderWidth ? { border: `${Math.max(1, l.borderWidth * k)}px solid ${l.borderColor ?? "#fff"}` } : {}),
                pointerEvents: editing ? "auto" : "none", ...selStyle(l.id),
              }} />
          );
        }
        if (l.type === "shape") {
          const [sx, sy, sb, sc] = l.shadow ? l.shadow.split(/\s+/) : [];
          return (
            <div key={l.id} onPointerDown={(e) => down(e, l, "move")}
              style={{
                ...base,
                background: l.fill ?? "transparent",
                borderRadius: l.shape === "pill" ? 9999 : l.shape === "circle" ? "50%" : (l.radius ?? 0) * k,
                ...(l.shape === "line" && l.h === undefined ? { height: Math.max(2, 3 * k) } : {}),
                ...(l.borderWidth ? { border: `${Math.max(1, l.borderWidth * k)}px solid ${l.borderColor ?? "#fff"}` } : {}),
                ...(l.shadow ? { boxShadow: `${(Number(sx) || 0) * k}px ${(Number(sy) || 0) * k}px ${(Number(sb) || 0) * k}px ${sc ?? "#0006"}` } : {}),
                ...(editing ? { pointerEvents: "auto" } : {}), ...selStyle(l.id),
              }} />
          );
        }
        if (l.type === "text" && l.text) {
          const role = l.role ? ROLE_STYLE[l.role] ?? {} : {};
          return (
            <div key={l.id} onPointerDown={(e) => down(e, l, "move")}
              style={{
                ...base, ...role,
                fontSize: Math.max(6, (l.size ?? 36) * k),
                fontWeight: l.weight ?? (role.fontWeight as number | undefined) ?? 500,
                fontStyle: l.italic ? "italic" : "normal",
                color: l.color ?? "#fff",
                ...(l.textShadow ? (() => {
                  const [sx, sy, sb, sc] = l.textShadow.split(/\s+/);
                  return { textShadow: `${(Number(sx) || 0) * k}px ${(Number(sy) || 0) * k}px ${(Number(sb) || 0) * k}px ${sc ?? "#0006"}` };
                })() : {}),
                textAlign: l.align ?? "left",
                lineHeight: l.lineHeight ?? (role.lineHeight as number | undefined) ?? 1.2,
                letterSpacing: l.letterSpacing !== undefined ? l.letterSpacing * k : role.letterSpacing ? (role.letterSpacing as number) * k : undefined,
                textTransform: l.uppercase ? "uppercase" : (role.textTransform as CSSProperties["textTransform"]),
                whiteSpace: "pre-wrap", wordBreak: "break-word",
                fontFamily: famStyle(l.font),
                ...selStyle(l.id),
              }}>
              {l.text}
              {editing && isSel && !l.locked && (
                <span className="pe-handle"
                  onPointerDown={(e) => down(e, l, "resize")}
                  style={{ width: Math.max(8, 10 * k), height: Math.max(8, 10 * k) }} />
              )}
            </div>
          );
        }
        return null;
      })}
      {editing && sel && (() => {
        const l = slide.layers.find((x) => x.id === sel);
        if (!l || l.type === "text" || l.locked) return null;
        return (
          <span className="pe-handle"
            onPointerDown={(e) => down(e, l, "resizeh")}
            style={{
              position: "absolute",
              left: `calc(${l.x}% + ${(l.w ?? 30)}% - ${Math.max(4, 5 * k)}px)`,
              top: `calc(${l.y}% + ${(l.h ?? 10)}% - ${Math.max(4, 5 * k)}px)`,
              width: Math.max(8, 10 * k), height: Math.max(8, 10 * k),
            }} />
        );
      })()}
    </div>
  );
}
