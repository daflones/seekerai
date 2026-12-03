"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Globe } from "lucide-react";
import { DONA_FULO_SLUG, landingFeatureHref } from "@/lib/landing-feature-preview";
import type { Lang } from "@/lib/i18n/shared";
import type { ShowcaseSite } from "@/lib/landing-content";

// Keep the published site's actual design and media in a desktop-sized viewport.
// Scale the frame, not its contents; the card remains responsive at every width.
export function LandingFeatureSite({ site, publishedLabel, openLabel, lang }: {
  site: ShowcaseSite;
  lang: Lang;
  publishedLabel: string;
  openLabel: string;
}) {
  const href = landingFeatureHref(site.slug, lang);
  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(.45);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1200));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className="lp-feature-site">
    <div className="lp-mini-bar" aria-hidden="true"><i /><i /><i /><span>seekerai · {publishedLabel}</span></div>
    <div className="lp-feature-site-viewport" ref={viewport}>
      {/* The curated preview is our React template, never customer-authored HTML.
          Its route rejects other template types before granting same-origin access. */}
      <iframe key={href} src={href} title={`${publishedLabel}: ${site.name}`} loading="lazy" sandbox={site.slug === DONA_FULO_SLUG ? "allow-scripts allow-same-origin" : "allow-scripts"} referrerPolicy="no-referrer" tabIndex={0} style={{ transform: `scale(${scale})` }} />
      <a className="lp-feature-site-open" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${openLabel}: ${site.name}`}><span><Globe size={13} aria-hidden="true" />{openLabel}<ArrowUpRight size={14} aria-hidden="true" /></span></a>
    </div>
    <div className="lp-feature-site-caption"><span>{site.name}</span><ArrowUpRight size={13} aria-hidden="true" /></div>
  </div>;
}
