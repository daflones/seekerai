"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Bot, Brush, Check, CheckCheck, CircleCheck, Clock, Globe, Instagram, Link2, MapPin, MessageCircle, Monitor, MousePointer2, Scissors, Search, Sparkles, Sprout, Star, Store, Timer, UtensilsCrossed } from "lucide-react";
import type { LandingMessages } from "@/lib/i18n/landing-messages";
import { ART_NATY_SLUG, landingFeatureHref } from "@/lib/landing-feature-preview";
import type { NicheSite } from "@/lib/landing-server";
import { ovProps, ovText, type LandingOverrides } from "@/lib/landing-overrides";
import type { Lang } from "@/lib/i18n/shared";

type Niche = LandingMessages["sites"]["niches"][number];
const nicheIcons = [Scissors, Sprout, UtensilsCrossed, Brush];
const sourceIcons = [MapPin, Star, Instagram, Clock];
const stepIcons = [Search, Monitor, MessageCircle, Bot];

export type OvBag = { ov: LandingOverrides; lang: Lang; builder: boolean };

function SiteComposition({ niche, index = 0, compact = false, ov, lang, builder }: { niche: Niche; index?: number; compact?: boolean } & OvBag) {
  const Icon = nicheIcons[index];
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fb: string) => ovText(ov, lid, lang, fb);
  return <div className={`lp-site-composition lp-niche-${index}${compact ? " is-compact" : ""}`}>
    <div className="lp-site-nav"><strong><Icon size={16} /><span {...P("niches.mock.brand")}>{T("niches.mock.brand", niche.brand)}</span></strong><span>{niche.name} <ArrowUpRight size={12} /></span></div>
    <div className="lp-site-body">
      <div className="lp-site-copy"><span className="lp-site-kicker">{niche.name}</span><h3 {...P("niches.mock.headline")}>{T("niches.mock.headline", niche.headline)}</h3><p {...P("niches.mock.tagline")}>{T("niches.mock.tagline", niche.tagline)}</p><span className="lp-site-cta"><span {...P("niches.mock.cta")}>{T("niches.mock.cta", niche.cta)}</span><ArrowUpRight size={14} /></span></div>
      <div className="lp-site-art" aria-hidden="true"><div className="lp-art-arch" /><div className="lp-art-ring" /><Icon strokeWidth={.75} /><span>0{index + 1}</span></div>
    </div>
    <div className="lp-site-services">{niche.features.map((feature, i) => <div key={feature}><small>0{i + 1}</small><strong>{feature}</strong><ArrowUpRight size={14} /></div>)}</div>
    {!compact && <div className="lp-site-footer"><span>{niche.brand}</span><span>{niche.tagline}</span></div>}
  </div>;
}

function BrowserBar({ label }: { label: string }) {
  return <div className="lp-browser-bar"><span className="lp-browser-dots" aria-hidden="true"><i /><i /><i /></span><span><Globe size={12} />{label}</span><Monitor size={13} /></div>;
}

