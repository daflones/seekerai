// Render do ArtSpec → elemento React pro satori (next/og → PNG).
// Mesmas coordenadas em % que o editor DOM usa — preview e export idênticos.
import type { CSSProperties } from "react";
import { normFill, type ArtLayer, type ArtSlide, type ArtSpec } from "./layers";

const scale = (W: number, H: number) => Math.min(W, H) / 1080;
const px = (n: number | undefined, W: number, H: number, fb = 0) =>
  Math.round((n ?? fb) * scale(W, H));

// Chave com valor undefined chega crua ao satori e quebra o parse (.trim()
// em undefined) — remove antes de montar o elemento.
function clean(o: CSSProperties): CSSProperties {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as CSSProperties;
}

function common(l: ArtLayer): CSSProperties {
  const st: CSSProperties = {
    position: "absolute",
    left: `${l.x}%`,
    top: `${l.y}%`,
    ...(l.w !== undefined ? { width: `${l.w}%` } : {}),
    ...(l.h !== undefined ? { height: `${l.h}%` } : {}),
    ...(l.opacity !== undefined ? { opacity: l.opacity } : {}),
    ...(l.rotation ? { transform: `rotate(${l.rotation}deg)` } : {}),
    display: "flex",
  };
  return st;
}

function textEl(l: ArtLayer, W: number, H: number): CSSProperties {
  const st = common(l);
  const ROLE_DEFAULT: Record<string, Partial<CSSProperties>> = {
    brand: { fontWeight: 700, letterSpacing: px(2.4, W, H), textTransform: "uppercase" },
    kicker: { fontWeight: 800, letterSpacing: px(2.4, W, H), textTransform: "uppercase" },
    title: { fontWeight: 800, lineHeight: 1.08 },
    subtitle: { fontWeight: 500, lineHeight: 1.25 },
    body: { fontWeight: 400, lineHeight: 1.45 },
    badge: { fontWeight: 800, textTransform: "uppercase" },
    cta: { fontWeight: 800, textTransform: "uppercase", letterSpacing: px(1.6, W, H) },
    foot: { fontWeight: 600, letterSpacing: px(1.8, W, H), textTransform: "uppercase" },
  };
  const role = l.role ? ROLE_DEFAULT[l.role] ?? {} : {};
  return clean({
    ...st,
    ...role,
    fontSize: px(l.size, W, H, 36),
    fontWeight: l.weight ?? (role.fontWeight as number | undefined) ?? 500,
    fontStyle: l.italic ? "italic" : "normal",
    color: normFill(l.color) ?? "#ffffff",
    textShadow: (() => {
      const [sx, sy, sb, sc] = l.textShadow ? l.textShadow.split(/\s+/) : [];
      return l.textShadow ? `${px(Number(sx), W, H)}px ${px(Number(sy), W, H)}px ${px(Number(sb), W, H)}px ${normFill(sc) ?? "#00000066"}` : undefined;
    })(),
    textAlign: l.align ?? "left",
    ...(l.align === "center" ? { justifyContent: "center" } : l.align === "right" ? { justifyContent: "flex-end" } : {}),
    lineHeight: l.lineHeight ?? (role.lineHeight as number | undefined) ?? 1.2,
    letterSpacing: l.letterSpacing !== undefined ? px(l.letterSpacing, W, H) : role.letterSpacing,
    textTransform: l.uppercase ? "uppercase" : (role.textTransform as CSSProperties["textTransform"]),
    whiteSpace: "pre-wrap",
    fontFamily: l.font ?? "Inter",
  });
}

function shapeEl(l: ArtLayer, W: number, H: number): CSSProperties {
  const st = common(l);
  const radius = l.shape === "pill" ? 9999
    : l.shape === "circle" ? "50%"
    : px(l.radius, W, H, 0);
  const [sx, sy, sb, sc] = l.shadow ? l.shadow.split(/\s+/) : [];
  return clean({
    ...st,
    background: normFill(l.fill) ?? "transparent",
    borderRadius: radius,
    ...(l.shape === "line" && l.h === undefined ? { height: Math.max(2, px(3, W, H)) } : {}),
    ...(l.borderWidth ? { border: `${px(l.borderWidth, W, H, 1)}px solid ${normFill(l.borderColor) ?? "#ffffff"}` } : {}),
    ...(l.shadow ? { boxShadow: `${px(Number(sx), W, H)}px ${px(Number(sy), W, H)}px ${px(Number(sb), W, H)}px ${normFill(sc) ?? "#00000066"}` } : {}),
  });
}

function imageEl(l: ArtLayer, W: number, H: number): CSSProperties {
  const st = common(l);
  return clean({
    ...st,
    objectFit: l.fit ?? "cover",
    borderRadius: px(l.radius, W, H, 0),
    ...(l.borderWidth ? { border: `${px(l.borderWidth, W, H, 1)}px solid ${normFill(l.borderColor) ?? "#ffffff"}` } : {}),
  });
}

export function slideElement(slide: ArtSlide, spec: ArtSpec, W: number, H: number) {
  const layers = slide.layers.filter((l) => !l.hidden);
  return (
    <div
      style={{
        width: W, height: H, display: "flex", position: "relative",
        overflow: "hidden", background: normFill(slide.bg) ?? normFill(spec.palette.bg),
        color: normFill(spec.palette.fg), fontFamily: "Inter",
      }}
    >
      {layers.map((l) => {
        if (l.type === "image" && l.src) {
          // eslint-disable-next-line @next/next/no-img-element -- satori
          return <img key={l.id} src={l.src} alt="" style={imageEl(l, W, H)} />;
        }
        if (l.type === "shape") {
          return <div key={l.id} style={shapeEl(l, W, H)} />;
        }
        if (l.type === "text" && l.text) {
          return <div key={l.id} style={textEl(l, W, H)}>{l.text}</div>;
        }
        return null;
      })}
    </div>
  );
}
