"use client";

import { useRef, useState } from "react";
import { Expand, Sparkles, X } from "lucide-react";
import type { Lang } from "@/lib/i18n/shared";
import { landingExamples } from "@/lib/i18n/landing-examples";

const posts = [
  { name: "Brasa Burger", file: "post-brasa-burger.webp" },
  { name: "Horizonte Barbearia", file: "post-horizonte-barbearia.webp" },
  { name: "Essenza Clínica", file: "post-essenza-clinica.webp" },
];

export function LandingPostGallery({ lang }: { lang: Lang }) {
  const labels = landingExamples[lang];
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = posts[selected];
  return <div className="lp-post-gallery">
    <div className="lp-post-fan" role="group" aria-label={labels.posts}>
      {posts.map((post, index) => <button type="button" key={post.file} className="lp-post-card" aria-label={`${labels.enlarge}: ${post.name}`} onClick={() => { setSelected(index); dialog.current?.showModal(); }}>
        {/* Static artwork is served directly, with dimensions and lazy loading. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/images/landing/${post.file}`} width={800} height={1000} alt={`${labels.niches[index]} · ${post.name}`} loading="lazy" decoding="async" />
        <span className="lp-post-enlarge"><Expand size={12} aria-hidden="true" />{labels.niches[index]}</span>
      </button>)}
    </div>
    <span className="lp-post-note"><Sparkles size={12} aria-hidden="true" />{labels.posts}</span>
    <dialog ref={dialog} className="lp-post-dialog" aria-label={`${labels.posts}: ${active.name}`} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="lp-post-dialog-body"><header><div><strong>{active.name}</strong><p>{labels.example}</p></div><button type="button" aria-label={labels.close} onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button></header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/images/landing/${active.file}`} width={800} height={1000} alt={`${labels.niches[selected]} · ${active.name}`} decoding="async" />
      </div>
    </dialog>
  </div>;
}
