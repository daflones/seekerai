"use client";

/* eslint-disable @next/next/no-img-element -- Published studio artwork, shown in its original aspect ratio. */
import { useRef, useState } from "react";
import type { Lang } from "@/lib/i18n/shared";
import { brandKitCopy } from "@/lib/i18n/brand-kit-examples";
import { ART_NATY_SLUG, landingFeatureHref } from "@/lib/landing-feature-preview";

const labels = {
  pt: ["Do Instagram à proposta.", "Perfil", "Proposta", "Exemplo ilustrativo", "Site + posts mensais", "Portfólio e agendamento", "Calendário de conteúdo", "Ver site", "A leveza do traço fino.", "Conheça o estilo", "Delicado e autoral"],
  en: ["From Instagram to a proposal.", "Profile", "Proposal", "Illustrative example", "Website + monthly posts", "Portfolio and booking", "Content calendar", "View site", "The lightness of fine lines.", "Explore the style", "Delicate and original"],
  es: ["De Instagram a la propuesta.", "Perfil", "Propuesta", "Ejemplo ilustrativo", "Web + posts mensuales", "Portafolio y reservas", "Calendario editorial", "Ver web", "La sutileza del trazo fino.", "Conoce el estilo", "Delicado y original"],
  fr: ["Du profil Instagram au devis.", "Profil", "Offre", "Exemple illustratif", "Site + posts mensuels", "Portfolio et réservation", "Calendrier éditorial", "Voir le site", "La légèreté du trait fin.", "Voir le style", "Délicat et original"],
  de: ["Von Instagram zum Angebot.", "Profil", "Angebot", "Beispiel", "Website + Beiträge", "Portfolio und Buchung", "Redaktionsplan", "Zur Website", "Die Leichtigkeit feiner Linien.", "Stil entdecken", "Fein und originell"],
  it: ["Da Instagram alla proposta.", "Profilo", "Proposta", "Esempio illustrativo", "Sito + post mensili", "Portfolio e prenotazioni", "Piano editoriale", "Vedi il sito", "La leggerezza del tratto fine.", "Scopri lo stile", "Delicato e originale"],
};
const palette = ["#241B21", "#89576D", "#D39FB7", "#F8F4EE"];

export function StudioDemo({ lang }: { lang: Lang }) {
  const [step, select] = useState(0);
  const swipe = useRef<[number, number] | null>(null);
  const [title, profile, offer, example, bundle, portfolio, calendar, view, headline, style, tone] = labels[lang];
  const kit = brandKitCopy[lang];
  const steps = [profile, "Brand Kit", offer];
  const descriptions = lang === "pt" ? [
    "As publicações mostram as cores, os traços e o jeito de falar do estúdio. Veja como esses sinais viram escolhas de design.",
    "O rosa das artes vira destaque. O papel claro inspira o fundo. Uma serifada delicada remete ao traço fino da Naty. Você pode revisar cada escolha.",
    "Crie o site em segundos. Na proposta, inclua posts sobre os estilos da Naty e as datas disponíveis. O cliente vê o que vai receber todo mês e você pode aumentar o valor do contrato.",
  ] : [kit.body, kit.palette + " · " + kit.type + " · " + kit.voice + " — " + tone, kit.pitch];
  const photos = [1, 2, 3].map(i =>
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-assets/${ART_NATY_SLUG}/real-${i}.jpg`);
  return <div className="lp-kit naty-demo">
    <div className="lp-heading">
      <span className="eyebrow">@art_naty · {example}</span>
      <h2>{title}</h2>
      <div className="lp-kit-brands" role="group" aria-label={title}>
        {steps.map((name, i) => <button type="button" key={name} aria-pressed={step === i} onClick={() => select(i)}>0{i+1}　{name}</button>)}
      </div>
      <p aria-live="polite">{descriptions[step]}</p>
      <button className="next-demo" type="button" onClick={() => select((step+1)%3)}>
        {lang === "pt" ? ["Ver identidade sugerida", "Ver proposta", "Rever o perfil"][step] : steps[(step+1)%3]}　→
      </button>
    </div>
    <div className="lp-kit-workbench studio-demo"
      onTouchStart={e => { swipe.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
      onTouchCancel={() => { swipe.current = null; }}
      onTouchEnd={e => {
        if (!swipe.current) return;
        const dx = e.changedTouches[0].clientX - swipe.current[0], dy = e.changedTouches[0].clientY - swipe.current[1];
        if (Math.abs(dx) > Math.max(40, 1.5*Math.abs(dy))) select((step+(dx<0 ? 1 : 2))%3);
        swipe.current = null;
      }}>
      <div className="case-label"><strong>Art Naty</strong><span>{example}</span></div>
      <div key={step} className="demo-scene">
        {step === 0 && <div className="photos">{photos.map((src,i) =>
          <img key={src} src={src} alt={`Art Naty · ${kit.post} ${i+1}`} width={1080} height={1350} loading="lazy" />)}</div>}
        {step === 1 && <div className="swatch-demo"><img src={photos[1]} alt="Art Naty" width={1080} height={1350} loading="lazy"/><div>
          <small>{kit.palette}</small><div>{palette.map(c => <i key={c} style={{ background:c }} title={c}/>)}</div>
          <em>Aa Bb Cc</em><small>{tone}</small>
        </div></div>}
        {step === 2 && <div className="case-final">
          <div><strong>{bundle}</strong><p>{portfolio}</p><p>{calendar}</p><a href={landingFeatureHref(ART_NATY_SLUG,lang)} target="_blank" rel="noopener noreferrer">{view} ↗</a></div>
          <div><small>ART NATY　 /　 RIO</small><em>{headline}</em><span>{style}　↗</span></div>
        </div>}
      </div>
      <div className="case-label"><span>{steps[step]}</span><strong>0{step+1} / 03</strong></div>
    </div>
  </div>;
}
