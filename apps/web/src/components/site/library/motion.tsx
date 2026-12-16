"use client";

/* Primitivos de motion da biblioteca de elementos.
   Estratégia: entrada/reveal via CSS puro (view-timeline — funciona até
   no doc estático do editor); interações de ponteiro via listeners
   diretos no DOM (leves, sem estado React por frame) com fallback
   silencioso quando reduced-motion. */

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useMountedReducedMotion } from "../primitives";

/* Tilt 3D + glare seguindo o cursor — o card "levanta" na direção do
   ponteiro e um brilho radial acompanha. Usado em produtos/vitrines,
   cards de review e equipe. `max` = graus máximos de rotação. */
export function TiltCard({ children, className = "", max = 9, glare = true }: {
  children: ReactNode; className?: string; max?: number; glare?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMountedReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (!fine) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--tilt-x", `${((0.5 - py) * max).toFixed(2)}deg`);
        el.style.setProperty("--tilt-y", `${((px - 0.5) * max).toFixed(2)}deg`);
        el.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
        el.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      el.style.setProperty("--tilt-x", "0deg");
      el.style.setProperty("--tilt-y", "0deg");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max, reduced]);
  return (
    <div ref={ref} className={`el-tilt${glare ? " el-tilt-glare" : ""} ${className}`}>
      {children}
    </div>
  );
}

/* Parallax de ponteiro dentro de um container: filhos com
   data-depth="0..1" deslizam em profundidades diferentes — efeito
   "zero-gravity" pra hero orbit e showcases. */
export function PointerParallax({ children, className = "", strength = 26 }: {
  children: ReactNode; className?: string; strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMountedReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const layers = Array.from(el.querySelectorAll<HTMLElement>("[data-depth]"));
    if (!layers.length) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const l of layers) {
          const d = parseFloat(l.dataset.depth ?? "0.3");
          l.style.transform = `translate3d(${(-px * strength * d).toFixed(1)}px, ${(-py * strength * d).toFixed(1)}px, 0)`;
        }
      });
    };
    el.addEventListener("pointermove", move);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      for (const l of layers) l.style.transform = "";
    };
  }, [strength, reduced]);
  return <div ref={ref} className={className}>{children}</div>;
}

/* Reveal ao entrar na viewport — IntersectionObserver mínimo que liga
   data-inview (o CSS anima; no doc estático tudo já aparece). */
export function InView({ children, className = "", once = true, delay = 0 }: {
  children: ReactNode; className?: string; once?: boolean; delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) { if (!once) el.removeAttribute("data-inview"); return; }
      el.setAttribute("data-inview", "");
      if (once) io.disconnect();
    }, { threshold: 0.18 });
    io.observe(el);
    return () => io.disconnect();
  }, [once]);
  const style: CSSProperties | undefined = delay ? { transitionDelay: `${delay}ms` } : undefined;
  return <div ref={ref} className={`el-reveal ${className}`} style={style}>{children}</div>;
}

/* Trilha de imagem flutuante que segue o cursor (padrão editorial —
   ref. ABVTEK): miniaturas das fotos reais surgem e desvanecem atrás
   do ponteiro dentro da seção. Máx ~7 sprites vivos. */
export function CursorTrail({ imgs, children, className = "" }: {
  imgs: string[]; children: ReactNode; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMountedReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || imgs.length < 2) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    let i = 0, last = 0, live = 0;
    const spawn = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 170 || live > 6) return;
      last = now; live++;
      const r = el.getBoundingClientRect();
      const s = document.createElement("img");
      s.src = imgs[i++ % imgs.length];
      s.className = "el-trail-img";
      s.style.left = `${e.clientX - r.left}px`;
      s.style.top = `${e.clientY - r.top}px`;
      s.alt = "";
      el.appendChild(s);
      s.addEventListener("animationend", () => { s.remove(); live--; }, { once: true });
    };
    el.addEventListener("pointermove", spawn);
    return () => el.removeEventListener("pointermove", spawn);
  }, [imgs, reduced]);
  return (
    <div ref={ref} className={`el-trail ${className}`}>
      {children}
    </div>
  );
}
