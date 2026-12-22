import Link from "next/link";
import type { Metadata } from "next";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, Check, ChevronDown, Play, ShieldCheck, Timer } from "lucide-react";
import { Brand } from "@/components/brand";
import { Navigation } from "@/components/navigation";
import { Pricing } from "@/components/pricing";
import { ProductDemo } from "@/components/product-demo";
import { landingPlanCards, publicPlanCards } from "@/lib/plans/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { unstable_cache } from "next/cache";
import { formatPlanPrice } from "@/lib/plans/model";
import { formatMoney, planIntlCents } from "@/lib/i18n/shared";
import { getLocale, getTheme } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { verifiedSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { LandingCopilot, LandingHeroVisual, LandingJourney, LandingNiches } from "@/components/landing-experience";
import { HeroAccentMorph } from "@/components/hero-accent-morph";
import { LandingTools } from "@/components/landing-tools";
import { LandingShowcase, LandingVideo } from "@/components/landing-media";
import { LandingBuilderBridge } from "@/components/landing-builder-bridge";
import { LandingHover } from "@/components/landing-hover";
import { LandingBackground } from "@/components/landing-background";
import { getLandingMessages } from "@/lib/i18n/landing-messages";
import { publicLandingContent } from "@/lib/landing-server";
import { cachedLandingCounters, readLandingCounters } from "@/lib/landing-counters";
import { videoSource } from "@/lib/landing-content";
import { LANDING_LANGS, landingOrder, ovHasPositioned, ovProps, ovText, type LandingBlock, type LandingOverrides } from "@/lib/landing-overrides";
import type { Lang } from "@/lib/i18n/shared";
import "./landing-ui.css";
import "./landing-refinements.css";
import "./landing-hover.css";
import "./landing-background.css";
import "./landing-signature.css";

export const dynamic = "force-dynamic";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://seekerai.digital";

// Chaves de app_settings que a landing lê — uma consulta só.
async function loadLandingSettings() {
  const { data } = await createSupabaseAdminClient().from("app_settings").select("key,value")
    .in("key", ["landing_show_prices", "first_purchase_discount_pct"]);
  const get = (key: string) => data?.find((row) => row.key === key)?.value;
  return { showPrices: get("landing_show_prices") !== false, firstPurchasePct: get("first_purchase_discount_pct") ?? null };
}
const cachedLandingSettings = unstable_cache(loadLandingSettings, ["landing-settings-v1"], { revalidate: 300, tags: ["landing"] });

export async function generateMetadata(): Promise<Metadata> {
  const loc = await getLocale();
  const copy = getLandingMessages(loc.lang);
  return {
    title: { absolute: copy.metaTitle },
    description: copy.metaDescription,
    openGraph: { title: copy.metaTitle, description: copy.metaDescription },
    twitter: { title: copy.metaTitle, description: copy.metaDescription },
  };
}

// Preços da landing são configuráveis no admin (/admin/planos →
// "Preços na landing", app_settings.landing_show_prices). Ligado:
// cards reais, "a partir de" no hero, CTA final e JSON-LD. Desligado:
// a seção #planos vira CTA pro cadastro e o preço só aparece no app.
// Chave ausente = ligado (comportamento padrão). Visitantes de fora do
// Brasil veem os preços sempre, na moeda que o checkout cobra.
//
// Editor visual (/admin/landing → "Editor visual"): ?builder=1 libera a
// landing pra admin logado (senão o redirect pro /app impediria o iframe)
// e monta a ponte de edição. Os overrides moram em
// app_settings.landing_overrides — texto por idioma, estilo, ocultar,
// ordem de seções e blocos novos.

function LandingBlock({ block, ov, lang, builder }: { block: LandingBlock; ov: LandingOverrides; lang: Lang; builder: boolean }) {
  const c = block.i18n?.[lang] ?? block.i18n?.pt ?? {};
  const style = { ...(block.style as CSSProperties | undefined),
    ...(ovHasPositioned(ov, `custom:${block.id}`) ? { position: "relative" as const } : {}),
    ...(block.hidden && !builder ? { display: "none" } : {}) };
  const title = c.title ? <h2 {...ovProps(ov, `custom.${block.id}.title`, builder)}>{ovText(ov, `custom.${block.id}.title`, lang, c.title)}</h2> : null;
  return (
    <section className={`lp-section lp-custom lp-custom-${block.type}`} data-lid={`custom:${block.id}`} data-builder-hidden={builder && block.hidden ? "" : undefined} style={Object.keys(style).length ? style : undefined}>
      <div className="container">
        {c.eyebrow && <span className="eyebrow">{c.eyebrow}</span>}
        {title}
        {c.text && <p>{c.text}</p>}
        {block.type === "cards" && (c.items?.length ?? 0) > 0 && (
          <div className="lp-custom-cards">{c.items!.map((item, i) => (
            <article key={i}><h3>{item.title}</h3><p>{item.text}</p></article>
          ))}</div>
        )}
        {c.ctaLabel && <div className="lp-custom-cta"><Link href={c.ctaHref || "/comecar"} className="button button-primary">{c.ctaLabel}<ArrowUpRight size={16} /></Link></div>}
      </div>
    </section>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ builder?: string; lang?: string }> }) {
  const [params, session] = await Promise.all([searchParams, verifiedSession()]);
  const builder = params.builder === "1" && session?.profile?.role === "admin";
  // Logado não vê landing — vai direto pro painel. Exceção: admin no
  // modo builder (iframe do editor visual).
  if (session && !builder) redirect("/app");
  const [baseLoc, theme] = await Promise.all([getLocale(), getTheme()]);
  // ?lang= só vale no builder — o seletor de idioma do editor troca o
  // idioma do preview sem depender do cookie do admin.
  const lang: Lang = builder && LANDING_LANGS.includes(params.lang as Lang) ? params.lang as Lang : baseLoc.lang;
  const loc = { ...baseLoc, lang };
  const t = getMessages(lang);
  const h = t.home;
  const l = getLandingMessages(lang);
  // Tudo da landing sai de cache (5–10min, invalidado pelo admin ao salvar)
  // numa única rodada — antes eram ~10 consultas em 2–3 rodadas por visita.
  // O editor visual (builder) sempre lê o banco direto.
  const [settings, counters, landing, cachedPlans] = await Promise.all([
    builder ? loadLandingSettings() : cachedLandingSettings(),
    builder ? readLandingCounters() : cachedLandingCounters(),
    publicLandingContent(loc.lang, { fresh: builder }),
    builder ? publicPlanCards({ includeFree: true }) : landingPlanCards(),
  ]);
  const ov = landing.overrides;
  // Fora do Brasil o preço aparece sempre: "Pricing" sem valor afasta quem
  // chega de fora. A chave do admin vale para a landing brasileira.
  const SHOW_LANDING_PRICES = settings.showPrices || !loc.isBrazil;
  const pricing: Awaited<ReturnType<typeof publicPlanCards>> = SHOW_LANDING_PRICES ? cachedPlans : { plans: [], source: "preview" };
  const discRow = SHOW_LANDING_PRICES ? { value: settings.firstPurchasePct } : null;
  const discountPct = Math.min(90, Math.max(0, Math.trunc(Number(discRow?.value ?? 0)) || 0));
  const disc = (cents: number) =>
    discountPct > 0 ? Math.max(100, Math.round(cents * (100 - discountPct) / 100)) : cents;
  // "A partir de R$ X/mês" no hero — menor plano visível já com o
  // desconto de 1ª compra aplicado (mesmo número que o checkout cobra).
  const paidPrices = pricing.plans.filter((p) => p.priceCents > 0)
    .map((p) => disc(loc.isBrazil ? p.priceCents : planIntlCents(p, loc.currency) ?? p.priceCents));
  const fromCents = paidPrices.length ? Math.min(...paidPrices) : 0;
  const priceFrom = fromCents > 0
    ? h.rePrice.replace("{price}", loc.isBrazil
        ? `R$ ${formatPlanPrice(fromCents)}`
        : formatMoney(fromCents, loc.currency, loc.lang))
      + (discountPct > 0 ? ` · ${discountPct}% ${t.pricing.firstBuy}` : "")
    : "";
  const video = landing.content.video_enabled ? videoSource(landing.content.video_urls[lang] ?? "") : null;
  const showPlans = SHOW_LANDING_PRICES ? pricing.plans.length > 0 : true;
  const faqs = [...l.faqs, h.faqs[0], h.faqs[3]];

  // Atalhos de override — P() devolve data-lid+estilo+hidden, T() o texto.
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fallback: string) => ovText(ov, lid, lang, fallback);
  const ovPropsBag = { ov, lang, builder };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "SeekerAi",
        url: appUrl,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: { pt: "pt-BR", en: "en", es: "es", fr: "fr", de: "de", it: "it" }[lang],
        description: l.metaDescription,
        ...(SHOW_LANDING_PRICES && fromCents > 0 ? {
          offers: { "@type": "Offer", price: (fromCents / 100).toFixed(2), priceCurrency: loc.currency.toUpperCase() },
        } : {}),
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  };

  const blockByKey = new Map(ov.blocks.map((b) => [`custom:${b.id}`, b]));

  const sections: Record<string, ReactNode> = {
    hero: (
      <section className="lp-hero" {...P("sec:hero")}>
        <div className="container lp-hero-grid">
          <div className="lp-hero-copy">
            <span className="lp-kicker" {...P("hero.kicker")}><span className="status-dot" />{T("hero.kicker", l.heroKicker)}</span>
            <h1><span {...P("hero.title")}>{T("hero.title", l.heroTitle)}</span><br /><span {...P("hero.accent")}>{(() => {
              // Override do editor vira texto estático; o padrão morfa a
              // cauda variável (toroph é nowrap — trecho curto por design).
              const custom = T("hero.accent", "");
              return custom || <>{l.heroAccentPre} <HeroAccentMorph phrases={l.heroAccents} /></>;
            })()}</span></h1>
            <p {...P("hero.desc")}>{T("hero.desc", l.heroDescription)}</p>
            <div className="lp-hero-actions">
              <Link href="/comecar" className="button button-primary"><span {...P("hero.ctaPrimary")}>{T("hero.ctaPrimary", l.primaryCta)}</span><ArrowUpRight size={17} /></Link>
              <Link href="/como-funciona" className="button button-glass"><Play size={14} /><span {...P("hero.ctaPreview")}>{T("hero.ctaPreview", l.previewCta)}</span></Link>
            </div>
            <div className="lp-hero-speed"><Timer size={15} /><span {...P("hero.speed")}>{T("hero.speed", l.heroSpeed)}</span></div>
            <div className="lp-hero-checks"><span><Check size={14} /><span {...P("hero.check1")}>{T("hero.check1", h.re2)}</span></span><span><Check size={14} /><span {...P("hero.check2")}>{T("hero.check2", h.re3)}</span></span></div>
            <small className="lp-hero-note" {...P("hero.note")}>{T("hero.note", l.heroNote)}</small>
            {priceFrom && <span className="lp-price-from" {...P("hero.priceFrom")}>{T("hero.priceFrom", priceFrom)}</span>}
          </div>
          <div {...P("hero.visual")}><LandingHeroVisual t={l} site={landing.heroSite ?? landing.nicheSites[0] ?? landing.sites[0] ?? null} {...ovPropsBag} /></div>
        </div>
        <div className="container lp-audience"><span {...P("hero.audienceLabel")}>{T("hero.audienceLabel", h.madeFor)}</span><div>{[h.seg1, h.seg2, h.seg3, h.seg4].map((label, i) => <span key={label} {...P(`hero.aud${i + 1}`)}>{T(`hero.aud${i + 1}`, label)}</span>)}</div></div>
      </section>
    ),

    proof: counters && (
      <div className="container social-proof" {...P("sec:proof")}>
        <span><strong>{counters.leads.displayed.toLocaleString(lang === "pt" ? "pt-BR" : lang)}+</strong> <span {...P("proof.found")}>{T("proof.found", h.spFound)}</span></span>
        <span><strong>{counters.sites.displayed.toLocaleString(lang === "pt" ? "pt-BR" : lang)}+</strong> <span {...P("proof.sites")}>{T("proof.sites", h.spSites)}</span></span>
        <span className="social-proof-note" {...P("proof.note")}>{T("proof.note", h.spNote)}</span>
      </div>
    ),

    journey: <LandingJourney t={l} {...ovPropsBag} />,
    niches: <LandingNiches t={l} real={landing.nicheSites} {...ovPropsBag} />,
    showcase: <LandingShowcase sites={landing.sites} t={l.gallery} {...ovPropsBag} />,
    video: video ? <LandingVideo source={video} t={l.video} {...ovPropsBag} /> : null,
    copilot: <LandingCopilot t={l} {...ovPropsBag} />,

    demo: (
      <section id="demonstracao" className="lp-section lp-search-section" {...P("sec:demo")}>
        <div className="container"><div className="lp-heading"><span className="eyebrow" {...P("demo.eyebrow")}>{T("demo.eyebrow", h.feyebrow)}</span><h2 {...P("demo.title")}>{T("demo.title", l.searchTitle)}</h2><p {...P("demo.desc")}>{T("demo.desc", l.searchDescription)}</p></div><ProductDemo key={`${loc.lang}-${loc.region}`} loc={loc} t={t.demo} compactLabels={{ more: l.searchMore, less: l.searchLess }} /></div>
      </section>
    ),

    tools: <LandingTools t={l} region={loc.region} heroSite={landing.heroSite} exampleSite={landing.featureSite} {...ovPropsBag} />,

    pricing: SHOW_LANDING_PRICES && pricing.plans.length === 0 ? null : <div {...P("sec:pricing")} className="container">{SHOW_LANDING_PRICES
      ? <Pricing plans={pricing.plans} source={pricing.source} locale={loc} t={t.pricing} discountPct={discountPct} />
      : <section id="planos" className="section pricing-section">
          <div className="section-heading centered"><span className="eyebrow" {...P("pricing.eyebrow")}>{T("pricing.eyebrow", t.pricing.eyebrow)}</span><h2>{T("pricing.titleA", t.pricing.titleA)}<br /><span className="muted-heading" {...P("pricing.titleB")}>{T("pricing.titleB", t.pricing.titleB)}</span></h2><p {...P("pricing.sub")}>{T("pricing.sub", t.pricing.sub)}</p></div>
          <div className="pricing-cta"><Link href="/comecar" className="button button-primary"><span {...P("pricing.cta")}>{T("pricing.cta", h.ctab)}</span> <ArrowUpRight size={16} /></Link><p className="pricing-note"><ShieldCheck size={15} /><span {...P("pricing.note")}>{T("pricing.note", h.ctanote)}</span></p></div>
        </section>}</div>,

    faq: (
      <section className="section faq-section light-section" {...P("sec:faq")}><div className="container faq-layout"><div className="section-heading"><span className="eyebrow" {...P("faq.eyebrow")}>{T("faq.eyebrow", h.faqeyebrow)}</span><h2><span {...P("faq.titleA")}>{T("faq.titleA", h.faqtitleA)}</span><br /><span {...P("faq.titleB")}>{T("faq.titleB", h.faqtitleB)}</span></h2><p {...P("faq.p")}>{T("faq.p", h.faqp)}</p></div><div className="faq-list">{faqs.map(([question, answer], i) => <details key={question}><summary><span {...P(`faq.q${i}`)}>{T(`faq.q${i}`, question)}</span><ChevronDown size={17} /></summary><p {...P(`faq.a${i}`)}>{T(`faq.a${i}`, answer)}</p></details>)}</div></div></section>
    ),

    final: (
      <section className="final-cta" {...P("sec:final")}><div className="cta-orbit" aria-hidden="true" /><div className="container">
        <span className="eyebrow" {...P("final.eyebrow")}>{T("final.eyebrow", h.ctaeyebrow)}</span>
        <h2><span {...P("final.title")}>{T("final.title", l.closeTitle)}</span><br /><span className="gradient-text" {...P("final.accent")}>{T("final.accent", l.closeAccent)}</span></h2>
        <p {...P("final.desc")}>{T("final.desc", l.closeDescription)}</p>
        <ul className="cta-benefits"><li><Check size={13} /><span {...P("final.b0")}>{T("final.b0", h.re2)}</span></li><li><Check size={13} /><span {...P("final.b1")}>{T("final.b1", h.re3)}</span></li></ul>
        <div className="lp-close-actions"><Link href="/comecar" className="button button-primary"><span {...P("final.cta")}>{T("final.cta", l.primaryCta)}</span></Link>{showPlans && <a href="#planos" className="button button-glass">{l.plansCta}</a>}</div>
        <span className="cta-speed"><Timer size={14} /><span {...P("final.speed")}>{T("final.speed", l.closeSpeed)}</span></span>
        <span className="final-note" {...P("final.note")}>{T("final.note", h.ctanote)}</span>
        <span className="cta-wordmark" aria-hidden="true" {...P("final.wordmark")}>{T("final.wordmark", "seekerai.")}</span>
      </div></section>
    ),
  };

  const ordered: ReactNode[] = landingOrder(ov).map((key) => {
    if (key.startsWith("custom:")) {
      const block = blockByKey.get(key);
      return block ? <LandingBlock key={key} block={block} ov={ov} lang={lang} builder={builder} /> : null;
    }
    return <Fragment key={key}>{sections[key]}</Fragment>;
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Navigation t={t.nav} locale={loc} theme={theme} showPlans={showPlans}
        productLinks={[[l.navSites, "#sites-ia"], [l.navMessages, "#abordagens"]]} />
      <main id="conteudo" className="landing-v2" data-landing-hover={builder ? undefined : ""} data-landing-ambient={builder ? undefined : ""}>
        {!builder && <LandingBackground />}
        {ordered}{!builder && <LandingHover />}
      </main>
      <footer className="footer" {...P("sec:footer")}><div className="container"><div className="footer-top"><div><Brand /><p><span {...P("foot.slogan1")}>{T("foot.slogan1", h.footSlogan1)}</span><br /><span {...P("foot.slogan2")}>{T("foot.slogan2", h.footSlogan2)}</span></p></div><div className="footer-links"><a href="#como-funciona" {...P("foot.how")}>{T("foot.how", h.footHow)}</a>{(SHOW_LANDING_PRICES ? pricing.plans.length > 0 : true) && <a href="#planos" {...P("foot.plans")}>{T("foot.plans", h.footPlans)}</a>}<Link href="/explorar" {...P("foot.demo")}>{T("foot.demo", h.footDemo)} <ArrowUpRight size={12} /></Link></div><div className="footer-links"><Link href="/termos" {...P("foot.terms")}>{T("foot.terms", h.footTerms)}</Link><Link href="/privacidade" {...P("foot.privacy")}>{T("foot.privacy", h.footPrivacy)}</Link><Link href="/comecar" {...P("foot.early")}>{T("foot.early", h.footEarly)}</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} SeekerAi. <span {...P("foot.copy")}>{T("foot.copy", h.footCopy)}</span></span><LocaleSwitcher current={loc} /><span><span className="status-dot" /><span {...P("foot.building")}>{T("foot.building", h.footBuilding)}</span></span></div></div></footer>
      <div className="mobile-sticky-cta" {...P("sec:sticky")}><Link href="/comecar" className="button button-primary"><span {...P("sticky.cta")}>{T("sticky.cta", l.primaryCta)}</span></Link></div>
      {builder && <LandingBuilderBridge lang={lang} />}
    </>
  );
}
