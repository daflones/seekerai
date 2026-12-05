"use client";

import { useEffect, useRef } from "react";

const surfaces = ".plan-card, .lp-bento-card, .lp-journey-panel, .lp-copilot-window, .lp-custom-cards article";

/** One delegated listener; pointer movement never renders the React tree. */
export function LandingHover() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".landing-v2");
    if (!root) return;
    const finePointer = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active: HTMLElement | null = null;
    let frame = 0;
    let x = 0;
    let y = 0;

    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      active?.removeAttribute("data-lp-lit");
      active?.style.removeProperty("--lp-pointer-x");
      active?.style.removeProperty("--lp-pointer-y");
      active = null;
    };
    const paint = () => {
      frame = 0;
      if (!active?.isConnected) { clear(); return; }
      const box = active.getBoundingClientRect();
      active.style.setProperty("--lp-pointer-x", `${x - box.left}px`);
      active.style.setProperty("--lp-pointer-y", `${y - box.top}px`);
      active.setAttribute("data-lp-lit", "");
    };
    const move = (event: PointerEvent) => {
      if (!finePointer.matches || reducedMotion.matches || event.pointerType === "touch") return;
      const next = event.target instanceof Element ? event.target.closest<HTMLElement>(surfaces) : null;
      if (next !== active) clear();
      if (!next || !root.contains(next)) return;
      active = next;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const out = (event: PointerEvent) => {
      if (active && (!(event.relatedTarget instanceof Node) || !active.contains(event.relatedTarget))) clear();
    };

    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerout", out, { passive: true });
    root.addEventListener("pointercancel", clear);
    window.addEventListener("scroll", clear, { capture: true, passive: true });
    window.addEventListener("blur", clear);
    finePointer.addEventListener("change", clear);
    reducedMotion.addEventListener("change", clear);
    return () => {
      clear();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerout", out);
      root.removeEventListener("pointercancel", clear);
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("blur", clear);
      finePointer.removeEventListener("change", clear);
      reducedMotion.removeEventListener("change", clear);
    };
  }, []);

  return <span ref={marker} hidden aria-hidden="true" />;
}