export function LandingHeroVisual({ t, site = null, ov, lang, builder }: { t: LandingMessages; site?: NicheSite } & OvBag) {
  const T = (lid: string, fb: string) => ovText(ov, lid, lang, fb);
  const portrait = site?.slug === ART_NATY_SLUG;
  return <div className="lp-hero-visual" data-studio={portrait || undefined}>
    <div className="lp-hero-halo" aria-hidden="true" />
    <div className="lp-hero-browser"><BrowserBar label={site ? `${t.gallery.live} · ${site.name}` : T("journey.example", t.exampleLabel)} />
      {site ? <div className="lp-hero-live">
        <iframe src={landingFeatureHref(site.slug, lang)} title={site.name} loading="eager" referrerPolicy="no-referrer" sandbox="allow-scripts" tabIndex={-1} />
        <a className="lp-frame-open" href={`/site/${site.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${t.gallery.open}: ${site.name}`}><span><MousePointer2 size={15} />{t.gallery.open}</span></a>
      </div> : <SiteComposition niche={t.sites.niches[0]} compact ov={ov} lang={lang} builder={builder} />}
    </div>
    {site ? <a className="lp-ready" href={`/site/${site.slug}`} target="_blank" rel="noopener noreferrer"><span><CircleCheck size={19} /></span><div><strong>{t.siteReady}</strong><small>{site.name}</small></div><ArrowUpRight size={16} /></a>
      : <div className="lp-ready"><span><CircleCheck size={19} /></span><div><strong>{t.siteReady}</strong><small>{t.linkReady}</small></div><Link2 size={16} /></div>}
    <div className="lp-hero-message"><span className="lp-message-icon"><MessageCircle size={19} /></span><div><small>{t.personalized}</small><p>{portrait ? t.studioMessage : site ? t.heroMessage.replace("{name}", site.name) : t.sites.niches[0].message}</p><span><CheckCheck size={15} /> SeekerAi</span></div></div>
  </div>;
}

export function LandingJourney({ t, ov, lang, builder }: { t: LandingMessages } & OvBag) {
  const [step, setStep] = useState(0);
  const reduced = useReducedMotion();
  const id = useId();
  const Icon = stepIcons[step];
  const current = t.flow.steps[step];
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fb: string) => ovText(ov, lid, lang, fb);
  return <section id="como-funciona" className="lp-section" {...P("sec:journey")}>
    <div className="container">
      <div className="lp-heading"><span className="eyebrow" {...P("journey.kicker")}>{T("journey.kicker", t.flow.kicker)}</span><h2 {...P("journey.title")}>{T("journey.title", t.flow.title)}</h2><p {...P("journey.desc")}>{T("journey.desc", t.flow.description)}</p></div>
      <div className="lp-journey-steps" role="group" aria-label={t.flow.title}>
        {t.flow.steps.map((item, i) => {
          const StepIcon = stepIcons[i];
          return <button type="button" key={item.title} id={`${id}-step-${i}`} aria-pressed={i === step} aria-controls={`${id}-panel`} onClick={() => setStep(i)}>
            <span className="lp-step-number">0{i + 1}</span><StepIcon size={20} /><strong {...P(`journey.step${i}.title`)}>{T(`journey.step${i}.title`, item.title)}</strong><small className="lp-step-time" {...P(`journey.step${i}.time`)}>{T(`journey.step${i}.time`, item.time)}</small><ArrowRight size={16} />
          </button>;
        })}
      </div>
      <div className="lp-journey-panel" id={`${id}-panel`} role="region" aria-labelledby={`${id}-step-${step}`}>
        <div className="lp-journey-copy"><span className="lp-big-icon"><Icon size={27} /></span><h3 {...P("journey.panel.title")}>{T("journey.panel.title", current.title)}</h3><p {...P("journey.panel.body")}>{T("journey.panel.body", current.body)}</p><strong><Check size={17} /><span {...P("journey.panel.detail")}>{T("journey.panel.detail", current.detail)}</span></strong><Link href="/comecar" className="text-link"><span {...P("journey.panel.cta")}>{T("journey.panel.cta", t.primaryCta)}</span><ArrowUpRight size={16} /></Link></div>
        <AnimatePresence initial={false} mode="wait">
          <motion.div key={step} className="lp-journey-scene" initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: reduced ? 1 : 0 }} transition={{ duration: reduced ? 0 : .18 }}>
            <span className="lp-example-label" {...P("journey.example")}>{T("journey.example", t.exampleLabel)}</span>
            {step === 0 && <div className="lp-lead-scene">
              <div className="lp-demo-search"><Search size={16} /><span>{t.sites.niches[0].name}</span><MapPin size={15} /></div>
              {t.sites.niches.map((niche, i) => <div className={`lp-demo-lead${i === 0 ? " is-selected" : ""}`} key={niche.brand}>
                <span>{niche.brand.slice(0, 2)}</span><div><strong>{niche.brand}</strong><small>{niche.name}</small></div><ArrowUpRight size={17} />
              </div>)}
            </div>}
            {step === 1 && <div className="lp-flow-site"><SiteComposition niche={t.sites.niches[0]} compact ov={ov} lang={lang} builder={builder} /><div className="lp-flow-confirm"><CircleCheck size={17} />{t.siteReady}</div></div>}
            {step === 2 && <div className="lp-outreach-scene"><span><Sparkles size={17} />{t.personalized}</span><p>{t.sites.niches[0].message}</p><div><Link2 size={16} />{t.linkReady}<ArrowUpRight size={15} /></div></div>}
            {step === 3 && <div className="lp-chat-scene"><div className="lp-chat-question">{t.copilot.examples[0].prompt}</div><div className="lp-chat-answer"><Bot size={21} /><p>{t.copilot.examples[0].answer}</p></div></div>}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="lp-journey-total"><Timer size={15} /><span {...P("journey.total")}>{T("journey.total", t.flow.total)}</span></div>
    </div>
  </section>;
}

