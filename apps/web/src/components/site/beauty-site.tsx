"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence, motion, useScroll,
} from "framer-motion";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowLeft, ArrowRight, ArrowUp, CalendarDays,
  Instagram, MapPin, Menu, MessageCircle, Phone, Sparkles, Tag, X,
} from "lucide-react";
import type { SiteConfig, SiteServico } from "@/lib/sites";
import { igHandle, igUrl } from "@/lib/app-client";
import { ImageStreamHero } from "./image-stream-hero";
import {
  CountUp, EASE, FadeUp, Magnetic, RevealText, Spotlight,
  useBooking, useMountedReducedMotion, useOverlayLock, VideoCard,
} from "./primitives";
import { conjLugar, conjNoLugar, siteLocale, siteMoney, siteStrings, siteItemLabel, siteMediaLabel } from "./site-i18n";
import { QuickBook, ReviewMarquee, SvcPhotoCard } from "./premium";
import { IgFeedStrip, StatsBand, StickyCta } from "./elements";
import { LibrarySections } from "./library/render";
import { brandFontFamily, brandFontsHref, brandRadius } from "./brand";
import { siteRuntimeJson } from "./runtime-payload";
import { directionPalette, getDirection } from "./art-direction";
import { TemplateSite } from "./templates/template-site";
import "./beauty.css";
import "./library/elements.css";
import "./directions.css";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

/** Fundo escuro? (luminância relativa < .2) — liga o data-mood="dark". */
function contrastIsDark(hex: string): boolean {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2;
}

/* Com direção de arte (sites novos/regerados) a página inteira segue a
   estrutura de template (templates/template-site.tsx); sem ela, o
   visual editorial clássico continua igual para os sites publicados. */
export function BeautySite(props: { slug: string; config: SiteConfig; landingPortrait?: boolean; translatedPreview?: boolean }) {
  const dir = getDirection(props.config.tema?.direcao);
  if (dir && !props.landingPortrait && !props.translatedPreview) return <TemplateSite slug={props.slug} config={props.config} dir={dir} />;
  return <BeautyClassic {...props} />;
}

