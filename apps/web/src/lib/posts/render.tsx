// Renderer dos posts: um SlideSpec vira elemento React pro satori
// (next/og → PNG). Tudo posicionado absoluto em % — mesmas coordenadas
// que o editor visual usa, então preview e export saem iguais.
import type { CSSProperties } from "react";
import type { PostPalette, SlideSpec, ElId, ElRect } from "./layout";
import { elRect } from "./layout";

const scale = (W: number, H: number) => Math.min(W, H) / 1080;
const fs = (px: number, W: number, H: number) => Math.max(8, Math.round(px * scale(W, H)));

const TEXT_ELS: ElId[] = ["brand", "kicker", "title", "text", "badge", "foot"];

interface TextContent { id: ElId; content: string | null }

function textContent(s: SlideSpec, biz: string, index: number, total: number): TextContent[] {
  return [
    { id: "brand", content: biz },
    { id: "kicker", content: s.kicker?.trim() || null },
    { id: "title", content: s.title?.trim() || null },
    { id: "text", content: s.text?.trim() || null },
    { id: "badge", content: s.badge?.trim() || null },
    { id: "foot", content: `${biz} · ${index + 1}/${total}` },
  ];
}

function textStyle(
  id: ElId, layout: SlideSpec["layout"], r: ElRect, p: PostPalette,
  W: number, H: number, colorOv?: string, weightOv?: number,
): CSSProperties {
  const light = layout === "hero"; // hero escurece a foto — texto claro
  const base: CSSProperties = {
    position: "absolute",
    left: `${r.x}%`,
    top: `${r.y}%`,
    ...(r.w !== undefined ? { width: `${r.w}%` } : {}),
    fontSize: fs(r.size, W, H),
    textAlign: r.align ?? "left",
    display: "flex",
    ...(r.align === "center" ? { justifyContent: "center" } : r.align === "right" ? { justifyContent: "flex-end" } : {}),
  };
  let role: CSSProperties = {};
  if (id === "kicker") {
    role = { fontWeight: 800, color: p.accent, textTransform: "uppercase", letterSpacing: Math.round(2.4 * scale(W, H)), lineHeight: 1.2 };
  } else if (id === "title") {
    role = { fontWeight: 800, color: light ? "#ffffff" : p.fg, lineHeight: 1.08 };
  } else if (id === "text") {
    role = { fontWeight: 400, color: light ? "#ffffffdd" : `${p.fg}cc`, lineHeight: 1.45 };
  } else if (id === "brand" || id === "foot") {
    role = { fontWeight: 700, color: light ? "#ffffffbb" : `${p.fg}99`, textTransform: "uppercase", letterSpacing: Math.round(1.8 * scale(W, H)) };
  } else if (id === "badge") {
    role = {
      fontWeight: 800, background: p.accent, color: "#161022",
      padding: `${fs(10, W, H)}px ${fs(18, W, H)}px`, borderRadius: 999, lineHeight: 1.1,
    };
  }
  return { ...base, ...role, ...(colorOv ? { color: colorOv } : {}), ...(weightOv ? { fontWeight: weightOv } : {}) };
}

function deco(layout: SlideSpec["layout"], p: PostPalette, W: number, H: number, hasPhoto: boolean) {
  const s = scale(W, H);
  const nodes = [];
  if (layout === "hero") {
    nodes.push(<div key="ov" style={{ position: "absolute", left: 0, top: 0, width: W, height: H, background: "linear-gradient(180deg, rgba(10,6,18,.18) 0%, rgba(10,6,18,0) 30%, rgba(10,6,18,.55) 62%, rgba(10,6,18,.95) 100%)", display: "flex" }} />);
  } else {
    nodes.push(
      <div key="c1" style={{ position: "absolute", left: W - 340 * s, top: -260 * s, width: 520 * s, height: 520 * s, borderRadius: 999, background: `${p.accent}26`, display: "flex" }} />,
      <div key="c2" style={{ position: "absolute", left: -220 * s, top: H - 240 * s, width: 400 * s, height: 400 * s, borderRadius: 999, background: `${p.fg}14`, display: "flex" }} />,
    );
    if (!hasPhoto && layout === "split") {
      nodes.push(<div key="ov2" style={{ position: "absolute", left: 0, top: 0, width: W, height: H * 0.52, background: `linear-gradient(135deg, ${p.accent}33, ${p.fg}0d)`, display: "flex" }} />);
    }
  }
  if (layout === "cta") {
    nodes.push(<div key="bar" style={{ position: "absolute", left: W * 0.35, top: H * 0.565, width: W * 0.3, height: 3 * s, background: p.accent, borderRadius: 999, display: "flex" }} />);
  }
  return nodes;
}

/** SlideSpec → elemento pro satori. */
export function slideElement(
  s: SlideSpec, p: PostPalette, biz: string,
  index: number, total: number, W: number, H: number,
) {
  const els = s.els;
  const photoR = elRect(s.layout, "photo", els);
  const photo = s.photo ?? null;
  const hasPhoto = Boolean(photo && photoR);

  return (
    <div
      style={{
        width: W, height: H, display: "flex", flexDirection: "column",
        background: p.bg, color: p.fg,
        fontFamily: "Inter", position: "relative", overflow: "hidden",
      }}
    >
      {photo && photoR && (
        <img
          src={photo} alt=""
          width={Math.max(1, Math.round(W * (photoR.w ?? 100) / 100))}
          height={Math.max(1, Math.round(H * (photoR.h ?? 100) / 100))}
          style={{
            position: "absolute",
            left: `${photoR.x}%`, top: `${photoR.y}%`,
            objectFit: "cover",
            ...(s.layout === "hero" ? { opacity: 0.55 } : {}),
          }}
        />
      )}
      {deco(s.layout, p, W, H, hasPhoto)}
      {textContent(s, biz, index, total).map(({ id, content }) => {
        if (!content) return null;
        const r = elRect(s.layout, id, els);
        if (!r) return null;
        const ov = els?.[id];
        return (
          <div key={id} style={textStyle(id, s.layout, r, p, W, H, ov?.color, ov?.weight)}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

export { TEXT_ELS };
