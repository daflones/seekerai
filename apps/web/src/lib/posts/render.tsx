import type { CSSProperties, ReactElement } from "react";
import {
  cleanTxt, pickLayout, sanitizePalette,
  type PostLayout, type PostPalette, type PostSlide,
} from "./layout";

// Slides de post renderizados via next/og (satori). A IA só escreve a
// copy e sugere paleta — o layout é determinístico pra sair sempre
// profissional, com a foto real do estabelecimento quando existe.

export { cleanTxt, pickLayout, sanitizePalette };
export type { PostLayout, PostPalette, PostSlide };

interface SlideOpts {
  slide: PostSlide;
  palette: PostPalette;
  photo: string | null;        // data URL da foto real (já baixada)
  bizName: string;
  index: number;
  total: number;
  width: number;
  height: number;
  layout?: PostLayout;
}

export function slideElement(o: SlideOpts): ReactElement {
  const layout = o.layout ?? pickLayout(o.index, o.total, Boolean(o.photo));
  const p = o.palette;
  const kicker = cleanTxt(o.slide.kicker, 60);
  const title = cleanTxt(o.slide.title, 140);
  const text = cleanTxt(o.slide.text, 260);
  const badge = cleanTxt(o.slide.badge, 24);
  const biz = cleanTxt(o.bizName, 60);
  const fs = (v: number) => Math.round(v * Math.min(o.width, o.height) / 1080);

  const badgeEl = badge ? (
    <div style={{
      position: "absolute", top: fs(56), right: fs(56),
      padding: `${fs(14)}px ${fs(30)}px`, borderRadius: 999,
      background: p.accent, color: "#1b1220",
      fontSize: fs(34), fontWeight: 800, letterSpacing: "-0.01em",
      display: "flex",
    }}>{badge}</div>
  ) : null;

  const footerEl = (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      fontSize: fs(26), color: `${p.fg}cc`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: fs(14) }}>
        <div style={{ width: fs(12), height: fs(12), borderRadius: "50%", background: p.accent }} />
        <span style={{ fontWeight: 600 }}>{biz}</span>
      </div>
      {o.total > 1 && <span>{o.index + 1}/{o.total}</span>}
    </div>
  );

  const copyEl = (onDark: boolean, center = false): ReactElement => (
    <div style={{
      display: "flex", flexDirection: "column", gap: fs(26),
      alignItems: center ? "center" : "flex-start",
      textAlign: center ? "center" : "left",
    }}>
      {kicker ? (
        <div style={{
          padding: `${fs(10)}px ${fs(26)}px`, borderRadius: 999,
          border: `${fs(2)}px solid ${p.accent}`, color: p.accent,
          fontSize: fs(26), fontWeight: 700, letterSpacing: "0.14em",
          textTransform: "uppercase", display: "flex",
        }}>{kicker}</div>
      ) : null}
      <div style={{
        fontSize: fs(76), fontWeight: 800, lineHeight: 1.06, letterSpacing: "-0.025em",
        color: onDark ? "#ffffff" : p.fg, display: "flex",
      }}>{title}</div>
      {text ? (
        <div style={{
          fontSize: fs(34), lineHeight: 1.42, display: "flex",
          color: onDark ? "#ffffffd9" : `${p.fg}cc`,
        }}>{text}</div>
      ) : null}
    </div>
  );

  if (layout === "split" && o.photo) {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: p.bg, fontFamily: "sans-serif" }}>
        <div style={{ width: "100%", height: "52%", display: "flex", position: "relative", overflow: "hidden" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={o.photo} width={o.width} height={Math.round(o.height * 0.52)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }} alt="" />
          {badgeEl}
        </div>
        <div style={{
          flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: `${fs(56)}px ${fs(64)}px`,
        }}>
          {copyEl(false)}
          {footerEl}
        </div>
      </div>
    );
  }

  if (layout === "cta") {
    return (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "space-between",
        padding: `${fs(72)}px ${fs(64)}px`,
        background: `linear-gradient(150deg, ${p.bg} 0%, ${p.accent}26 100%)`,
        fontFamily: "sans-serif", color: p.fg, position: "relative",
      }}>
        <div style={{ position: "absolute", top: -fs(140), left: -fs(140), width: fs(420), height: fs(420), borderRadius: "50%", border: `${fs(2)}px solid ${p.accent}55`, display: "flex" }} />
        <div style={{ position: "absolute", bottom: -fs(180), right: -fs(160), width: fs(520), height: fs(520), borderRadius: "50%", background: `${p.accent}1f`, display: "flex" }} />
        {badgeEl}
        <div style={{ display: "flex", alignItems: "center", gap: fs(14), fontSize: fs(26), color: `${p.fg}cc` }}>
          <div style={{ width: fs(12), height: fs(12), borderRadius: "50%", background: p.accent }} />
          <span style={{ fontWeight: 600 }}>{biz}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: fs(26), maxWidth: "88%" }}>
          {kicker ? (
            <div style={{
              padding: `${fs(10)}px ${fs(26)}px`, borderRadius: 999,
              border: `${fs(2)}px solid ${p.accent}`, color: p.accent,
              fontSize: fs(26), fontWeight: 700, letterSpacing: "0.14em",
              textTransform: "uppercase", display: "flex",
            }}>{kicker}</div>
          ) : null}
          <div style={{
            fontSize: fs(80), fontWeight: 800, lineHeight: 1.06, letterSpacing: "-0.025em",
            textAlign: "center", display: "flex",
          }}>{title}</div>
          {text ? <div style={{ fontSize: fs(34), lineHeight: 1.42, color: `${p.fg}cc`, textAlign: "center", display: "flex" }}>{text}</div> : null}
          <div style={{ width: fs(120), height: fs(6), borderRadius: 999, background: p.accent, display: "flex" }} />
        </div>
        {footerEl}
      </div>
    );
  }

  // "hero" (foto em tela cheia + gradiente) e "minimal" (sem foto, fundo
  // da paleta com anéis de acento) dividem a mesma estrutura de copy.
  const bg = layout === "hero" && o.photo ? "#0d0a14" : p.bg;
  const base: CSSProperties = {
    width: "100%", height: "100%", display: "flex", flexDirection: "column",
    justifyContent: "space-between", padding: `${fs(64)}px`,
    background: bg, fontFamily: "sans-serif", color: "#ffffff",
    position: "relative",
  };
  return (
    <div style={base}>
      {layout === "hero" && o.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={o.photo} width={o.width} height={o.height}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} alt="" />
      ) : null}
      <div style={{
        position: "absolute", inset: 0, display: "flex",
        background: layout === "hero" && o.photo
          ? "linear-gradient(180deg, rgba(10,7,18,0.55) 0%, rgba(10,7,18,0.25) 38%, rgba(10,7,18,0.88) 100%)"
          : `linear-gradient(150deg, ${p.bg} 0%, ${p.accent}21 100%)`,
      }} />
      {layout === "minimal" && <>
        <div style={{ position: "absolute", top: -fs(160), right: -fs(140), width: fs(460), height: fs(460), borderRadius: "50%", border: `${fs(2)}px solid ${p.accent}55`, display: "flex" }} />
        <div style={{ position: "absolute", top: -fs(60), right: -fs(40), width: fs(280), height: fs(280), borderRadius: "50%", background: `${p.accent}1f`, display: "flex" }} />
      </>}
      {badgeEl}
      <div style={{ position: "relative", display: "flex" }}>{footerEl}</div>
      <div style={{ position: "relative", display: "flex", maxWidth: "92%" }}>
        {copyEl(true)}
      </div>
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: fs(16) }}>
        <div style={{ width: fs(64), height: fs(6), borderRadius: 999, background: p.accent, display: "flex" }} />
      </div>
    </div>
  );
}
