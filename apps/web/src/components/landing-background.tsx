"use client";

import { useEffect, useRef, useState } from "react";

/** Decorative CSS layers: no canvas, WebGL context, pointer tracking or RAF loop. */
export function LandingBackground() {
  const ref = useRef<HTMLDivElement>(null);
  const [sleeping, setSleeping] = useState(false);

  useEffect(() => {
    let inView = true;
    const sync = () => setSleeping(document.hidden || !inView);
    const root = ref.current?.closest(".landing-v2");
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    if (root) observer?.observe(root);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      observer?.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className="lp-ambient" aria-hidden="true">
      <div className="lp-ambient-viewport" data-paused={sleeping ? "" : undefined}>
        <div className="lp-ambient-wash" />
        <div className="lp-ambient-orbits" />
        <div className="lp-ambient-grain" />
      </div>
    </div>
  );
}
