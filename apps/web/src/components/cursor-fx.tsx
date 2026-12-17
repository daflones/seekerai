"use client";

// Cursor de marca — a "lupa" do logo SeekerAI (anel violeta + ponto
// cyan + cabo) segue o mouse. O cursor nativo some via CSS quando o
// FX está ativo. Desativa em toque/reduced-motion/pointer grosso.
import { useEffect, useRef } from "react";

const INTERACTIVE = "a,button,summary,[role=button],input,select,textarea,label,option,details,[data-cursor]";
const TEXTUAL = "input[type=text],input[type=email],input[type=password],input[type=search],input[type=tel],input[type=url],input[type=number],textarea,[contenteditable=true]";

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
    root.classList.add("cursor-fx");

    let tx = innerWidth / 2, ty = innerHeight / 2;   // alvo (mouse)
    let rx = tx, ry = ty;                             // anel com inércia
    let raf = 0, seen = false;
    let mode: "default" | "link" | "text" = "default";

    const onMove = (e: MouseEvent) => {
      tx = e.clientX; ty = e.clientY;
      if (!seen) { seen = true; rx = tx; ry = ty; }
      const el = e.target instanceof Element ? e.target : null;
      mode = el?.closest(TEXTUAL) ? "text" : el?.closest(INTERACTIVE) ? "link" : "default";
      root.dataset.cursorMode = mode;
      // no modo texto, a barra acompanha o ponto exato
      if (mode === "text") {
        beam.style.transform = `translate(${tx}px,${ty}px)`;
      }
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

    addEventListener("mousemove", onMove, { passive: true });
    addEventListener("mousedown", onDown);
    addEventListener("mouseup", onUp);
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("mouseenter", onEnter);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("mousemove", onMove);
      removeEventListener("mousedown", onDown);
      removeEventListener("mouseup", onUp);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("mouseenter", onEnter);
      root.classList.remove("cursor-fx");
      delete root.dataset.cursorMode;
    };
  }, []);

  return <>
    <div ref={ringRef} className="fx-cursor-ring" aria-hidden="true"><i /><b /></div>
    <div ref={dotRef} className="fx-cursor-dot" aria-hidden="true" />
    <div ref={beamRef} className="fx-cursor-beam" aria-hidden="true" />
  </>;
}
