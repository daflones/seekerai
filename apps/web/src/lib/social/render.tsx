// Render do ArtSpec → elemento React pro satori (next/og → PNG).
// Mesmas coordenadas em % que o editor DOM usa — preview e export idênticos.
import type { CSSProperties } from "react";
import type { ArtLayer, ArtSlide, ArtSpec } from "./layers";

const scale = (W: number, H: number) => Math.min(W, H) / 1080;
const px = (n: number | undefined, W: number, H: number, fb = 0) =>
  Math.round((n ?? fb) * scale(W, H));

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
  return {
    ...st,
    ...role,
    fontSize: px(l.size, W, H, 36),
    fontWeight: l.weight ?? (role.fontWeight as number | undefined) ?? 500,
    color: l.color ?? "#ffffff",
    textAlign: l.align ?? "left",
    ...(l.align === "center" ? { justifyContent: "center" } : l.align === "right" ? { justifyContent: "flex-end" } : {}),
    lineHeight: l.lineHeight ?? (role.lineHeight as number | undefined) ?? 1.2,
    letterSpacing: l.letterSpacing !== undefined ? px(l.letterSpacing, W, H) : role.letterSpacing,
    textTransform: l.uppercase ? "uppercase" : (role.textTransform as CSSProperties["textTransform"]),
    whiteSpace: "pre-wrap",
    fontFamily: l.font ?? "Inter",
  };
}

function shapeEl(l: ArtLayer, W: number, H: number): CSSProperties {
  const st = common(l);
  const radius = l.shape === "pill" ? 9999
    : l.shape === "circle" ? "50%"
    : px(l.radius, W, H, 0);
  const [sx, sy, sb, sc] = l.shadow ? l.shadow.split(/\s+/) : [];
  return {
    ...st,
    background: l.fill ?? "transparent",
    borderRadius: radius,
    ...(l.shape === "line" && l.h === undefined ? { height: Math.max(2, px(3, W, H)) } : {}),
    ...(l.borderWidth ? { border: `${px(l.borderWidth, W, H, 1)}px solid ${l.borderColor ?? "#ffffff"}` } : {}),
    ...(l.shadow ? { boxShadow: `${px(Number(sx), W, H)}px ${px(Number(sy), W, H)}px ${px(Number(sb), W, H)}px ${sc ?? "#00000066"}` } : {}),
  };
}

function imageEl(l: ArtLayer, W: number, H: number): CSSProperties {
  const st = common(l);
  return {
    ...st,
    objectFit: l.fit ?? "cover",
    borderRadius: px(l.radius, W, H, 0),
    ...(l.borderWidth ? { border: `${px(l.borderWidth, W, H, 1)}px solid ${l.borderColor ?? "#ffffff"}` } : {}),
  };
}

export function slideElement(slide: ArtSlide, spec: ArtSpec, W: number, H: number) {
  const layers = slide.layers.filter((l) => !l.hidden);
  return (
    <div
      style={{
        width: W, height: H, display: "flex", position: "relative",
        overflow: "hidden", background: slide.bg ?? spec.palette.bg,
        color: spec.palette.fg, fontFamily: "Inter",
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
