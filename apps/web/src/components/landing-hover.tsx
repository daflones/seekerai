"use client";

import { useEffect, useRef } from "react";

const surfaces = ".plan-card, .lp-bento-card, .lp-journey-panel, .lp-copilot-window, .lp-custom-cards article, .lp-kit-workbench, .lp-hero-visual";

/** One delegated listener; pointer movement never renders the React tree. */
export function LandingHover() {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".landing-v2");
    if (!root) return;
    const finePointer = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Animate on entry, never hide server-rendered content while waiting for JS.
    const targets = root.querySelectorAll<HTMLElement>([
      ".lp-heading", ".lp-journey-steps button", ".lp-journey-panel", ".lp-niche-device",
      ".lp-copilot-window", ".lp-copilot-prompts button", ".lp-bento-card", ".lp-kit-workbench",
      ".section-heading", ".plan-card", ".faq-list details", ".final-cta .container",
    ].join(","));
    const entrances = new Set<Animation>();
    const observer = "IntersectionObserver" in window && typeof Element.prototype.animate === "function"
      ? new IntersectionObserver(entries => {
          let order = 0;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer?.unobserve(entry.target);
            if (reducedMotion.matches || entry.target.matches(":focus-within")) continue;
            const rect = entry.boundingClientRect;
            const compact = window.innerWidth < 720;
            const side = rect.left + rect.width / 2 > window.innerWidth / 2 + 8 ? 1 : -1;
            const distance = side * (compact ? 16 : 36);
            const animation = entry.target.animate([
              { opacity: 0, translate: `${distance}px 18px`, filter: compact ? "none" : "blur(4px)" },
              { opacity: 1, translate: "0 0", filter: "none" },
            ], { duration: compact ? 420 : 610, delay: Math.min(order++, 3) * 66, easing: "cubic-bezier(.19,1,.32,1)", fill: "backwards" });
            entrances.add(animation);
            animation.onfinish = animation.oncancel = () => { entrances.delete(animation); };
          }
        }, { rootMargin: "0px 0px -4% 0px" }) : null;
    targets.forEach(node => {
      if (node.getBoundingClientRect().top >= window.innerHeight) observer?.observe(node);
    });
    function finish() {
      entrances.forEach(animation => animation.cancel());
      entrances.clear();
    }
    reducedMotion.addEventListener("change", finish);
    root.addEventListener("focusin", finish);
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
      observer?.disconnect();
      finish();
      reducedMotion.removeEventListener("change", finish);
      root.removeEventListener("focusin", finish);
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