export function LandingNiches({ t, real = [], ov, lang, builder }: { t: LandingMessages; real?: NicheSite[] } & OvBag) {
  const [selected, setSelected] = useState(0);
  const niche = t.sites.niches[selected];
  const liveSite = real[selected] ?? null;
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fb: string) => ovText(ov, lid, lang, fb);
  return <>
    <section id="sites-ia" className="lp-section lp-sites-section" {...P("sec:niches")}>
      <div className="container">
        <div className="lp-heading"><span className="eyebrow" {...P("niches.kicker")}>{T("niches.kicker", t.sites.kicker)}</span><h2 {...P("niches.title")}>{T("niches.title", t.sites.title)}</h2><p {...P("niches.desc")}>{T("niches.desc", t.sites.description)}</p></div>
        <div className="lp-sources"><strong><Sparkles size={15} />{T("niches.aiTitle", t.sites.aiTitle)}</strong>{t.sites.aiSources.map((source, i) => {
          const SourceIcon = sourceIcons[i] ?? Sparkles;
          return <span key={source} {...P(`niches.src${i}`)}><SourceIcon size={14} />{T(`niches.src${i}`, source)}</span>;
        })}</div>
        <div className="lp-niche-controls" role="group" aria-label={t.sites.select}>
          {t.sites.niches.map((item, i) => {
            const Icon = nicheIcons[i] ?? Store;
            return <button key={item.name} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}><Icon size={17} /><span {...P(`niches.ctrl${i}`)}>{T(`niches.ctrl${i}`, item.name)}</span></button>;
          })}
        </div>
        <div className="lp-niche-layout">
          <div className="lp-niche-device" key={selected}>
            {liveSite ? <>
              <div className="lp-niche-live lp-niche-transition">
                <iframe src={`/site/${liveSite.slug}`} title={liveSite.name} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts" tabIndex={-1} />
                <a className="lp-frame-open" href={`/site/${liveSite.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${t.gallery.open}: ${liveSite.name}`}><span><MousePointer2 size={15} />{t.gallery.open}</span></a>
              </div>
              <div className="lp-niche-device-caption"><Globe size={13} /><span>{t.gallery.live} · {liveSite.name}</span><a href={`/site/${liveSite.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${t.gallery.open}: ${liveSite.name}`}><ArrowUpRight size={14} /></a></div>
            </> : <div className="lp-niche-browser lp-niche-transition"><BrowserBar label={T("journey.example", t.exampleLabel)} /><SiteComposition niche={niche} index={selected} ov={ov} lang={lang} builder={builder} /></div>}
          </div>
          <div className="lp-niche-details"><span className="lp-big-icon"><Sparkles size={25} /></span><h3 {...P("niches.featuresTitle")}>{T("niches.featuresTitle", t.sites.features)}</h3><ul>{niche.features.map((feature, i) => <li key={feature}><CircleCheck size={17} /><span {...P(`niches.f${i}`)}>{T(`niches.f${i}`, feature)}</span></li>)}</ul><p {...P("niches.note")}>{T("niches.note", t.sites.note)}</p><Link href="/comecar" className="button button-primary"><span {...P("niches.cta")}>{T("niches.cta", t.primaryCta)}</span><ArrowUpRight size={16} /></Link></div>
        </div>
      </div>
    </section>
    <section id="abordagens" className="lp-section" {...P("sec:outreach")}>
      <div className="container lp-split">
        <div className="lp-heading"><span className="eyebrow" {...P("out.kicker")}>{T("out.kicker", t.outreach.kicker)}</span><h2 {...P("out.title")}>{T("out.title", t.outreach.title)}</h2><p {...P("out.desc")}>{T("out.desc", t.outreach.description)}</p><ul className="lp-benefits">{t.outreach.points.map((point, i) => <li key={point}><Check size={18} /><span {...P(`out.point${i}`)}>{T(`out.point${i}`, point)}</span></li>)}</ul></div>
        <div className="lp-message-comparison">
          <div className="lp-generic-message"><small {...P("out.genericLabel")}>{T("out.genericLabel", t.outreach.genericLabel)}</small><p {...P("out.generic")}>{T("out.generic", t.outreach.generic)}</p></div>
          <div className="lp-personal-message"><div className="lp-personal-head"><span><Sparkles size={17} />{T("out.personalLabel", t.outreach.personalLabel)}</span><span>{niche.name}</span></div><p>{niche.message}</p><div className="lp-message-attachment"><Globe size={22} /><div><strong>{niche.brand}</strong><small>{t.linkReady}</small></div><ArrowUpRight size={16} /></div></div>
          <p className="lp-small-note" {...P("out.note")}>{T("out.note", t.outreach.note)}</p>
        </div>
      </div>
    </section>
  </>;
}

