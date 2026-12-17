"use client";

// Cursor de marca personalizável — segue o mouse e substitui o nativo
// (que some via CSS quando o FX está ativo). Estilo/cor/tamanho vêm de
// localStorage["seeker-cursor"], aplicados via data-cursor-style +
// --cur-c1/--cur-scale no <html>. Limites duros: escala presa em
// [0.5, 2.5] — nunca some, nunca fica gigante. "native" desliga o FX.
import { useEffect, useRef } from "react";

const INTERACTIVE = "a,button,summary,[role=button],input,select,textarea,label,option,details,[data-cursor]";
const TEXTUAL = "input[type=text],input[type=email],input[type=password],input[type=search],input[type=tel],input[type=url],input[type=number],textarea,[contenteditable=true]";

export const CURSOR_STYLES = ["lupa", "arrow", "dot", "ring", "cross", "native"] as const;
export type CursorStyle = (typeof CURSOR_STYLES)[number];
export interface CursorPrefs { style: CursorStyle; color: string; scale: number; }
export const CURSOR_KEY = "seeker-cursor";
export const CURSOR_EVENT = "seeker:cursor";
export const DEFAULT_PREFS: CursorPrefs = { style: "lupa", color: "#70efdc", scale: 1 };
const SCALE_MIN = 0.5, SCALE_MAX = 2.5;

export function readCursorPrefs(): CursorPrefs {
  try {
    const raw = localStorage.getItem(CURSOR_KEY);
    if (!raw) return DEFAULT_PREFS;
    const d = JSON.parse(raw) as Partial<CursorPrefs>;
    return {
      style: (CURSOR_STYLES as readonly string[]).includes(d.style ?? "") ? d.style as CursorStyle : "lupa",
      color: /^#[0-9a-fA-F]{6}$/.test(d.color ?? "") ? d.color! : DEFAULT_PREFS.color,
      scale: Math.min(SCALE_MAX, Math.max(SCALE_MIN, Number(d.scale) || 1)),
    };
  } catch { return DEFAULT_PREFS; }
}

export function writeCursorPrefs(p: CursorPrefs) {
  try { localStorage.setItem(CURSOR_KEY, JSON.stringify(p)); } catch { /* quota */ }
  window.dispatchEvent(new CustomEvent(CURSOR_EVENT, { detail: p }));
}

function applyPrefs(p: CursorPrefs) {
  const root = document.documentElement;
  root.dataset.cursorStyle = p.style;
  root.style.setProperty("--cur-c1", p.color);
  root.style.setProperty("--cur-scale", String(p.scale));
  root.classList.toggle("cursor-fx", p.style !== "native");
}

export function CursorFX() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(pointer:fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    if (!fine || reduced) return;

    const dot = dotRef.current!, ring = ringRef.current!, beam = beamRef.current!;
    const root = document.documentElement;
    applyPrefs(readCursorPrefs());

    let tx = innerWidth / 2, ty = innerHeight / 2;   // alvo (mouse)
    let rx = tx, ry = ty;                             // anel com inércia
    let raf = 0, seen = false;

    const onMove = (e: MouseEvent) => {
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; rx = tx; ry = ty; }
      const el = e.target instanceof Element ? e.target : null;
      const mode = el?.closest(TEXTUAL) ? "text" : el?.closest(INTERACTIVE) ? "link" : "default";
      root.dataset.cursorMode = mode;
      if (mode === "text") beam.style.transform = `translate(${tx}px,${ty}px)`;
    };

    const tick = () => {
      rx += (tx - rx) * 0.18;
      ry += (ty - ry) * 0.18;
      dot.style.transform = `translate(${tx}px,${ty}px)`;
      ring.style.transform = `translate(${rx}px,${ry}px)`;
      raf = requestAnimationFrame(tick);
    };

    const onLeave = () => { root.dataset.cursorGone = "1"; };
    const onEnter = () => { delete root.dataset.cursorGone; };
    const onDown = () => { root.dataset.cursorPress = "1"; };
    const onUp = () => { delete root.dataset.cursorPress; };
    const onPrefs = (e: Event) => applyPrefs((e as CustomEvent<CursorPrefs>).detail ?? readCursorPrefs());

    // pointermove também: durante um drag com pointer capture + preventDefault
    // o navegador suprime os mousemove de compatibilidade — sem isso o cursor
    // congela no ponto onde o arrasto começou (kanban do onboarding).
    addEventListener("mousemove", onMove, { passive: true });
    addEventListener("pointermove", onMove as unknown as (e: PointerEvent) => void, { passive: true });
    addEventListener("mousedown", onDown);
    addEventListener("mouseup", onUp);
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("mouseenter", onEnter);
    window.addEventListener(CURSOR_EVENT, onPrefs);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("mousemove", onMove);
      removeEventListener("pointermove", onMove as unknown as (e: PointerEvent) => void);
      removeEventListener("mousedown", onDown);
      removeEventListener("mouseup", onUp);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("mouseenter", onEnter);
      window.removeEventListener(CURSOR_EVENT, onPrefs);
      root.classList.remove("cursor-fx");
      delete root.dataset.cursorMode;
      delete root.dataset.cursorStyle;
    };
  }, []);

  return <>
    <div ref={ringRef} className="fx-cursor-ring" aria-hidden="true"><i /></div>
    <div ref={dotRef} className="fx-cursor-dot" aria-hidden="true"><i /></div>
    <div ref={beamRef} className="fx-cursor-beam" aria-hidden="true"><i /></div>
  </>;
}