function BeautyClassic({ slug, config, landingPortrait = false, translatedPreview = false }: { slug: string; config: SiteConfig; landingPortrait?: boolean; translatedPreview?: boolean }) {
  const cfg = config;
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  // "Visite-nos": modal próprio dos nichos de loja/mercado — CTA vira
  // experiência (endereço, horários, rotas) em vez de pulo pro Maps.
  const [visitOpen, setVisitOpen] = useState(false);
  const {
    bookOpen, setBookOpen, step, bk, setBk, erro, waNumber,
    pros, hasPros, dias, slots, stepsTotal, dataStep, horaStep, finalStep,
    openBook, next, back, dataLabel, bookingEnabled,
  } = useBooking(config);
  const [faqOpen, setFaqOpen] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const giantRef = useRef<HTMLDivElement>(null);
  const footBodyRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const reduced = useMountedReducedMotion();
  const { scrollYProgress } = useScroll();

  // Marca curta pra displays gigantes — "Nome - Unidade/Bairro" vira "Nome"
  const marca = (cfg.marca || cfg.nome).split(/\s+[–—-]\s+/)[0] || cfg.nome;
  const galeria = cfg.fotos.galeria;
  const faqImagens = cfg.faqImagens ?? [];
  // lightbox cobre galeria + cards de dúvidas
  const lightboxImgs = [...galeria, ...faqImagens];
  const videosAll = cfg.videos ?? [];
  const destaqueVideo = videosAll.find((v) => v.destaque) ?? videosAll[0] ?? null;
  const outrosVideos = videosAll.filter((v) => v !== destaqueVideo);
  const giant = marca.split(" ")[0].toUpperCase();

  // "Dois toques": serviços com selo primeiro, até 3 — cada pick abre o
  // wizard já no passo seguinte (serviço pré-selecionado).
  const quickPicks = (cfg.servicos ?? [])
    .map((s, i) => ({ s, i }))
    .sort((a, b) => Number(Boolean(b.s.badge)) - Number(Boolean(a.s.badge)))
    .slice(0, 3);
  const svcFoto = (cfg.servicos ?? []).filter((s) => s.foto);
  const svcTexto = (cfg.servicos ?? []).filter((s) => !s.foto);

  // Serviços agrupados por categoria (menu editorial) — os que têm foto
  // saem da lista e viram card de destaque, sem duplicar.
  const servicosPorCat = svcTexto.reduce<Record<string, SiteServico[]>>((acc, s) => {
    const cat = s.categoria ?? siteStrings(cfg.lang).catFallback;
    (acc[cat] ??= []).push(s);
    return acc;
  }, {});

  // ---------- Lenis + ScrollTrigger ----------
  useEffect(() => {
    if (reduced) return;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    let raf = 0;
    const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); lenis.destroy(); lenisRef.current = null; };
  }, [reduced]);

  const scrollTo = useCallback((sel: string) => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (lenisRef.current) lenisRef.current.scrollTo(el as HTMLElement, { offset: -72 });
    else el.scrollIntoView({ behavior: "smooth" });
  }, []);

  // ---------- GSAP: parallax hero + cortina do footer ----------
  useEffect(() => {
    if (reduced) return;
    const ctx = gsap.context(() => {
      if (!landingPortrait && heroImgRef.current) {
        gsap.fromTo(heroImgRef.current, { yPercent: -6, scale: 1.08 }, {
          yPercent: 6, ease: "none",
          scrollTrigger: { trigger: ".bbeauty-hero", start: "top top", end: "bottom top", scrub: true },
        });
      }
      gsap.fromTo(giantRef.current, { y: "10vh", scale: 0.9, opacity: 0 }, {
        y: "0vh", scale: 1, opacity: 1, ease: "power1.out",
        scrollTrigger: { trigger: ".bbeauty-footer-wrap", start: "top 80%", end: "bottom bottom", scrub: 1 },
      });
      gsap.fromTo(footBodyRef.current, { y: 50, opacity: 0 }, {
        y: 0, opacity: 1, ease: "power3.out",
        scrollTrigger: { trigger: ".bbeauty-footer-wrap", start: "top 45%", end: "bottom bottom", scrub: 1 },
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reduced, landingPortrait]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useOverlayLock(lightbox !== null || bookOpen || visitOpen, {
    onEscape: () => { setLightbox(null); setBookOpen(false); setVisitOpen(false); },
    lightbox: { index: lightbox, total: lightboxImgs.length, go: setLightbox },
  });

  const vocab = cfg.vocab;
  // Direção de arte do estabelecimento: tipografia, hero, botões e mood.
  // Sem direção (sites antigos) o visual editorial clássico continua.
  const dir = getDirection(cfg.tema?.direcao);
  const heroKind = dir
    ? (cfg.fotos.hero ? dir.hero : "centered")
    : (cfg.layout?.hero ?? "editorial");
  // Título do hero escrito pro negócio (cfg.hero, vindo da IA) — sem ele
  // a marca vira o título, como nos templates de referência ("PATO PLACE").
  const heroTitulo = cfg.hero?.titulo?.trim() || marca;
  const heroDestaque = cfg.hero?.titulo?.trim() ? cfg.hero?.destaque?.trim() || null : null;
  const heroKicker = cfg.hero?.kicker?.trim() || vocab?.rotulo || null;
  const S = siteStrings(cfg.lang);
  const money = siteMoney(cfg.lang);
  const dows = S.dows;
  const fmtDia = new Intl.DateTimeFormat(siteLocale(cfg.lang), { day: "numeric", month: "short" });
  // "o estúdio" → "do estúdio"/"no estúdio" (ou "at the studio"… no idioma do site).
  const deLugar = conjLugar(vocab?.prep ?? S.prepFallback, cfg.lang);
  const noLugar = conjNoLugar(deLugar, cfg.lang);

  // CTA por nicho: "agendar" abre o fluxo de horário; "zap" pede pelo
  // WhatsApp; "mapa" leva ao endereço. Sem destino, cai pro #contato.
  // Sem janela real de horário, "agendar" degrada pro WhatsApp — nunca
  // abre um calendário com todos os dias mortos.
  const ctaKind = (vocab?.cta ?? "agendar") === "agendar" && !bookingEnabled
    ? "zap"
    : (vocab?.cta ?? "agendar");
  const ctaLabel = vocab?.ctaLabel ?? S.ctaAgendar;
  const waHref = waNumber ? `https://wa.me/${waNumber}` : null;
  const telHref = cfg.contato.telefone ? `tel:${cfg.contato.telefone.replace(/\D/g, "")}` : null;
  const ctaHref = ctaKind === "mapa"
    ? (cfg.contato.mapsUrl ?? waHref ?? telHref)
    : ctaKind === "zap"
      ? (waHref ?? cfg.contato.mapsUrl ?? telHref)
      : null;
  const servicosLabel = vocab?.servicosLabel ?? S.catFallback;
  const temOfertas = (cfg.ofertas?.length ?? 0) > 0 && Boolean(vocab?.ofertasTitle);
  const ofertasNav = vocab?.ofertasTitle?.split(" ")[0] ?? S.ofertas;

  const CtaButton = ({ className, onClick, children }: { className: string; onClick?: () => void; children: React.ReactNode }) =>
    ctaHref
      ? <a className={className} href={ctaHref} target="_blank" rel="noopener noreferrer" onClick={onClick}>{children}</a>
      : <button type="button" className={className}
          onClick={() => {
            onClick?.();
            if (ctaKind === "agendar") openBook();
            else if (ctaKind === "mapa") setVisitOpen(true);
            else scrollTo("#contato");
          }}>{children}</button>;

  const waServico = (nome: string) => waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(S.waServicoMsg(vocab?.prep ?? S.prepFallback, nome))}`
    : null;

  const marqueeItems = [
    ...Object.keys(servicosPorCat),
    cfg.tagline ?? "", vocab?.marquee ?? S.marqueeFallback, marca,
  ].filter(Boolean);

  const anchor = (href: string) => (e: React.MouseEvent) => { e.preventDefault(); setMenuOpen(false); scrollTo(href); };

  const paleta = cfg.tema?.paleta;
  // Cores das fotos reais, da regeneração ou do Brand Kit — cada chave
  // presente vira a --bb-* correspondente; fontes/raio do kit idem.
  const fontes = dir
    ? { display: cfg.tema?.fontes?.display ?? dir.display, body: cfg.tema?.fontes?.body ?? dir.body, script: dir.script }
    : cfg.tema?.fontes;
  const radius = brandRadius(cfg.tema?.estilo?.radius);
  // Com direção: superfícies da direção + acento da marca (fotos/Brand Kit).
  // Brand Kit completo (com fundo próprio) continua mandando nas cores.
  const temaCores = dir && !cfg.tema?.cores?.bg
    ? directionPalette(dir, cfg.tema?.cores)
    : cfg.tema?.cores;
  const themeVars = (temaCores || fontes || radius)
    ? Object.fromEntries([
      ...(temaCores
        ? ([
          ["accent", "--bb-accent"], ["accent2", "--bb-accent-2"], ["accentInk", "--bb-accent-ink"],
          ["espresso", "--bb-espresso"], ["bg", "--bb-bg"], ["bg2", "--bb-bg-2"],
          ["panel", "--bb-panel"], ["panel2", "--bb-panel-2"],
          ["text", "--bb-text"], ["muted", "--bb-muted"],
        ] as const)
          .filter(([key]) => typeof (temaCores as Record<string, unknown>)[key] === "string")
          .map(([key, cssVar]) => [cssVar, (temaCores as Record<string, string>)[key]])
        : []),
      ...(dir && temaCores?.text ? [
        ["--bb-line", `color-mix(in srgb, ${temaCores.text} 10%, transparent)`],
        ["--bb-line-2", `color-mix(in srgb, ${temaCores.text} 20%, transparent)`],
      ] : []),
      ...(dir ? [
        ["--bb-display-weight", String(dir.weight)],
        ["--bb-display-tracking", `${dir.tracking}em`],
        ...(brandFontFamily(dir.script) ? [["--bb-font-script", brandFontFamily(dir.script)!]] : []),
      ] : []),
      ...(brandFontFamily(fontes?.display) ? [["--bb-font-display", brandFontFamily(fontes?.display)!]] : []),
      ...(brandFontFamily(fontes?.body) ? [["--bb-font-body", brandFontFamily(fontes?.body)!]] : []),
      ...(radius ? [["--bb-radius", radius]] : []),
    ]) as React.CSSProperties
    : undefined;
  const fontsHref = brandFontsHref(fontes);

  // Contexto compartilhado da element library — compõe a variante de
  // serviços (layout.services) e a faixa extras antes do contato.
  const elCtx = {
    cfg, S, money, locale: siteLocale(cfg.lang),
    onBook: ctaKind === "agendar" && bookingEnabled
      ? (s?: (typeof cfg.servicos)[number]) => openBook(s)
      : waNumber
        ? (s?: (typeof cfg.servicos)[number]) => {
          const u = (s ? waServico(s.nome) : null) ?? `https://wa.me/${waNumber}`;
          window.open(u, "_blank");
        }
        : undefined,
  };

  return (
    <div className="bbeauty" data-landing-portrait={landingPortrait || undefined} lang={cfg.lang ?? "pt"} ref={rootRef} data-palette={paleta} data-variant={cfg.tema?.variant} style={themeVars}
      data-dir={dir?.id} data-hero={dir ? heroKind : undefined} data-caps={dir?.caps ? "1" : undefined}
      data-em={dir?.em} data-btn={dir?.button} data-divider={dir && dir.divider !== "none" ? dir.divider : undefined}
      data-mood={dir ? (temaCores?.bg && (contrastIsDark(temaCores.bg)) ? "dark" : "light") : undefined}>
      {fontsHref && <link rel="stylesheet" href={fontsHref} />}
      <div className="bbeauty-grain" aria-hidden />
      <motion.div className="bbeauty-progress" style={{ scaleX: scrollYProgress }} aria-hidden />
      {cfg.seo && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org", "@type": vocab?.schema ?? "LocalBusiness",
            name: cfg.nome, address: cfg.contato.endereco, telephone: cfg.contato.telefone,
            url: `https://seekerai.digital/site/${slug}`,
            ...(cfg.avaliacoes ? { aggregateRating: { "@type": "AggregateRating", ratingValue: cfg.avaliacoes.nota, reviewCount: cfg.avaliacoes.total } } : {}),
          }),
        }} />
      )}

      {/* Camada de conteúdo opaca — cobre o footer fixo até o fim da página
          (efeito cortina); sem ela o footer vaza entre as seções. */}
      <div className="bbeauty-main">
      <div className="bbeauty-ambient" aria-hidden><i className="orb-a" /><i className="orb-b" /><i className="orb-c" /></div>

      {/* ---------- NAV ---------- */}
      <nav className={`bbeauty-nav${scrolled ? " is-scrolled" : ""}`}>
        <a className="bbeauty-logo" href="#top" onClick={anchor("#top")} aria-label={cfg.nome}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cfg.logo && <img src={cfg.logo} alt={`Monograma ${cfg.nome}`} />}
          <span className="bbeauty-logo-name">{marca}<small>{cfg.tagline ?? vocab?.rotulo ?? "Estabelecimento"}</small></span>
        </a>
        <div className="bbeauty-nav-links">
          {cfg.historia && <a href="#espaco" onClick={anchor("#espaco")}>{deLugar.charAt(0).toUpperCase()+deLugar.slice(1)}</a>}
          <a href="#servicos" onClick={anchor("#servicos")}>{servicosLabel}</a>
          {temOfertas && <a href="#ofertas" onClick={anchor("#ofertas")} className="bbeauty-nav-ofertas">{ofertasNav}</a>}
          <a href="#portfolio" onClick={anchor("#portfolio")}>{S.navPortfolio}</a>
          {(cfg.faq?.length ?? 0) > 0 && <a href="#duvidas" onClick={anchor("#duvidas")}>{S.navDuvidas}</a>}
          <a href="#contato" onClick={anchor("#contato")}>{S.navContato}</a>
          <CtaButton className="bbeauty-nav-cta">{ctaLabel}</CtaButton>
        </div>
        <button className="bbeauty-nav-burger" aria-label={siteMediaLabel("menu", cfg.lang)} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>
      {/* Menu sempre no DOM (display via .open) — o doc capturado pelo
          editor precisa do markup pro runtime estático reanimar. */}
      <div className={`bbeauty-mobile-menu${menuOpen ? " open" : ""}`}>
        {cfg.historia && <a href="#espaco" onClick={anchor("#espaco")}>{deLugar.charAt(0).toUpperCase()+deLugar.slice(1)}</a>}
        <a href="#servicos" onClick={anchor("#servicos")}>{servicosLabel}</a>
        {temOfertas && <a href="#ofertas" onClick={anchor("#ofertas")}>{ofertasNav}</a>}
        <a href="#portfolio" onClick={anchor("#portfolio")}>{S.navPortfolio}</a>
        {(cfg.faq?.length ?? 0) > 0 && <a href="#duvidas" onClick={anchor("#duvidas")}>{S.navDuvidas}</a>}
        <a href="#contato" onClick={anchor("#contato")}>{S.navContato}</a>
        <CtaButton className="bbeauty-mobile-cta" onClick={() => setMenuOpen(false)}>{ctaLabel}</CtaButton>
      </div>

      {/* ---------- HERO — layout.hero: editorial (padrão) | split | centered | collage ---------- */}
      <header className={`bbeauty-hero${heroKind !== "editorial" ? ` bbeauty-hero--${heroKind}` : ""}`} id="top">
        {(heroKind === "centered" || heroKind === "bleed") && cfg.fotos.hero && (
          <div className="bbeauty-hero-bg" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={heroImgRef} src={cfg.fotos.hero} alt="" />
          </div>
        )}
        <div className="bbeauty-hero-content bbeauty-wrap">
          <div className="bbeauty-hero-main">
            <motion.span className="bbeauty-eyebrow"
              initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.15, ease: EASE }}>
              {cfg.cidade ?? vocab?.rotulo ?? "Estabelecimento"}
            </motion.span>
            {dir ? (
              <>
                {heroKicker && (
                  <motion.span className="bbeauty-kicker"
                    initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.7, delay: 0.2, ease: EASE }}>{heroKicker}</motion.span>
                )}
                <h1 className="bbeauty-h1-dir">
                  <RevealText text={heroTitulo} delay={0.25} />
                  {heroDestaque && <span className="h1-em"><RevealText text={heroDestaque} delay={0.55} /></span>}
                </h1>
              </>
            ) : (
              <h1>
                <RevealText text={S.heroTop} delay={0.2} />
                <span className="h1-em"><RevealText text={vocab?.em ?? "se cuidar e se amar"} delay={0.55} /></span>
              </h1>
            )}
            <div className="bbeauty-hero-bottom">
              <motion.div
                initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.7, ease: EASE }}>
                {cfg.avaliacoes && (
                  <span className="bbeauty-rating-chip">
                    <span className="stars">★★★★★</span>
                    {cfg.avaliacoes.nota.toFixed(1)} · {S.reviewsTotal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}
                  </span>
                )}
                <p className="bbeauty-hero-desc">
                  {cfg.tagline ? `${cfg.tagline} ${siteMediaLabel("inPlace", cfg.lang)} ` : ""}{cfg.cidade?.replace(" · ", ", ") ?? ""} — {vocab?.desc ?? "atendimento de verdade, sem pressa."}
                </p>
              </motion.div>
              <motion.div className="bbeauty-hero-actions"
                initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.9, ease: EASE }}>
                {dir && <CtaButton className="bbeauty-hero-cta">{ctaLabel}</CtaButton>}
                <a className="bbeauty-scroll-hint" href="#espaco" onClick={anchor("#espaco")}>
                  <span className="bbeauty-shader-text">{S.scrollConhecer(vocab?.prep ?? S.prepFallback)}</span>
                  <span className="bbeauty-scroll-hint-line" aria-hidden />
                </a>
              </motion.div>
            </div>
          </div>

          {/* Composição fotográfica por variante de hero */}
          {heroKind === "editorial" && (
            <div className="bbeauty-hero-photos">
              {cfg.fotos.hero && (
                <motion.figure className="bbeauty-hero-photo"
                  initial={{ opacity: 0, y: 40, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 1.1, delay: 0.4, ease: EASE }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img ref={heroImgRef} src={cfg.fotos.hero} alt={`${cfg.nome} — ${siteMediaLabel("work", cfg.lang)}`} />
                </motion.figure>
              )}
              {galeria.length > 0 && (
                <div className="bbeauty-hero-side">
                  {galeria.slice(0, 2).map((src, i) => (
                    <motion.figure key={src} className="bbeauty-hero-side-photo"
                      initial={{ opacity: 0, y: 30 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 1, delay: 0.7 + i * 0.15, ease: EASE }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`${cfg.nome} — ${siteMediaLabel("detail", cfg.lang)}`} loading="lazy" decoding="async" />
                    </motion.figure>
                  ))}
                </div>
              )}
            </div>
          )}
          {heroKind === "cutout" && cfg.fotos.hero && (
            <motion.div className="bbeauty-hero-cutout"
              initial={{ opacity: 0, scale: 0.92, rotate: -4 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 1.1, delay: 0.35, ease: EASE }}>
              <span className="ring" aria-hidden />
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={heroImgRef} src={cfg.fotos.hero} alt={`${cfg.nome} — ${siteMediaLabel("work", cfg.lang)}`} />
              </figure>
              {cfg.avaliacoes && (
                <span className="bbeauty-cutout-badge">
                  <b>{cfg.avaliacoes.nota.toFixed(1)}</b>
                  <span className="stars">★★★★★</span>
                  <small>{S.reviewsTotal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}</small>
                </span>
              )}
              {galeria[0] && (
                <figure className="bbeauty-cutout-mini" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={galeria[0]} alt="" loading="lazy" decoding="async" />
                </figure>
              )}
            </motion.div>
          )}
          {heroKind === "block" && cfg.fotos.hero && (
            <motion.figure className="bbeauty-hero-blockimg"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 1.1, delay: 0.3, ease: EASE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={heroImgRef} src={cfg.fotos.hero} alt={`${cfg.nome} — ${siteMediaLabel("work", cfg.lang)}`} />
            </motion.figure>
          )}
          {heroKind === "split" && cfg.fotos.hero && (
            <motion.figure className="bbeauty-hero-bleed"
              initial={{ opacity: 0, x: 60 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 1.1, delay: 0.35, ease: EASE }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={heroImgRef} src={cfg.fotos.hero} alt={`${cfg.nome} — ${siteMediaLabel("work", cfg.lang)}`} />
            </motion.figure>
          )}
          {heroKind === "collage" && (cfg.fotos.hero || galeria.length > 0) && (
            <div className="bbeauty-hero-collage" aria-hidden={false}>
              {[cfg.fotos.hero, ...galeria].filter((s): s is string => Boolean(s)).slice(0, 3).map((src, i) => (
                <motion.figure key={src} className={`bbeauty-hero-col c${i + 1}`}
                  initial={{ opacity: 0, y: 44, rotate: 0 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 1, delay: 0.4 + i * 0.16, ease: EASE }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`${cfg.nome} — ${siteMediaLabel(i === 0 ? "work" : "detail", cfg.lang)}`} loading={i === 0 ? undefined : "lazy"} decoding="async" />
                </motion.figure>
              ))}
            </div>
          )}
        </div>
        <motion.div className="bbeauty-hero-scroll" aria-hidden
          animate={reduced ? {} : { y: [0, 8, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
          <span />
        </motion.div>
      </header>

      {/* ---------- CORPO: sequência de seções por config.layout.order
          (receita do nicho + seed) — sem order, cai na ordem clássica.
          Seções com `x:<id>` são elementos da library na faixa extras. */}
      {(() => {
        const SEC: Record<string, ReactNode> = {
      quickbook: ctaKind === "agendar" && bookingEnabled && quickPicks.length > 0 && (
        <div className="bbeauty-wrap">
          <FadeUp>
            <QuickBook ns="bbeauty" title={S.quickTitle} picks={quickPicks} money={money}
              onPick={(s) => openBook(s)} />
          </FadeUp>
        </div>
      ),

      stats: <StatsBand cfg={cfg} ns="bbeauty" S={S} locale={siteLocale(cfg.lang)} />,

      marquee: (
      <div className="bbeauty-marquee" aria-hidden>
        <div className="bbeauty-marquee-track">
          {[0, 1].map((k) => (
            <span key={k} style={{ display: "flex", gap: 44 }}>
              {marqueeItems.map((m, i) => (
                <span key={i} style={{ display: "flex", gap: 44 }}>
                  <span>{m}</span><span className="sep">✦</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>
      ),

      sobre: (cfg.historia || destaqueVideo) && (
        <section className="bbeauty-section" id="espaco">
          <div className="bbeauty-wrap">
            <div className="bbeauty-space">
              <div className="bbeauty-space-text">
                <div className="bbeauty-section-head">
                  <FadeUp y={16}><span className="bbeauty-eyebrow">{deLugar.charAt(0).toUpperCase()+deLugar.slice(1)}</span></FadeUp>
                  <h2 className="bbeauty-h2"><RevealText text={cfg.historia?.titulo ?? "Feito para você" } /></h2>
                </div>
                {(cfg.historia?.paragrafos ?? []).map((p, i) => (
                  <FadeUp key={i} delay={i * 0.08}><p dangerouslySetInnerHTML={{ __html: p }} /></FadeUp>
                ))}
              </div>
              {destaqueVideo && (
                <FadeUp delay={0.15} className="bbeauty-space-feature">
                  <VideoCard lang={cfg.lang} v={destaqueVideo} tall ns="bbeauty" />
                </FadeUp>
              )}
            </div>
            {outrosVideos.length > 0 && (
              <div className="bbeauty-reels-wrap">
                <FadeUp y={14}><span className="bbeauty-eyebrow bbeauty-eyebrow-solo">{S.reelsEyebrow}</span></FadeUp>
                <div className="bbeauty-reels">
                  {outrosVideos.map((v, i) => (
                    <motion.div key={i} className="bbeauty-reel"
                      initial={reduced ? false : { opacity: 0, x: 40 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}>
                      <VideoCard lang={cfg.lang} v={v} reel ns="bbeauty" />
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      ),

      servicos: cfg.layout?.services
        ? <LibrarySections ids={[cfg.layout.services]} ctx={elCtx} />
        : (
      <section className="bbeauty-section" id="servicos" style={{ paddingTop: 0 }}>
        <div className="bbeauty-wrap">
          <div className="bbeauty-section-head">
            <FadeUp y={16}><span className="bbeauty-eyebrow">{servicosLabel}</span></FadeUp>
            <h2 className="bbeauty-h2"><RevealText text={vocab?.servicosTitle ?? S.servicosTitleFb} /> <em><RevealText text={vocab?.servicosEm ?? S.momentoFb} delay={0.25} /></em></h2>
          </div>
          {/* Destaques com foto real + selo — "treatments" do Porem */}
          {svcFoto.length > 0 && (
            <div className="bbeauty-svc-cards">
              {svcFoto.map((s, i) => (
                <motion.div key={s.nome}
                  initial={{ opacity: 0, y: 30, filter: "blur(6px)" }}
                  whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  viewport={{ once: true, margin: "-8% 0px" }}
                  transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}>
                  {ctaKind === "agendar" && bookingEnabled
                    ? <SvcPhotoCard s={s} ns="bbeauty" money={money} index={cfg.servicos.indexOf(s)} onPick={(sv) => openBook(sv)} />
                    : ctaKind === "zap" && waServico(s.nome)
                      ? <a className="bbeauty-svc-link" href={waServico(s.nome)!} target="_blank" rel="noopener noreferrer">
                          <SvcPhotoCard s={s} ns="bbeauty" money={money} />
                        </a>
                      : <SvcPhotoCard s={s} ns="bbeauty" money={money} />}
                </motion.div>
              ))}
            </div>
          )}
          <div className="bbeauty-services">
            {Object.entries(servicosPorCat).map(([cat, itens], ci) => (
              <FadeUp key={cat} delay={ci * 0.08}>
                <div className="bbeauty-service-cat">
                  <h3>{cat}</h3>
                  <small>{itens.length} {siteItemLabel(itens.length, cfg.lang)} · {vocab?.servicosHint ?? S.ctaAgendar}</small>
                  {itens.map((s) => {
                    const meta = <>
                      {s.duracaoMin ? `~${s.duracaoMin} min` : ""}
                      {s.preco ? ` · ${money.format(s.preco)}` : ""}
                      {ctaKind === "agendar" && !s.preco && !s.duracaoMin ? <span className="ask">{S.sobConsulta}</span> : null}
                      {ctaKind === "agendar" && !s.preco && s.duracaoMin ? <span className="ask"> · {siteMediaLabel("price", cfg.lang)} {noLugar}</span> : null}
                      {ctaKind !== "agendar" && !s.preco ? <span className="ask">›</span> : null}
                    </>;
                    const wa = ctaKind !== "agendar" ? waServico(s.nome) : null;
                    const main = (
                      <span className="s-main">
                        <span className="s-nome">{s.nome}</span>
                        {s.descricao && <small className="s-desc">{s.descricao}</small>}
                      </span>
                    );
                    return wa
                      ? <a key={s.nome} className="bbeauty-service-row" href={wa} target="_blank" rel="noopener noreferrer">
                          {main}<span className="s-dots" aria-hidden /><span className="s-meta">{meta}</span>
                        </a>
                      : <button key={s.nome} type="button" className="bbeauty-service-row" onClick={() => openBook(s)}>
                          {main}<span className="s-dots" aria-hidden /><span className="s-meta">{meta}</span>
                        </button>;
                  })}
                </div>
              </FadeUp>
            ))}
          </div>
          <FadeUp><p className="bbeauty-service-note">{S.serviceNote}</p></FadeUp>
        </div>
      </section>
        ),

      ofertas: temOfertas && (
        <section className="bbeauty-section bbeauty-ofertas" id="ofertas" style={{ paddingTop: 0 }}>
          <div className="bbeauty-wrap">
            <div className="bbeauty-section-head">
              <FadeUp y={16}><span className="bbeauty-eyebrow">{S.ofertasEyebrow}</span></FadeUp>
              <h2 className="bbeauty-h2"><RevealText text={vocab?.ofertasTitle ?? "Ofertas"} /></h2>
            </div>
            <div className="bbeauty-deals">
              {(cfg.ofertas ?? []).map((o, i) => (
                <motion.article key={i} className="bbeauty-deal"
                  initial={{ opacity: 0, y: 22, rotate: i % 2 ? 1.2 : -1.2 }}
                  whileInView={{ opacity: 1, y: 0, rotate: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.55, delay: i * 0.08, ease: EASE }}>
                  {o.tag && <span className="bbeauty-deal-tag"><Tag size={11} />{o.tag}</span>}
                  <strong>{o.titulo}</strong>
                  {o.texto && <p>{o.texto}</p>}
                  {waNumber && (
                    <a className="bbeauty-deal-cta" href={waServico(o.titulo) ?? `https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer">
                      {ctaKind === "mapa" ? S.dealAproveitar : S.dealQuero} <ArrowRight size={13} />
                    </a>
                  )}
                </motion.article>
              ))}
            </div>
          </div>
        </section>
      ),

      // Corredor 3D nas paletas escuras; nas claras a mesma geometria
      // virava faixa fina de miniaturas no vazio — faixa editorial
      // (marquee de fotos, sempre cheia) no lugar.
      // A galeria em variante de banda (lookbook/filmstrip) já é a
      // quebra visual — sem moment por cima, senão dobra faixa de fotos.
      moment: galeria.length > 0 && !cfg.layout?.gallery && (["studio", "tattoo", "carbono"].includes(paleta ?? "") && galeria.length >= 5 ? (
        <section className="bbeauty-corridor" aria-label={`${S.trabalhosA} ${deLugar}`}>
          <ImageStreamHero
            images={galeria.map((src, i) => ({ src, alt: `${cfg.nome} — ${S.trabalhosA.toLowerCase()} ${i + 1}` }))}
            cards={16}
            speed={30}
            className="bbeauty-corridor-stream">
            <div className="bbeauty-corridor-overlay">
              <h2 className="bbeauty-corridor-title">
                <RevealText text={S.corridorA} /> <em><RevealText text={S.corridorB} delay={0.3} /></em>
              </h2>
            </div>
          </ImageStreamHero>
        </section>
      ) : (
        <section className="bbeauty-strip" aria-label={`${S.trabalhosA} ${deLugar}`}>
          <div className="bbeauty-strip-head">
            <h2 className="bbeauty-corridor-title">
              <RevealText text={S.corridorA} /> <em><RevealText text={S.corridorB} delay={0.3} /></em>
            </h2>
          </div>
          {galeria.length >= 4 ? (
            <div className="bbeauty-strip-marquee">
              <div className="bbeauty-strip-track">
                {[...galeria, ...galeria].map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt={i < galeria.length ? `${cfg.nome} — ${S.trabalhosA.toLowerCase()} ${i + 1}` : ""} loading="lazy" decoding="async" />
                ))}
              </div>
            </div>
          ) : (
            <div className="bbeauty-strip-static bbeauty-wrap">
              {galeria.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt={`${cfg.nome} — ${S.trabalhosA.toLowerCase()} ${i + 1}`} loading="lazy" decoding="async" />
              ))}
            </div>
          )}
        </section>
      )),

      galeria: cfg.layout?.gallery
        ? <LibrarySections ids={[cfg.layout.gallery]} ctx={elCtx} />
        : galeria.length > 0 && (
        <section className="bbeauty-section" id="portfolio" style={{ paddingTop: 0 }}>
          <div className="bbeauty-wrap">
            <div className="bbeauty-section-head">
              <FadeUp y={16}><span className="bbeauty-eyebrow">{S.portfolioEyebrow}</span></FadeUp>
              <h2 className="bbeauty-h2"><RevealText text={`${S.trabalhosA} ${deLugar}`} /> <em><RevealText text={S.emDestaque} delay={0.25} /></em></h2>
            </div>
            <div className="bbeauty-gallery">
              {galeria.map((src, i) => (
                <motion.button key={i} type="button" className="bbeauty-gallery-item"
                  onClick={() => setLightbox(i)}
                  initial={reduced ? false : { opacity: 0, y: 20, filter: "blur(6px)" }}
                  whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.6, delay: (i % 9) * 0.05, ease: EASE }}
                  whileHover={reduced ? undefined : { y: -4 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`${cfg.nome} — ${siteMediaLabel("work", cfg.lang)} ${i + 1}`} loading="lazy" />
                  <span className="bbeauty-gallery-cap">
                    <span>{cfg.nome}</span><small>{siteMediaLabel("work", cfg.lang)} {i + 1} · {siteMediaLabel("enlarge", cfg.lang)}</small>
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
        </section>
      ),

      diferenciais: (cfg.diferenciais?.length ?? 0) > 0 && (
        <section className="bbeauty-section" style={{ paddingTop: 0 }}>
          <div className="bbeauty-wrap">
            <div className="bbeauty-section-head">
              <FadeUp y={16}><span className="bbeauty-eyebrow">{S.experienciaEyebrow}</span></FadeUp>
              <h2 className="bbeauty-h2"><RevealText text={S.pensadoA} /> <em><RevealText text={S.pensadoB} delay={0.25} /></em></h2>
            </div>
            <div className="bbeauty-perks">
              {(cfg.diferenciais ?? []).map((d, i) => (
                <motion.span key={d} className="bbeauty-perk"
                  initial={{ opacity: 0, scale: 0.85 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.45, delay: i * 0.06, ease: EASE }}>
                  <Sparkles size={14} />{d}
                </motion.span>
              ))}
            </div>
          </div>
        </section>
      ),

      equipe: hasPros && (
        <section className="bbeauty-section" style={{ paddingTop: 0 }}>
          <div className="bbeauty-wrap">
            <div className="bbeauty-section-head">
              <FadeUp y={16}><span className="bbeauty-eyebrow">{S.equipeEyebrow}</span></FadeUp>
              <h2 className="bbeauty-h2"><RevealText text={S.equipeA} /> <em><RevealText text={S.equipeB} delay={0.25} /></em></h2>
            </div>
            <div className="bbeauty-team">
              {pros.map((p, i) => (
                <motion.div key={p.nome} className="bbeauty-member"
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.55, delay: i * 0.08, ease: EASE }}>
                  {p.foto
                    /* eslint-disable-next-line @next/next/no-img-element */
                    ? <img className="bbeauty-member-foto" src={p.foto} alt={p.nome} loading="lazy" />
                    : <span className="m-mono">{p.nome[0]}</span>}
                  {p.cargo && <span className="bbeauty-member-role">{p.cargo}</span>}
                  <strong>{p.nome}</strong>
                  <small>{p.especialidade ?? S.profissional}</small>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      ),

      avaliacoes: cfg.layout?.reviews
        ? <LibrarySections ids={[cfg.layout.reviews]} ctx={elCtx} />
        : cfg.avaliacoes && (
        <section className="bbeauty-section">
          <div className="bbeauty-wrap">
            <FadeUp y={14}><span className="bbeauty-eyebrow bbeauty-eyebrow-solo">
              {S.reviewsEyebrow(cfg.cidade?.split("·")[0]?.trim() || cfg.nome)}
            </span></FadeUp>
            <FadeUp>
              <div className="bbeauty-rating-hero">
                <div className="big"><CountUp to={cfg.avaliacoes.nota} /></div>
                <div className="stars">★★★★★</div>
                <small>{S.reviewsReal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}</small>
              </div>
            </FadeUp>
            {cfg.avaliacoes.print && (
              <FadeUp>
                <div className="bbeauty-review-print">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cfg.avaliacoes.print} alt={S.recadoAlt} loading="lazy" />
                  <small>{S.recadoCliente}</small>
                </div>
              </FadeUp>
            )}
            {translatedPreview && <p style={{ fontSize: 12, opacity: .7, marginBottom: 16 }}>{siteMediaLabel("reviewTranslation", cfg.lang)}</p>}
            {(cfg.avaliacoes.itens?.length ?? 0) > 0 && (
              <FadeUp><ReviewMarquee itens={cfg.avaliacoes.itens!} ns="bbeauty" lang={cfg.lang} /></FadeUp>
            )}
          </div>
        </section>
      ),

      ig: <IgFeedStrip cfg={cfg} ns="bbeauty" S={S} />,

      contato: cfg.layout?.contact
        ? <LibrarySections ids={[cfg.layout.contact]} ctx={elCtx} />
        : (
      <section className="bbeauty-section" id="contato" style={{ paddingTop: 0 }}>
        <div className="bbeauty-wrap">
          <div className="bbeauty-section-head">
            <FadeUp y={16}><span className="bbeauty-eyebrow">{S.ondeEstamos}</span></FadeUp>
            <h2 className="bbeauty-h2"><RevealText text={S.esperamosA} /> <em><RevealText text={S.esperamosB} delay={0.25} /></em></h2>
          </div>
          <div className="bbeauty-contact">
            <FadeUp delay={0}>
              <Spotlight className="bbeauty-contact-card">
                <h3><MapPin size={17} /> {S.endereco}</h3>
                <p>{cfg.contato.endereco}</p>
                {cfg.contato.mapsUrl && (
                  <div className="bbeauty-contact-links">
                    <a href={cfg.contato.mapsUrl} target="_blank" rel="noopener">{S.abrirMaps} <ArrowRight size={13} /></a>
                  </div>
                )}
              </Spotlight>
            </FadeUp>
            {(cfg.horariosLabel?.length ?? 0) > 0 && (
              <FadeUp delay={0.1}>
                <Spotlight className="bbeauty-contact-card">
                  <h3><CalendarDays size={17} /> {S.horarios}</h3>
                  {(cfg.horariosLabel ?? []).map(([d, h]) => (
                    <div key={d} className="bbeauty-hours-line"><span>{d}</span><strong>{h}</strong></div>
                  ))}
                </Spotlight>
              </FadeUp>
            )}
            <FadeUp delay={0.2}>
              <Spotlight className="bbeauty-contact-card">
                <h3><Phone size={17} /> {S.contato}</h3>
                {cfg.contato.telefone && <p>{cfg.contato.telefone}</p>}
                <div className="bbeauty-contact-links">
                  {waNumber && <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener"><MessageCircle size={14} /> {S.chamarWa}</a>}
                  {igUrl(cfg.contato.instagram) && <a href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener"><Instagram size={14} /> @{igHandle(cfg.contato.instagram)}</a>}
                  {cfg.contato.telefone && <a href={`tel:${cfg.contato.telefone.replace(/\D/g, "")}`}><Phone size={14} /> {S.ligar}</a>}
                </div>
              </Spotlight>
            </FadeUp>
          </div>
        </div>
      </section>
        ),

      faq: (faqImagens.length > 0 || (cfg.faq?.length ?? 0) > 0) && (
        <section className="bbeauty-section" id="duvidas" style={{ paddingTop: 0 }}>
          <div className="bbeauty-wrap">
            <div className="bbeauty-section-head">
              <FadeUp y={16}><span className="bbeauty-eyebrow">{S.duvidas}</span></FadeUp>
              <h2 className="bbeauty-h2"><RevealText text={S.faqA} /> <em><RevealText text={S.faqB} delay={0.25} /></em></h2>
            </div>
            {faqImagens.length > 0 ? (
              <div className="bbeauty-duvidas">
                {faqImagens.map((src, i) => (
                  <motion.button key={i} type="button" className="bbeauty-duvida-card"
                    onClick={() => setLightbox(galeria.length + i)}
                    initial={reduced ? false : { opacity: 0, x: 40 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`${S.faqA} ${S.faqB} ${i + 1} / ${faqImagens.length}`} loading="lazy" />
                  </motion.button>
                ))}
              </div>
            ) : (
            <FadeUp>
              <div className="bbeauty-faq">
                {(cfg.faq ?? []).map((f, i) => (
                  <div key={i} className={`bbeauty-faq-item${faqOpen === i ? " open" : ""}`}>
                    <button onClick={() => setFaqOpen(faqOpen === i ? null : i)} aria-expanded={faqOpen === i}>
                      {f.q}<span className="faq-icon">+</span>
                    </button>
                    {/* Resposta sempre no DOM (abre via .open) — sem ela o
                        site editado não teria o texto pra exibir. */}
                    <div className="bbeauty-faq-answer"><p>{f.a}</p></div>
                  </div>
                ))}
              </div>
            </FadeUp>
            )}
          </div>
        </section>
      ),

      // Banner CTA — suprimido quando a composição já traz faixa de
      // CTA (cta.split/booking.bar).
      banner: !cfg.layout?.extras?.some((e) => e === "cta.split" || e === "booking.bar") && (galeria[0] || cfg.fotos.hero) && (
        <section className="bbeauty-banner" aria-label={ctaLabel}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="bbeauty-banner-bg" src={galeria[1] ?? galeria[0] ?? cfg.fotos.hero} alt="" aria-hidden loading="lazy" decoding="async" />
          <div className="bbeauty-banner-body">
            <FadeUp>
              <h2>{S.bannerTitle(vocab?.ctaEm ?? S.ctaEmFb)}</h2>
            </FadeUp>
            <FadeUp delay={0.1}>
              <CtaButton className="bbeauty-pill primary"><Sparkles size={15} /> {ctaLabel}</CtaButton>
            </FadeUp>
          </div>
        </section>
      ),
        };
        // Ordem das seções: config.layout.order (receita do nicho +
        // seed da regeneração). "extras" = a faixa inteira da library;
        // "x:<id>" = um elemento extra numa posição específica. Sites
        // antigos sem order caem na sequência clássica abaixo.
        const DEFAULT_ORDER = ["quickbook", "stats", "marquee", "sobre", "servicos", "ofertas", "moment", "galeria", "diferenciais", "equipe", "avaliacoes", "ig", "extras", "contato", "faq", "banner"];
        const order = (cfg.layout?.order?.length ? cfg.layout.order : DEFAULT_ORDER).filter((k) => k !== "extras" || (cfg.layout?.extras?.length ?? 0) > 0);
        return order.map((k) => k.startsWith("x:")
          ? <Fragment key={k}><LibrarySections ids={[k.slice(2)]} ctx={elCtx} /></Fragment>
          : k === "extras"
            ? <Fragment key={k}><LibrarySections ids={cfg.layout?.extras} ctx={elCtx} /></Fragment>
            : <Fragment key={k}>{SEC[k]}</Fragment>);
      })()}

      </div>{/* /.bbeauty-main */}

      {/* ---------- CTA flutuante — dentro de .bbeauty p/ herdar as vars do
          tema (no portal pro body elas se perdiam e ele saía sem estilo) ---------- */}
      <StickyCta ns="bbeauty" label={ctaLabel} waNumber={waNumber}
        onBook={ctaKind === "agendar" && bookingEnabled ? () => openBook() : undefined} />

      {/* ---------- FOOTER CINEMATOGRÁFICO ---------- */}
      <div className="bbeauty-footer-wrap" style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%)" }}>
        <footer className="bbeauty-footer">
          <div className="bbeauty-footer-aurora" aria-hidden />
          <div className="bbeauty-footer-grid" aria-hidden />
          <div className="bbeauty-footer-giant" ref={giantRef} aria-hidden>{giant}</div>

          <div className="bbeauty-footer-marquee" aria-hidden>
            <div className="bbeauty-marquee-track">
              {[0, 1].map((k) => (
                <span key={k} style={{ display: "flex", gap: 44 }}>
                  {marqueeItems.map((m, i) => (
                    <span key={i} style={{ display: "flex", gap: 44 }}>
                      <span>{m}</span><span className="sep">✦</span>
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </div>

          <div className="bbeauty-footer-body" ref={footBodyRef}>
            <h2 className="bbeauty-footer-h2">{S.footerA}<br /><em>{vocab?.ctaEm ?? S.ctaEmFb}</em></h2>
            <div className="bbeauty-footer-pills">
              <Magnetic><CtaButton className="bbeauty-pill primary"><Sparkles size={15} /> {ctaLabel}</CtaButton></Magnetic>
              {/* CTA primário já é WhatsApp ("zap") — pill solto seria duplicado. */}
              {ctaKind !== "zap" && waNumber && <Magnetic><a className="bbeauty-pill" href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener"><MessageCircle size={15} /> WhatsApp</a></Magnetic>}
              {cfg.contato.mapsUrl && <Magnetic><a className="bbeauty-pill" href={cfg.contato.mapsUrl} target="_blank" rel="noopener"><MapPin size={15} /> {S.comoChegar}</a></Magnetic>}
              {igUrl(cfg.contato.instagram) && <Magnetic><a className="bbeauty-pill" href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener"><Instagram size={15} /> Instagram</a></Magnetic>}
            </div>
          </div>

          <div className="bbeauty-footer-bar">
            <small>© {new Date().getFullYear()} {cfg.nome} · {S.direitos}</small>
            <div className="bbeauty-pill bbeauty-footer-craft">
              <small>{S.feitoCom}</small><span className="bbeauty-heart">♥</span><small>{S.por}</small><strong>SeekerAi</strong>
            </div>
            <Magnetic>
              <button className="bbeauty-pill bbeauty-footer-top" aria-label={S.voltarTopo}
                onClick={() => (lenisRef.current ? lenisRef.current.scrollTo(0) : window.scrollTo({ top: 0, behavior: "smooth" }))}>
                <ArrowUp size={17} />
              </button>
            </Magnetic>
          </div>
        </footer>
      </div>

      {/* ---------- WhatsApp flutuante ---------- */}
      {waNumber && (
        <a className="bbeauty-wa-float" href={`https://wa.me/${waNumber}?text=${encodeURIComponent(S.waFloatMsg(cfg.nome))}`}
          target="_blank" rel="noopener" aria-label={S.chamarWa}>
          <MessageCircle size={26} />
        </a>
      )}

      {/* ---------- Modal de agendamento ---------- */}
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {bookOpen && (
            <motion.div className="bbeauty-book-modal-bg" data-palette={paleta} style={themeVars}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setBookOpen(false)}>
              <motion.div className="bbeauty-booking-card bbeauty-book-modal"
                initial={{ opacity: 0, y: 42, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 30, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                onClick={(e) => e.stopPropagation()}>
                <button className="bbeauty-modal-close" aria-label={S.fechar} onClick={() => setBookOpen(false)}><X size={17} /></button>
                <div className="bbeauty-book-modal-head">
                  <span className="bbeauty-eyebrow">{S.agendamento}</span>
                  <h2 className="bbeauty-modal-h2">{S.reserveA} <em>{S.reserveB}</em></h2>
                </div>
                <div className="bbeauty-steps">{Array.from({ length: stepsTotal }).map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>

                <AnimatePresence mode="wait">
                  <motion.div key={step}
                    initial={{ opacity: 0, x: reduced ? 0 : 26 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: reduced ? 0 : -26 }}
                    transition={{ duration: 0.3, ease: EASE }}>

                    {step === 0 && (
                      <>
                        <h3 className="bbeauty-step-title">{S.stepServico}</h3>
                        <div className="bbeauty-pick-grid">
                          {cfg.servicos.map((s) => (
                            <button key={s.nome} className={`bbeauty-pick${bk.servico?.nome === s.nome ? " on" : ""}`}
                              onClick={() => setBk((b) => ({ ...b, servico: s, hora: null }))}>
                              <strong>{s.nome}</strong>
                              <small>{s.categoria ?? ""}{s.duracaoMin ? ` · ~${s.duracaoMin} min` : ""}{s.preco ? ` · ${money.format(s.preco)}` : ""}</small>
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {hasPros && step === 1 && (
                      <>
                        <h3 className="bbeauty-step-title">{S.stepProf}</h3>
                        <div className="bbeauty-pick-grid">
                          <button className={`bbeauty-pick${bk.profissional === S.semPref ? " on" : ""}`}
                            onClick={() => setBk((b) => ({ ...b, profissional: S.semPref }))}>
                            <strong>{S.semPref}</strong><small>{S.primeiraDisp}</small>
                          </button>
                          {pros.map((p) => (
                            <button key={p.nome} className={`bbeauty-pick${bk.profissional === p.nome ? " on" : ""}`}
                              onClick={() => setBk((b) => ({ ...b, profissional: p.nome }))}>
                              <strong>{p.nome}</strong><small>{p.especialidade ?? S.profissional}</small>
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {step === dataStep && (
                      <>
                        <h3 className="bbeauty-step-title">{hasPros ? "3" : "2"}. {S.stepData}</h3>
                        <div className="bbeauty-days">
                          {dias.map(({ d, aberto }) => (
                            <button key={d.toISOString()} disabled={!aberto}
                              className={`bbeauty-day${bk.data?.toDateString() === d.toDateString() ? " on" : ""}${aberto ? "" : " off"}`}
                              onClick={() => aberto && setBk((b) => ({ ...b, data: d, hora: null }))}>
                              <div className="dow">{dows[d.getDay()]}</div>
                              <div className="num">{d.getDate()}</div>
                              <div className="mon">{fmtDia.format(d).split(" ")[2] ?? ""}</div>
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {step === horaStep && (
                      <>
                        <h3 className="bbeauty-step-title">{hasPros ? "4" : "3"}. {S.stepHora}</h3>
                        {slots.length === 0
                          ? <p className="bbeauty-book-error">{S.semHorarios}</p>
                          : <div className="bbeauty-slots">
                              {slots.map((h) => (
                                <button key={h} className={`bbeauty-slot${bk.hora === h ? " on" : ""}`}
                                  onClick={() => setBk((b) => ({ ...b, hora: h }))}>{h}</button>
                              ))}
                            </div>}
                      </>
                    )}

                    {step === finalStep && (
                      <>
                        <h3 className="bbeauty-step-title">{hasPros ? "5" : "4"}. {S.stepConfirma}</h3>
                        <dl className="bbeauty-summary">
                          <div><dt>{S.sumServico}</dt><dd>{bk.servico?.nome}{bk.servico?.preco ? ` — ${money.format(bk.servico.preco)}` : ""}</dd></div>
                          {bk.profissional && bk.profissional !== S.semPref && <div><dt>{S.sumProf}</dt><dd>{bk.profissional}</dd></div>}
                          <div><dt>{S.sumData}</dt><dd>{dataLabel}</dd></div>
                          <div><dt>{S.sumHora}</dt><dd>{bk.hora}</dd></div>
                        </dl>
                        <div className="bbeauty-field">
                          <label htmlFor="bk-nome">{S.seuNome}</label>
                          <input id="bk-nome" value={bk.nome} onChange={(e) => setBk((b) => ({ ...b, nome: e.target.value }))} placeholder={S.nomePh} />
                        </div>
                        <div className="bbeauty-field">
                          <label htmlFor="bk-tel">{S.seuWhats}</label>
                          <input id="bk-tel" type="tel" value={bk.telefone} onChange={(e) => setBk((b) => ({ ...b, telefone: e.target.value }))} placeholder={S.telPh} />
                        </div>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>

                {erro && <p className="bbeauty-book-error">{erro}</p>}
                <div className="bbeauty-book-actions">
                  {step > 0
                    ? <button className="bbeauty-btn-back" onClick={back}><ArrowLeft size={13} style={{ verticalAlign: -2 }} /> {S.voltar}</button>
                    : <span />}
                  <button className="bbeauty-btn bbeauty-btn-primary" onClick={next}>
                    {step === finalStep ? <><MessageCircle size={15} /> {S.enviarWhats}</> : <>{S.continuar} <ArrowRight size={15} /></>}
                  </button>
                </div>
                <p className="bbeauty-book-msg">{S.bookMsg}</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* ---------- Modal "Visite-nos" (nichos de loja/mercado) ---------- */}
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {visitOpen && (
            <motion.div className="bbeauty-book-modal-bg" data-palette={paleta} style={themeVars}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setVisitOpen(false)}>
              <motion.div className="bbeauty-booking-card bbeauty-book-modal bbeauty-visit-modal"
                initial={{ opacity: 0, y: 42, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 30, scale: 0.97 }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                onClick={(e) => e.stopPropagation()}>
                <button className="bbeauty-modal-close" aria-label={S.fechar} onClick={() => setVisitOpen(false)}><X size={17} /></button>
                <div className="bbeauty-book-modal-head">
                  <span className="bbeauty-eyebrow">{S.visitEyebrow}</span>
                  <h2 className="bbeauty-modal-h2">{S.visitTitle(noLugar).replace(noLugar, "").trim()} <em>{noLugar}</em></h2>
                </div>
                {cfg.contato.endereco && (
                  <p className="bbeauty-visit-line"><MapPin size={15} />{cfg.contato.endereco}</p>
                )}
                {(cfg.horariosLabel?.length ?? 0) > 0 && (
                  <div className="bbeauty-visit-hours">
                    {(cfg.horariosLabel ?? []).map(([d, h]) => (
                      <div key={d} className="bbeauty-hours-line"><span>{d}</span><strong>{h}</strong></div>
                    ))}
                  </div>
                )}
                <div className="bbeauty-visit-actions">
                  {cfg.contato.mapsUrl && (
                    <a className="bbeauty-pill primary" href={cfg.contato.mapsUrl} target="_blank" rel="noopener noreferrer">
                      <MapPin size={15} /> {S.tracaRota}
                    </a>
                  )}
                  {waNumber && (
                    <a className="bbeauty-pill" href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer">
                      <MessageCircle size={15} /> WhatsApp
                    </a>
                  )}
                  {telHref && <a className="bbeauty-pill" href={telHref}><Phone size={15} /> {S.ligarShort}</a>}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* ---------- Lightbox (portal + swipe + setas) ---------- */}
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {lightbox !== null && lightboxImgs[lightbox] && (
            <motion.div className="bbeauty-lightbox" data-palette={paleta} style={themeVars}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setLightbox(null)}>
              <motion.img key={lightbox} src={lightboxImgs[lightbox]} alt={`${cfg.nome} — imagem ${lightbox + 1}`}
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 28 }}
                drag={lightboxImgs.length > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.16}
                onDragEnd={(_, info) => {
                  const swipe = Math.abs(info.offset.x) > 60 || Math.abs(info.velocity.x) > 450;
                  if (!swipe) return;
                  setLightbox(info.offset.x < 0
                    ? (lightbox + 1) % lightboxImgs.length
                    : (lightbox - 1 + lightboxImgs.length) % lightboxImgs.length);
                }}
                whileDrag={{ cursor: "grabbing" }}
                style={{ touchAction: "pan-y", cursor: lightboxImgs.length > 1 ? "grab" : "default" }}
                onClick={(e) => e.stopPropagation()} />
              <span className="bbeauty-lightbox-cap">
                {cfg.nome} · {lightbox + 1}/{lightboxImgs.length}
                {lightboxImgs.length > 1 && <em className="bbeauty-lightbox-swipe">{S.arraste}</em>}
              </span>
              {lightboxImgs.length > 1 && (
                <>
                  <button className="bbeauty-lightbox-nav prev" aria-label={S.anterior}
                    onClick={(e) => { e.stopPropagation(); setLightbox((lightbox - 1 + lightboxImgs.length) % lightboxImgs.length); }}>
                    <ArrowLeft size={18} />
                  </button>
                  <button className="bbeauty-lightbox-nav next" aria-label={S.proxima}
                    onClick={(e) => { e.stopPropagation(); setLightbox((lightbox + 1) % lightboxImgs.length); }}>
                    <ArrowRight size={18} />
                  </button>
                </>
              )}
              <button className="bbeauty-lightbox-close" aria-label={S.fechar} onClick={() => setLightbox(null)}><X size={18} /></button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* Ilha de dados + runtime estático (data-keep): reanimam o doc
          editado sem o React — menu, FAQ, lightbox e agendamento. */}
      <script
        type="application/json" id="skr-cfg" data-keep
        dangerouslySetInnerHTML={{ __html: siteRuntimeJson(cfg, "bbeauty") }}
      />
      <script src="/site-runtime.js" data-keep defer />
    </div>
  );
}
