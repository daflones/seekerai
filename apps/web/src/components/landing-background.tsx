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
        <svg className="lp-ambient-waves" viewBox="0 0 1500 700" preserveAspectRatio="xMidYMid slice" fill="none" focusable="false">
          {Array.from({ length: 15 }, (_, i) => <path key={i}
            d={`M-80 ${525 + 9*i} C 430 ${590 - 17*i}, 640 ${160 - 21*i}, 985 ${318 - 7*i} S 1440 ${430 + i*12}, 1660 ${16 + 16*i}`}
            stroke="currentColor" strokeWidth=".85" opacity={1 - i / 22} />)}
        </svg>
        <div className="lp-ambient-grain" />
      </div>
    </div>
  );
}
