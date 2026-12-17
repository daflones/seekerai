"use client";

// Splash do app — aparece 1x por sessão (aba) na entrada do /app.
// A barra de progresso acompanha o carregamento REAL (window.load)
// com teto de ~2.5s — nunca atrasa o app artificialmente. Some com
// fade-out + leve escala e não volta nas navegações internas.
import { useEffect, useRef, useState } from "react";

const FLAG = "sk:splash-v1";

export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(FLAG)) return;
    sessionStorage.setItem(FLAG, "1");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setVisible(true);

    const t0 = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setLeaving(true);
      window.setTimeout(() => setVisible(false), 640);
    };
    const fill = () => {
      const el = barRef.current;
      if (el) el.style.transform = "scaleX(1)";
      window.setTimeout(finish, 240);
    };
    // 90% guiado pelo tempo; 100% só quando a página termina de
    // carregar de verdade (ou passa do teto — nunca trava a entrada).
    const onReady = () => {
      const wait = Math.max(0, 850 - (performance.now() - t0));
      window.setTimeout(fill, wait);
    };
    let raf = 0;
    const tick = () => {
      const el = barRef.current;
      const elapsed = performance.now() - t0;
      if (el && !done) el.style.transform = `scaleX(${Math.min(0.9, elapsed / 1100)})`;
      if (elapsed > 2600) finish();
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    if (document.readyState === "complete") onReady();
    else window.addEventListener("load", onReady, { once: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("load", onReady);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`seeker-splash${leaving ? " is-out" : ""}`} aria-hidden="true">
      <div className="splash-glow" />
      <div className="splash-core">
        <svg className="splash-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle className="splash-ring" cx="27" cy="27" r="17" />
          <path className="splash-handle" d="M39.5 39.5 54 54" />
          <circle className="splash-dot" cx="27" cy="27" r="4.5" />
        </svg>
        <div className="splash-name" aria-hidden="true">
          {"SEEKERAI".split("").map((c, i) => (
            <span key={i} style={{ animationDelay: `${320 + i * 55}ms` }}>{c}</span>
          ))}
        </div>
        <div className="splash-bar" role="presentation">
          <div ref={barRef} className="splash-bar-fill" />
        </div>
      </div>
    </div>
  );
}
