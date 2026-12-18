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
// Padrão pra todo usuário novo: seta azul no tamanho máximo do slider.
export const DEFAULT_PREFS: CursorPrefs = { style: "arrow", color: "#7dd3fc", scale: 2.5 };
const SCALE_MIN = 0.5, SCALE_MAX = 2.5;

export function readCursorPrefs(): CursorPrefs {
  try {
    const raw = localStorage.getItem(CURSOR_KEY);
    if (!raw) return DEFAULT_PREFS;
    const d = JSON.parse(raw) as Partial<CursorPrefs>;
    return {
      style: (CURSOR_STYLES as readonly string[]).includes(d.style ?? "") ? d.style as CursorStyle : DEFAULT_PREFS.style,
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
    // Site de cliente (/site/<slug>, domínio próprio ou subdomínio): o
    // cursor é da marca do estabelecimento, nunca o do app SeekerAI.
    if (location.pathname.startsWith("/site/") || document.querySelector(".bbeauty, .bshop, .tw")) return;
    const fine = window.matchMedia("(pointer:fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    if (!fine || reduced) return;

    const dot = dotRef.current!, ring = ringRef.current!, beam = beamRef.current!;
    const root = document.documentElement;
    applyPrefs(readCursorPrefs());

    let tx = innerWidth / 2, ty = innerHeight / 2;   // alvo (mouse)
    let rx = tx, ry = ty;                             // anel com inércia
    let raf = 0, seen = false;

    const at = (x: number, y: number, el: Element | null) => {
      tx = x; ty = y;
      if (!seen) { seen = true; rx = tx; ry = ty; }
      const mode = el?.closest(TEXTUAL) ? "text" : el?.closest(INTERACTIVE) ? "link" : "default";
      root.dataset.cursorMode = mode;
      if (mode === "text") beam.style.transform = `translate(${tx}px,${ty}px)`;
    };
    const onMove = (e: MouseEvent) => at(e.clientX, e.clientY, e.target instanceof Element ? e.target : null);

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

    // HTML5 drag & drop (blocos do editor, cards do kanban): mousemove e
    // pointermove PARAM de disparar durante o arrasto — sem dragover o
    // cursor congela no ponto inicial e vira "fantasma". DragEvent herda
    // MouseEvent; a inércia do anel é zerada pra não arrastar atrás.
    const onDragMove = (e: DragEvent) => {
      if (!e.clientX && !e.clientY) return; // dragend dropa coordenadas
      at(e.clientX, e.clientY, e.target instanceof Element ? e.target : null);
      rx = tx; ry = ty;
    };

    // Mouse/drag dentro de iframes same-origin (canvas do editor, preview
    // do site): os eventos não sobem pro document pai — escuta dentro do
    // document do iframe e converte pro viewport do pai via bounding rect.
    const iframeCleanups = new Map<HTMLIFrameElement, () => void>();
    const attachIframe = (frame: HTMLIFrameElement) => {
      if (iframeCleanups.has(frame)) return;
      let docOff = () => {};
      iframeCleanups.set(frame, () => { docOff(); frame.removeEventListener("load", wire); });
      const wire = () => {
        const doc = frame.contentDocument;
        if (!doc) return;
        docOff();
        const rel = (e: Event) => {
          const me = e as MouseEvent;
          if (e instanceof DragEvent && !me.clientX && !me.clientY) return;
          const r = frame.getBoundingClientRect();
          const el = me.target instanceof Element ? me.target : null;
          const snap = e instanceof DragEvent;
          at(r.left + me.clientX, r.top + me.clientY, el);
          if (snap) { rx = tx; ry = ty; }
        };
        doc.addEventListener("mousemove", rel, { passive: true });
        doc.addEventListener("pointermove", rel, { passive: true });
        doc.addEventListener("dragover", rel, { passive: true });
        docOff = () => {
          doc.removeEventListener("mousemove", rel);
          doc.removeEventListener("pointermove", rel);
          doc.removeEventListener("dragover", rel);
        };
      };
      wire();
      frame.addEventListener("load", wire);
    };
    document.querySelectorAll("iframe").forEach(attachIframe);
    const iframeWatch = new MutationObserver((recs) => {
      for (const rec of recs) for (const node of rec.addedNodes) {
        if (node instanceof HTMLIFrameElement) attachIframe(node);
        else if (node instanceof Element) node.querySelectorAll("iframe").forEach(attachIframe);
      }
    });
    iframeWatch.observe(document.body, { childList: true, subtree: true });

    addEventListener("mousemove", onMove, { passive: true });
    addEventListener("pointermove", onMove as unknown as (e: PointerEvent) => void, { passive: true });
    addEventListener("dragover", onDragMove, { passive: true });
    addEventListener("dragenter", onDragMove, { passive: true });
    addEventListener("drop", onDragMove, { passive: true });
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
      removeEventListener("dragover", onDragMove);
      removeEventListener("dragenter", onDragMove);
      removeEventListener("drop", onDragMove);
      iframeWatch.disconnect();
      for (const un of iframeCleanups.values()) un();
      iframeCleanups.clear();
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
