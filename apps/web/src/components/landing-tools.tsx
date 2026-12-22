import { Bookmark, Check, CheckCheck, Globe, MessageCircle, Sparkles } from "lucide-react";
import type { LandingMessages } from "@/lib/i18n/landing-messages";
import type { OvBag } from "./landing-experience";
import { ovProps, ovText } from "@/lib/landing-overrides";
import { BentoCard, BentoGrid } from "./landing-bento";
import { LandingFeatureSite } from "./landing-feature-site";
import type { ShowcaseSite } from "@/lib/landing-content";
import { ART_NATY_SLUG } from "@/lib/landing-feature-preview";
import { StudioDemo } from "./studio-demo";
import { LandingBrandKit } from "./landing-brand-kit";
import { LandingPostGallery } from "./landing-post-gallery";
import { landingExamples, landingExamplesFor } from "@/lib/i18n/landing-examples";
import type { Lang } from "@/lib/i18n/shared";

function ToolVisual({ index, lang, region, site, t }: { index: number; lang: Lang; region: string; site: ShowcaseSite | null; t: LandingMessages }) {
  const labels = landingExamplesFor(lang, region);
  const business = site?.name.split(" | ")[0] ?? "Horizonte Barbearia";
  if (index === 0) return site
    ? <LandingFeatureSite site={site} lang={lang} publishedLabel={t.gallery.live} openLabel={t.gallery.open} />
    : <div className="lp-feature-site-empty"><Globe size={26} aria-hidden="true" /><p>{t.gallery.description}</p><a href="#sites-reais">{t.gallery.preview}</a></div>;
  if (index === 1) return <div className="lp-example-chat">
    <div className="lp-example-contact"><span className="lp-example-avatar" aria-hidden="true">{business.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}</span><div><strong>{business}</strong>{site ? <a href={`/site/${site.slug}#contato`} target="_blank" rel="noopener noreferrer">{labels.contact}</a> : <small>contato@horizonte.example</small>}</div></div>
    <p className="lp-example-outgoing">{labels.outgoing.replaceAll("Horizonte", business)}<CheckCheck size={13} aria-hidden="true" /></p>
    <p className="lp-example-incoming">{labels.incoming}</p>
    <span className="lp-example-caption">{labels.draft} · {labels.example}</span>
  </div>;
  if (index === 2) return <div className="lp-example-crm">
    <div className="lp-example-crm-heading"><Bookmark size={14} aria-hidden="true" /><strong>{labels.pipeline}</strong></div>
    <div className="lp-deal-suggestion"><span><Sparkles size={12} aria-hidden="true" />{labels.copilot}</span><p>{labels.closingMessage}</p></div>
    <div className="lp-deal-reply"><span><MessageCircle size={12} aria-hidden="true" />{labels.clientReply}</span><p>“{labels.agreement}”</p></div>
    <div className="lp-deal-record"><span className="lp-example-won"><Check size={12} aria-hidden="true" />{labels.proposalClosed}</span><strong>{business}</strong><p>{labels.service}</p></div>
    <span className="lp-example-caption">{labels.simulation}</span>
  </div>;
  return <LandingPostGallery lang={lang} />;
}

export function LandingTools({ t, ov, lang, region, builder, heroSite, exampleSite = null }: { t: LandingMessages; region: string; heroSite?: ShowcaseSite | null; exampleSite?: ShowcaseSite | null } & OvBag) {
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fallback: string) => ovText(ov, lid, lang, fallback);
  const icons = [Globe, MessageCircle, Bookmark, Sparkles];
  return <section id="recursos" className="lp-section lp-tools-section" {...P("sec:tools")}><div className="container">
    <div className="lp-heading"><span className="eyebrow" {...P("tools.kicker")}>{T("tools.kicker", t.tools.kicker)}</span><h2 {...P("tools.title")}>{T("tools.title", t.tools.title)}</h2></div>
    <BentoGrid>{t.tools.items.map(([title, description], index) => <BentoCard key={index} className={`lp-bento-tool-${index}`} Icon={icons[index]} background={<ToolVisual index={index} lang={lang} region={region} site={exampleSite} t={t} />} name={<span {...P(`tools.card${index}.title`)}>{T(`tools.card${index}.title`, title)}</span>} description={<span {...P(`tools.card${index}.desc`)}>{T(`tools.card${index}.desc`, description)}</span>} />)}</BentoGrid>
    <p className="lp-examples-note">{landingExamples[lang].sampleNote}</p>
    {heroSite?.slug === ART_NATY_SLUG && <StudioDemo lang={lang} />}
    <LandingBrandKit lang={lang} />
    <p className="lp-small-note" {...P("tools.note")}>{T("tools.note", t.tools.note)}</p>
  </div></section>;
}
