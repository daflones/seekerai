"use client";

// Acento do hero com morph de texto (torph — letras compartilhadas
// deslizam, novas entram). Cicla as frases; com prefers-reduced-motion
// fica estático na primeira. `as="span"` mantém o markup do h1.
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { TextMorph } from "torph/react";

export function HeroAccentMorph({ phrases, interval = 3600 }: {
  phrases: string[];
  interval?: number;
}) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const count = phrases.length;
  useEffect(() => {
    if (reduced || count < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % count), interval);
    return () => clearInterval(t);
  }, [count, interval, reduced]);
  return <TextMorph as="span" ease={{ stiffness: 180, damping: 22 }}>
    {phrases[Math.min(i, count - 1)]}
  </TextMorph>;
}