export function LandingCopilot({ t, ov, lang, builder }: { t: LandingMessages } & OvBag) {
  const [selected, setSelected] = useState(0);
  const current = t.copilot.examples[selected];
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fb: string) => ovText(ov, lid, lang, fb);
  return <section id="copiloto" className="lp-section lp-copilot-section" {...P("sec:copilot")}>
    <div className="container lp-split">
      <div className="lp-heading"><span className="eyebrow" {...P("cop.kicker")}>{T("cop.kicker", t.copilot.kicker)}</span><h2 {...P("cop.title")}>{T("cop.title", t.copilot.title)}</h2><p {...P("cop.desc")}>{T("cop.desc", t.copilot.description)}</p>
        <div className="lp-copilot-prompts" role="group" aria-label={t.copilot.choose}>{t.copilot.examples.map((example, i) => <button key={example.prompt} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}><MessageCircle size={17} /><span {...P(`cop.prompt${i}`)}>{T(`cop.prompt${i}`, example.prompt)}</span><ArrowRight size={16} /></button>)}</div>
      </div>
      <div className="lp-copilot-window">
        <header><span className="lp-big-icon"><Bot size={25} /></span><div><strong {...P("cop.assistant")}>{T("cop.assistant", t.copilot.assistant)}</strong><small>{T("journey.example", t.exampleLabel)}</small></div><span className="status-dot" /></header>
        <div className="lp-copilot-context"><span {...P("cop.context")}>{T("cop.context", t.copilot.context)}</span><strong>{t.sites.niches[0].brand}</strong><small><Globe size={13} />{t.siteReady}</small></div>
        <div className="lp-copilot-conversation" aria-live="polite" aria-atomic="true"><div className="lp-chat-question">{current.prompt}</div><div className="lp-chat-answer"><Sparkles size={20} /><p>{current.answer}</p></div></div>
        <footer><MousePointer2 size={14} /><span {...P("cop.note")}>{T("cop.note", t.copilot.note)}</span></footer>
      </div>
    </div>
  </section>;
}
