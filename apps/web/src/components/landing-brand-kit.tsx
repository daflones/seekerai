"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Instagram, Palette, Sparkles } from "lucide-react";
import { landingPosts, landingPostSrc } from "@/lib/landing-posts";
import { brandKitCopy } from "@/lib/i18n/brand-kit-examples";
import type { Lang } from "@/lib/i18n/shared";

const palettes = [
  ["#30160F", "#CC410E", "#EF922F", "#FFE9BF"],
  ["#1B1919", "#93603C", "#D7A673", "#EFE5D8"],
  ["#630F21", "#AD5550", "#E8AD97", "#FDEBDD"],
];

// Editorial samples of the Studio flow. No Instagram API calls on the public page.
export function LandingBrandKit({ lang }: { lang: Lang }) {
  const [index, choose] = useState(0);
  const start = useRef<[number, number] | null>(null);
  const id = useId();
  const t = brandKitCopy[lang];
  const item = landingPosts[index];
  const art = landingPostSrc(lang, item.file);
  const colors = palettes[index];
  return <div className="lp-kit">
    <div className="lp-heading">
      <span className="eyebrow"><Instagram size={15} aria-hidden /> {t.label}</span>
      <h2>{t.title}</h2>
      <p>{t.body}</p>
      <div className="lp-kit-brands" role="group" aria-label={t.profiles}>
        {landingPosts.map((brand, i) => <button type="button" key={brand.file}
          aria-pressed={i === index} aria-controls={id} onClick={() => choose(i)}>
          <i style={{ background: palettes[i][2] }} />{brand.name}
        </button>)}
      </div>
      <p className="lp-kit-pitch"><Sparkles size={18} aria-hidden />{t.pitch}</p>
    </div>
    <div className="lp-kit-workbench" id={id} data-brand={index} aria-live="polite" aria-atomic="true"
      style={{ "--kit-tone": colors[1] } as CSSProperties}
      onTouchStart={e => { start.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={e => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current[0];
        const dy = e.changedTouches[0].clientY - start.current[1];
        start.current = null;
        if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.5)) choose((index + (dx < 0 ? 1 : -1) + landingPosts.length) % landingPosts.length);
      }}>
      <div className="lp-kit-track"><Instagram size={15} /> Instagram <ArrowRight size={13} /><span><Palette size={15} />Brand Kit</span><ArrowRight size={13} />{t.post}</div>
      <div className="lp-kit-stage" key={index}>
        <div className="lp-kit-sheet">
          <b>{item.name}</b>
          <div><small>{t.palette}</small><div className="lp-kit-swatches">{colors.map(color =>
            <span key={color} style={{ background: color }} title={color} />)}</div></div>
          <div><small>{t.type}</small><span className="lp-kit-lettering">Aa Bb Cc</span></div>
          <div><small>{t.voice}</small><strong>{t.tones[index]}</strong></div>
        </div>
        <div className="lp-kit-print">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art} loading="lazy" decoding="async" width="800" height="1000" alt={`${t.post} · ${item.name}`} />
          <span aria-hidden="true"><Sparkles size={17} /></span>
        </div>
      </div>
    </div>
  </div>;
}
