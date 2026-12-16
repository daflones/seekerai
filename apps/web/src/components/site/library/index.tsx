"use client";

/* Biblioteca de elementos componíveis dos sites — o motor de layout
   (config.layout) monta páginas a partir daqui. Todos os elementos são
   tema-agnósticos: consomem as vars --el-* que cada tema mapeia do seu
   kit (barbearia → --bs-*, beleza → --bb-*). Interações: TiltCard,
   PointerParallax, InView, CursorTrail — motion.tsx. */

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight, ChevronLeft, ChevronRight, Clock3, Instagram,
  Sparkles, Star, X, Zap,
} from "lucide-react";
import type { SiteConfig, SiteServico } from "@/lib/sites";
import { igHandle, igUrl } from "@/lib/app-client";
import { CountUp, toMin } from "../primitives";
import { siteStrings } from "../site-i18n";
import { CursorTrail, InView, PointerParallax, TiltCard } from "./motion";

export interface ElCtx {
  cfg: SiteConfig;
  S: ReturnType<typeof siteStrings>;
  money: Intl.NumberFormat;
  locale: string;
  onBook?: (s?: SiteServico) => void;
}

const wrap = (cls: string, children: React.ReactNode, pad = true, id?: string) => (
  <section className={`el-sec ${cls}`} id={id}>
    <div className={`el-wrap${pad ? "" : " el-wrap-full"}`}>{children}</div>
  </section>
);

const eyebrow = (label: React.ReactNode) => <span className="el-eyebrow">{label}</span>;
const h2 = (a: string, b?: string) => (
  <h2 className="el-h2">{a} {b ? <em>{b}</em> : null}</h2>
);

/* ------------------------------------------------------------------
   showcase.spotlight — VITRINE INTERATIVA (o pedido da loja de roupa):
   grade de itens → clique abre o palco; a peça "vem pra perto" com
   tilt 3D + glare seguindo o cursor; ficha com nome/desc/preço/CTA.
------------------------------------------------------------------ */
export function Showcase({ ctx }: { ctx: ElCtx }) {
  const { cfg, S, money } = ctx;
  const items = (cfg.servicos ?? []).filter((s) => s.foto).slice(0, 8);
  const [open, setOpen] = useState<number | null>(null);
  const cur = open !== null ? items[open] : null;
  const nav = useCallback((d: number) => {
    setOpen((o) => (o === null ? o : (o + d + items.length) % items.length));
  }, [items.length]);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") nav(1);
      if (e.key === "ArrowLeft") nav(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, nav]);
  if (items.length < 2) return null;
  return wrap("el-showcase", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {cfg.vocab?.servicosLabel ?? S.portfolioEyebrow}</>)}
        {h2(cfg.vocab?.servicosTitle ?? S.trabalhosA, cfg.vocab?.servicosEm ?? S.emDestaque)}
      </div>
      <div className="el-showcase-grid">
        {items.map((s, i) => (
          <InView key={i} delay={i * 60}>
            <button type="button" className="el-show-card" onClick={() => setOpen(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.foto!} alt={s.nome} loading="lazy" decoding="async" />
              <span className="el-show-tag">{s.badge ?? s.categoria ?? ""}</span>
              <span className="el-show-meta">
                <strong>{s.nome}</strong>
                {s.preco ? <em>{money.format(s.preco)}</em> : null}
              </span>
            </button>
          </InView>
        ))}
      </div>
      {cur && (
        <div className="el-stage" role="dialog" aria-modal="true" aria-label={cur.nome} onClick={() => setOpen(null)}>
          <button className="el-stage-x" aria-label="Fechar" onClick={() => setOpen(null)}><X size={18} /></button>
          <button className="el-stage-nav prev" aria-label="Anterior" onClick={(e) => { e.stopPropagation(); nav(-1); }}><ChevronLeft size={20} /></button>
          <div className="el-stage-body" onClick={(e) => e.stopPropagation()}>
            <TiltCard max={7} className="el-stage-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cur.foto!} alt={cur.nome} />
            </TiltCard>
            <div className="el-stage-info">
              {cur.categoria && <span className="el-stage-cat">{cur.categoria}</span>}
              <h3>{cur.nome}</h3>
              {cur.descricao && <p>{cur.descricao}</p>}
              <div className="el-stage-meta">
                {cur.duracaoMin ? <span><Clock3 size={13} /> {cur.duracaoMin} min</span> : null}
                {cur.precoDe ? <s>{money.format(cur.precoDe)}</s> : null}
                {cur.preco ? <strong>{money.format(cur.preco)}</strong> : null}
              </div>
              {ctx.onBook && (
                <button type="button" className="el-cta" onClick={() => { setOpen(null); ctx.onBook!(cur); }}>
                  {cfg.vocab?.ctaLabel ?? S.ctaAgendar} <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
          <button className="el-stage-nav next" aria-label="Próximo" onClick={(e) => { e.stopPropagation(); nav(1); }}><ChevronRight size={20} /></button>
        </div>
      )}
    </>
  ));
}

/* ------------------------------------------------------------------
   media.lookbook — trilho horizontal com snap: "looks"/fotos grandes
   deslizando, marcadores por item (scroll-driven markers no CSS).
------------------------------------------------------------------ */
export function LookbookRail({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const fotos = (cfg.igFeed?.length ? cfg.igFeed : cfg.fotos.galeria).slice(0, 8);
  if (fotos.length < 3) return null;
  return wrap("el-look", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {S.portfolioEyebrow}</>)}
        {h2(S.trabalhosA, S.emDestaque)}
      </div>
      <div className="el-look-rail">
        {fotos.map((f, i) => (
          <figure key={i} className="el-look-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f} alt="" loading="lazy" decoding="async" />
            <figcaption>{String(i + 1).padStart(2, "0")}</figcaption>
          </figure>
        ))}
      </div>
    </>
  ), false);
}

/* ------------------------------------------------------------------
   media.beforeafter — slider de comparação arrastável (touch+mouse).
   Par vem de cfg.compare [antes, depois]; sem par → não renderiza.
------------------------------------------------------------------ */
export function BeforeAfter({ ctx }: { ctx: ElCtx }) {
  const pair = ctx.cfg.compare;
  const [pct, setPct] = useState(50);
  const ref = (el: HTMLDivElement | null) => {
    if (!el || (el as { _ba?: boolean })._ba) return;
    (el as { _ba?: boolean })._ba = true;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      setPct(Math.min(98, Math.max(2, ((e.clientX - r.left) / r.width) * 100)));
    };
    let dragging = false;
    el.addEventListener("pointerdown", (e) => { dragging = true; el.setPointerCapture(e.pointerId); move(e); });
    el.addEventListener("pointermove", (e) => dragging && move(e));
    el.addEventListener("pointerup", () => { dragging = false; });
    el.addEventListener("pointercancel", () => { dragging = false; });
  };
  if (!pair?.[0] || !pair[1]) return null;
  return wrap("el-ba", (
    <div ref={ref} className="el-ba-frame" style={{ ["--ba" as string]: `${pct}%` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="el-ba-b" src={pair[1]} alt="" loading="lazy" />
      <div className="el-ba-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pair[0]} alt="" loading="lazy" />
      </div>
      <span className="el-ba-handle" aria-hidden="true" />
      <span className="el-ba-tag a">Antes</span>
      <span className="el-ba-tag b">Depois</span>
    </div>
  ));
}

/* ------------------------------------------------------------------
   index.hover — índice editorial: linhas de texto gigantes com a foto
   do item seguindo o cursor (padrão de sites de arquitetura/modas).
------------------------------------------------------------------ */
export function CursorIndex({ ctx }: { ctx: ElCtx }) {
  const { cfg, S, money } = ctx;
  const items = (cfg.servicos ?? []).slice(0, 8);
  const [hot, setHot] = useState<number | null>(null);
  if (items.length < 3) return null;
  return (
    <CursorTrail imgs={[]} className="el-sec el-index">
      <div className="el-wrap">
        <div className="el-head">
          {eyebrow(<><Sparkles size={11} /> {S.servicosEyebrow}</>)}
          {h2(S.oQueFazemosA, S.deMelhorB)}
        </div>
        <ul className="el-index-list">
          {items.map((s, i) => (
            <li key={i}
              onPointerEnter={() => setHot(i)}
              onPointerLeave={() => setHot(null)}>
              {ctx.onBook
                ? (
                  <button type="button" className="el-index-row" onClick={() => ctx.onBook!(s)}>
                    <span className="el-index-n">{String(i + 1).padStart(2, "0")}</span>
                    <span className="el-index-name">{s.nome}</span>
                    <span className="el-index-price">{s.preco ? money.format(s.preco) : ""}</span>
                    <ArrowRight className="el-index-arrow" size={18} />
                  </button>
                )
                : (
                  <div className="el-index-row">
                    <span className="el-index-n">{String(i + 1).padStart(2, "0")}</span>
                    <span className="el-index-name">{s.nome}</span>
                    <span className="el-index-price">{s.preco ? money.format(s.preco) : ""}</span>
                  </div>
                )}
              {s.foto && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img className={`el-index-img${hot === i ? " on" : ""}`} src={s.foto} alt="" aria-hidden="true" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </CursorTrail>
  );
}

/* ------------------------------------------------------------------
   menu.board — cardápio editorial: linhas com líder pontilhado até o
   preço, por categoria (restaurante/café/padaria — padrão Qissa/LPD).
------------------------------------------------------------------ */
export function MenuBoard({ ctx }: { ctx: ElCtx }) {
  const { cfg, S, money } = ctx;
  const servicos = cfg.servicos ?? [];
  const cats = [...new Map(servicos.map((s) => [s.categoria ?? S.catFallback, s.categoria ?? S.catFallback])).values()];
  if (servicos.length < 3) return null;
  return wrap("el-menu", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {cfg.vocab?.servicosLabel ?? S.servicosEyebrow}</>)}
        {h2(cfg.vocab?.servicosTitle ?? S.servicosTitleFb, S.momentoFb)}
      </div>
      <div className="el-menu-cols">
        {cats.map((cat) => (
          <div key={cat} className="el-menu-cat">
            <h3>{cat}</h3>
            <ul>
              {servicos.filter((s) => (s.categoria ?? S.catFallback) === cat).map((s, i) => (
                <li key={i}>
                  <div className="el-menu-line">
                    <strong>{s.nome}</strong>
                    <span className="el-menu-dots" />
                    {s.precoDe && <s className="el-menu-old">{money.format(s.precoDe)}</s>}
                    <em>{s.preco ? money.format(s.preco) : ""}</em>
                  </div>
                  {s.descricao && <p>{s.descricao}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="el-menu-note">{S.serviceNote}</p>
      {ctx.onBook && (
        <div style={{ marginTop: 26 }}>
          <button type="button" className="el-cta" onClick={() => ctx.onBook!()}>
            {cfg.vocab?.ctaLabel ?? S.ctaAgendar} <ArrowRight size={14} />
          </button>
        </div>
      )}
    </>
  ));
}

/* ------------------------------------------------------------------
   pricing.tiers — planos/pacotes lado a lado com âncora "mais popular"
   (padrão fitness/clínicas/estética). Usa ofertas quando existirem.
------------------------------------------------------------------ */
export function PricingTiers({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const ofertas = (cfg.ofertas ?? []).slice(0, 4);
  if (ofertas.length < 2) return null;
  const hotIdx = ofertas.findIndex((o) => o.tag) ?? 1;
  return wrap("el-tiers", (
    <>
      <div className="el-head">
        {eyebrow(<><Zap size={11} /> {S.ofertasEyebrow}</>)}
        {h2(S.ofertas, "")}
      </div>
      <div className="el-tiers-grid">
        {ofertas.map((o, i) => (
          <InView key={i} delay={i * 70}>
            <div className={`el-tier${i === (hotIdx >= 0 ? hotIdx : 0) ? " hot" : ""}`}>
              {o.tag && <span className="el-tier-tag">{o.tag}</span>}
              <h3>{o.titulo}</h3>
              {o.texto && <p>{o.texto}</p>}
              {ctx.onBook && (
                <button type="button" className="el-cta ghost" onClick={() => ctx.onBook!()}>
                  {cfg.vocab?.ctaLabel ?? S.ctaAgendar}
                </button>
              )}
            </div>
          </InView>
        ))}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   info.hours — "aberto agora" ao vivo + tabela compacta da semana.
   Computa o status no cliente a partir de cfg.horarios.
------------------------------------------------------------------ */
export function HoursStatus({ ctx }: { ctx: ElCtx }) {
  const { cfg, S, locale } = ctx;
  const rows = cfg.horariosLabel ?? [];
  const [open, setOpen] = useState<boolean | null>(null);
  const todayName = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(new Date()).toLowerCase();
  useEffect(() => {
    const calc = () => {
      const now = new Date();
      const wins = cfg.horarios?.[String(now.getDay())];
      if (!wins?.length) return setOpen(cfg.horarios ? false : null);
      const cur = now.getHours() * 60 + now.getMinutes();
      setOpen(wins.some(([a, b]) => cur >= toMin(a) && cur < toMin(b)));
    };
    calc();
    const t = setInterval(calc, 60_000);
    return () => clearInterval(t);
  }, [cfg.horarios]);
  if (!rows.length) return null;
  return wrap("el-hours", (
    <div className="el-hours-card">
      <div className="el-hours-status">
        <span className={`el-dot${open === true ? " on" : open === false ? " off" : ""}`} />
        <strong>{open === true ? S.openNow : open === false ? S.closedNow : S.horarios}</strong>
      </div>
      <ul className="el-hours-list">
        {rows.map(([d, h]) => (
          <li key={d} className={d.toLowerCase() === todayName ? "today" : ""}>
            <span>{d}</span><em>{h}</em>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/* ------------------------------------------------------------------
   story.manifesto — linha-manifesto gigante, reveal palavra a palavra
   (padrão Obsidian tattoo: "tatuagem é pra sempre").
------------------------------------------------------------------ */
export function Manifesto({ ctx }: { ctx: ElCtx }) {
  const { cfg } = ctx;
  const text = cfg.historia?.titulo ?? cfg.historia?.paragrafos?.[0]?.split(".")[0] ?? cfg.tagline ?? "";
  if (!text) return null;
  const words = text.split(/\s+/).filter(Boolean);
  return wrap("el-mani", (
    <p className="el-mani-line">
      {words.map((w, i) => (
        <span key={i} className="el-mani-w" style={{ ["--i" as string]: i }}>{w} </span>
      ))}
    </p>
  ));
}

/* ------------------------------------------------------------------
   team.roster — elenco em linhas hairline: nome + especialidade + IG
   (padrão "artist roster" de estúdio de tattoo).
------------------------------------------------------------------ */
export function RosterList({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const pros = (cfg.profissionais ?? []).slice(0, 6);
  if (!pros.length) return null;
  return wrap("el-roster", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {S.equipeEyebrow}</>)}
        {h2(S.equipeA, S.equipeB)}
      </div>
      <ul className="el-roster-list">
        {pros.map((p, i) => (
          <li key={i} className="el-roster-row">
            {p.foto
              /* eslint-disable-next-line @next/next/no-img-element */
              ? <img src={p.foto} alt={p.nome} loading="lazy" />
              : <span className="el-roster-mono">{p.nome[0]}</span>}
            <span className="el-roster-name">{p.nome}</span>
            <span className="el-roster-role">{p.especialidade ?? p.cargo ?? S.profissional}</span>
            {cfg.contato.instagram && igUrl(cfg.contato.instagram) && (
              <a className="el-roster-ig" href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener">
                <Instagram size={13} /> {igHandle(cfg.contato.instagram)}
              </a>
            )}
          </li>
        ))}
      </ul>
    </>
  ));
}

/* ------------------------------------------------------------------
   proof.spotlight — avaliações em destaque com tilt 3D ao ponteiro
   (padrão "3D parallax testimonials").
------------------------------------------------------------------ */
export function ReviewsSpotlight({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const itens = (cfg.avaliacoes?.itens ?? []).slice(0, 3);
  if (!itens.length) return null;
  return wrap("el-rev", (
    <>
      <div className="el-head">
        {eyebrow(<><Star size={11} /> {S.reviewsEyebrow(cfg.cidade?.split("·")[0]?.trim() || cfg.nome)}</>)}
        {cfg.avaliacoes?.nota && (
          <div className="el-rev-score">
            <CountUp to={cfg.avaliacoes.nota} />
            <span className="stars">★★★★★</span>
            <small>{S.reviewsReal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}</small>
          </div>
        )}
      </div>
      <div className="el-rev-grid">
        {itens.map((r, i) => (
          <TiltCard key={i} max={6} className="el-rev-card">
            <span className="stars">{"★".repeat(r.nota ?? 5)}</span>
            <p>“{r.texto}”</p>
            <footer>
              {r.foto
                /* eslint-disable-next-line @next/next/no-img-element */
                ? <img src={r.foto} alt="" loading="lazy" />
                : <span className="el-rev-mono">{r.autor[0]}</span>}
              <strong>{r.autor}</strong>
              {r.quando && <small>{r.quando}</small>}
            </footer>
          </TiltCard>
        ))}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   info.steps — "como funciona" em 3 passos numerados (gym/clinic/auto —
   tira o medo do primeiro contato).
------------------------------------------------------------------ */
export function StepsFlow({ ctx }: { ctx: ElCtx }) {
  const { S } = ctx;
  const steps = [
    { n: "01", t: S.stepHow1T ?? "Escolha o serviço", p: S.stepHow1P ?? "Veja o que faz sentido pra você no cardápio de serviços." },
    { n: "02", t: S.stepHow2T ?? "Agende pelo WhatsApp", p: S.stepHow2P ?? "Dois toques e a confirmação chega direto no seu WhatsApp." },
    { n: "03", t: S.stepHow3T ?? "Só aparecer", p: S.stepHow3P ?? "Chegue no horário marcado — o resto é com a gente." },
  ];
  return wrap("el-steps", (
    <ol className="el-steps-row">
      {steps.map((s, i) => (
        <InView key={i} delay={i * 90}>
          <li className="el-step">
            <span className="el-step-n">{s.n}</span>
            <strong>{s.t}</strong>
            <p>{s.p}</p>
          </li>
        </InView>
      ))}
    </ol>
  ));
}

/* ------------------------------------------------------------------
   text.maskvideo — headline gigante preenchida pelo reel/foto do lugar
   (background-clip: text — padrão Le Pain Quotidien "masked type").
------------------------------------------------------------------ */
export function MaskHeadline({ ctx }: { ctx: ElCtx }) {
  const { cfg } = ctx;
  const vid = cfg.videos?.find((v) => v.destaque) ?? cfg.videos?.[0];
  const img = cfg.fotos.hero ?? cfg.fotos.galeria[0];
  const text = (cfg.vocab?.marquee ?? cfg.tagline ?? cfg.nome).split(/[.!]/)[0];
  if (!text) return null;
  return (
    <section className="el-sec el-mask">
      {vid ? (
        <video className="el-mask-media" src={`${vid.src}#t=0.08`} autoPlay muted loop playsInline preload="metadata" />
      ) : img ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img className="el-mask-media" src={img} alt="" loading="lazy" />
      ) : null}
      <h2 className="el-mask-h">{text}</h2>
    </section>
  );
}

/* ------------------------------------------------------------------
   media.filmstrip — filme contínuo de fotos reais correndo (marquee
   fotográfico — funciona em doc estático, CSS puro).
------------------------------------------------------------------ */
export function FilmStrip({ ctx }: { ctx: ElCtx }) {
  const fotos = (ctx.cfg.igFeed?.length ? ctx.cfg.igFeed : ctx.cfg.fotos.galeria).slice(0, 10);
  if (fotos.length < 4) return null;
  return (
    <div className="el-film" aria-hidden="true">
      <div className="el-film-track">
        {[0, 1].map((k) => (
          <div key={k} className="el-film-set">
            {fotos.map((f, i) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img key={i} src={f} alt="" loading="lazy" decoding="async" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
   hero.orbit — chips de mídia flutuando ao redor do nome com parallax
   de ponteiro em profundidades diferentes (padrão "zero-gravity hero").
------------------------------------------------------------------ */
export function HeroOrbit({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const chips = [
    ...(cfg.igFeed ?? cfg.fotos.galeria).slice(0, 3),
    ...(cfg.fotos.hero ? [cfg.fotos.hero] : []),
  ].slice(0, 4);
  return (
    <PointerParallax className="el-sec el-orbit" strength={42}>
      <h2 className="el-orbit-name">{cfg.marca || cfg.nome}</h2>
      <p className="el-orbit-tag">{cfg.tagline ?? S.heroDesc}</p>
      {chips.map((src, i) => (
        <span key={i} className={`el-orbit-chip c${i + 1}`} data-depth={(0.25 + i * 0.18).toFixed(2)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" loading="lazy" decoding="async" />
        </span>
      ))}
      {ctx.onBook && (
        <button type="button" className="el-cta el-orbit-cta" onClick={() => ctx.onBook!()}>
          {cfg.vocab?.ctaLabel ?? S.ctaAgendar}
        </button>
      )}
    </PointerParallax>
  );
}

/* ------------------------------------------------------------------
   showcase.carousel — vitrine em coverflow: cards grandes com snap,
   laterais recuadas em perspectiva (drag/scroll + setas). Clique abre
   o booking/whatsapp direto — é a seção de serviços quando vira
   layout.services.
------------------------------------------------------------------ */
export function ShowcaseCarousel({ ctx }: { ctx: ElCtx }) {
  const { cfg, S, money } = ctx;
  const items = (cfg.servicos ?? []).filter((s) => s.foto).slice(0, 8);
  const [i, setI] = useState(0);
  const n = items.length;
  if (n < 2) return null;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const cur = items[i];
  return wrap("el-cflow", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {cfg.vocab?.servicosLabel ?? S.portfolioEyebrow}</>)}
        {h2(cfg.vocab?.servicosTitle ?? S.trabalhosA, cfg.vocab?.servicosEm ?? S.emDestaque)}
      </div>
      <div className="el-cflow-stage">
        {items.map((s, k) => {
          const d = Math.min(Math.max(k - i, -2), 2);
          const wrapd = Math.abs(k - i) > n / 2 ? (k - i > 0 ? k - i - n : k - i + n) : d;
          return (
            <button key={k} type="button"
              className={`el-cflow-card${wrapd === 0 ? " on" : ""}`}
              style={{ ["--d" as string]: wrapd }}
              onClick={() => (wrapd === 0 ? ctx.onBook?.(s) : setI(k))}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.foto!} alt={s.nome} loading="lazy" decoding="async" />
              <span className="el-cflow-meta">
                <strong>{s.nome}</strong>
                {s.preco ? <em>{money.format(s.preco)}</em> : null}
              </span>
            </button>
          );
        })}
        <button type="button" className="el-cflow-nav prev" onClick={() => go(-1)} aria-label={S.anterior}>
          <ChevronLeft size={20} />
        </button>
        <button type="button" className="el-cflow-nav next" onClick={() => go(1)} aria-label={S.proxima}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="el-cflow-foot">
        <span className="el-cflow-count">{String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
        {cur?.descricao && <p>{cur.descricao}</p>}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   grid.bento — bento grid: foto grande + diferenciais + stat tile +
   CTA tile (padrão Bettr Academy tab/bento — conteúdo que nunca
   aparece no esqueleto: diferenciais reais do lugar).
------------------------------------------------------------------ */
export function BentoGrid({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const difs = (cfg.diferenciais ?? []).slice(0, 3);
  const foto = cfg.igFeed?.[1] ?? cfg.fotos.galeria[1] ?? cfg.fotos.hero;
  const stat = cfg.avaliacoes?.nota
    ? { v: `★ ${cfg.avaliacoes.nota}`, l: S.reviewsReal(cfg.avaliacoes.total, cfg.avaliacoes.fonte) }
    : cfg.social?.seguidores
      ? { v: `${Math.round(cfg.social.seguidores / 100) / 10}K`, l: S.statsSeguidores }
      : null;
  if (difs.length < 2 || !foto) return null;
  return wrap("el-bento", (
    <>
      <div className="el-head">
        {eyebrow(<><Sparkles size={11} /> {cfg.vocab?.rotulo ?? S.portfolioEyebrow}</>)}
        {h2(S.deOndeViemos ?? "", "")}
      </div>
      <div className="el-bento-grid">
        <InView className="el-bento-cell el-bento-foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} alt="" loading="lazy" decoding="async" />
        </InView>
        {difs.map((d, i) => (
          <InView key={i} delay={i * 80} className={`el-bento-cell el-bento-txt t${i}`}>
            <span className="el-bento-n">{String(i + 1).padStart(2, "0")}</span>
            <p>{d}</p>
          </InView>
        ))}
        {stat && (
          <InView delay={120} className="el-bento-cell el-bento-stat">
            <strong>{stat.v}</strong>
            <small>{stat.l}</small>
          </InView>
        )}
        {ctx.onBook && (
          <InView delay={160} className="el-bento-cell el-bento-cta">
            <button type="button" className="el-cta" onClick={() => ctx.onBook!()}>
              {cfg.vocab?.ctaLabel ?? S.ctaAgendar} <ArrowRight size={14} />
            </button>
          </InView>
        )}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   deals.stack — ofertas/promos em pilha sticky (Bettr Academy stack
   cards): cada card sobe e cobre o anterior conforme rola.
------------------------------------------------------------------ */
export function DealsStack({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const ofertas = (cfg.ofertas ?? []).slice(0, 4);
  if (ofertas.length < 2) return null;
  return wrap("el-deals", (
    <>
      <div className="el-head">
        {eyebrow(<><Zap size={11} /> {S.ofertasEyebrow}</>)}
        {h2(cfg.vocab?.ofertasTitle ?? S.ofertas, "")}
      </div>
      <div className="el-deals-stack">
        {ofertas.map((o, i) => (
          <div key={i} className="el-deal-card" style={{ top: `calc(16vh + ${i * 26}px)`, zIndex: i + 1 }}>
            <span className="el-deal-tag">{o.tag ?? `${String(i + 1).padStart(2, "0")}`}</span>
            <div className="el-deal-body">
              <h3>{o.titulo}</h3>
              {o.texto && <p>{o.texto}</p>}
              {ctx.onBook && (
                <button type="button" className="el-cta" onClick={() => ctx.onBook!()}>
                  {S.dealQuero ?? cfg.vocab?.ctaLabel ?? S.ctaAgendar} <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   cta.split — fechamento: foto do lugar de um lado, chamada + CTA do
   outro (editorial de hotelaria — a "última porta" antes do contato).
------------------------------------------------------------------ */
export function SplitCta({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const foto = cfg.igFeed?.[2] ?? cfg.fotos.galeria[2] ?? cfg.fotos.hero;
  if (!foto) return null;
  return wrap("el-splitcta", (
    <div className="el-split-grid">
      <TiltCard className="el-split-foto" max={6}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={foto} alt="" loading="lazy" decoding="async" />
      </TiltCard>
      <div className="el-split-copy">
        <span className="el-eyebrow"><Clock3 size={11} /> {S.horarios}</span>
        <h2 className="el-split-h">
          {cfg.vocab?.ctaEm ?? S.agendarAgora}
        </h2>
        <p>{cfg.tagline ?? S.heroDesc}</p>
        {ctx.onBook && (
          <button type="button" className="el-cta" onClick={() => ctx.onBook!()}>
            {cfg.vocab?.ctaLabel ?? S.ctaAgendar} <ArrowRight size={15} />
          </button>
        )}
      </div>
    </div>
  ));
}

/* ------------------------------------------------------------------
   reviews.wall — mural de avaliações em colunas masonry (alternativa
   ao marquee: mostra muitos depoimentos de uma vez, estilo "wall of
   love"). Variante da seção de avaliações.
------------------------------------------------------------------ */
export function ReviewsWall({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const itens = (cfg.avaliacoes?.itens ?? []).slice(0, 8);
  if (itens.length < 3) return null;
  return wrap("el-revwall", (
    <>
      <div className="el-head">
        {eyebrow(<><Star size={11} /> {S.reviewsEyebrow(cfg.cidade?.split("·")[0]?.trim() || cfg.nome)}</>)}
        {cfg.avaliacoes?.nota && (
          <div className="el-rev-score">
            <CountUp to={cfg.avaliacoes.nota} />
            <span className="stars">★★★★★</span>
            <small>{S.reviewsReal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}</small>
          </div>
        )}
      </div>
      <div className="el-revwall-cols">
        {itens.map((r, i) => (
          <InView key={i} delay={(i % 3) * 70} className="el-revwall-card">
            <span className="stars">{"★".repeat(r.nota ?? 5)}</span>
            <p>“{r.texto}”</p>
            <footer>
              {r.foto
                /* eslint-disable-next-line @next/next/no-img-element */
                ? <img src={r.foto} alt="" loading="lazy" />
                : <span className="el-rev-mono">{r.autor[0]}</span>}
              <strong>{r.autor}</strong>
              {r.quando && <small>{r.quando}</small>}
            </footer>
          </InView>
        ))}
      </div>
    </>
  ));
}

/* ------------------------------------------------------------------
   quote.feature — UM depoimento em destaque editorial: aspas gigantes,
   texto grande centrado, autor em hairline (padrão Awwwards de
   testemunhal único — forte pra nichos elegantes/premium).
------------------------------------------------------------------ */
export function QuoteFeature({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const itens = cfg.avaliacoes?.itens ?? [];
  const best = itens.reduce<typeof itens[number] | null>(
    (acc, r) => (r.texto.length > (acc?.texto.length ?? 0) ? r : acc), null);
  if (!best) return null;
  return wrap("el-quote", (
    <figure className="el-quote-fig">
      <span className="el-quote-mark" aria-hidden>“</span>
      <InView><blockquote>{best.texto}</blockquote></InView>
      <figcaption>
        <span className="stars">{"★".repeat(best.nota ?? 5)}</span>
        <strong>{best.autor}</strong>
        {cfg.avaliacoes?.nota && <small>— {S.reviewsReal(cfg.avaliacoes.total, cfg.avaliacoes.fonte)}</small>}
      </figcaption>
    </figure>
  ));
}

/* ------------------------------------------------------------------
   map.split — painel de localização: endereço + horário de hoje +
   botão de rota de um lado; mapa embutido (Google Maps sem chave,
   ?output=embed) do outro. Substitui o bloco de contato/lista.
------------------------------------------------------------------ */
export function MapSplit({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const end = cfg.contato.endereco;
  if (!end) return null;
  const q = encodeURIComponent(`${cfg.nome}, ${end}`);
  const embed = `https://www.google.com/maps?q=${q}&output=embed`;
  const route = cfg.contato.mapsUrl ?? `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  const hoje = (cfg.horariosLabel ?? [])[(new Date().getDay() + 6) % 7];
  return wrap("el-map", (
    <div className="el-map-grid">
      <div className="el-map-info">
        {eyebrow(<><Clock3 size={11} /> {S.ondeEstamos}</>)}
        {h2(S.esperamosA, S.esperamosB)}
        <p className="el-map-end">{end}</p>
        {hoje && <p className="el-map-hoje"><strong>{S.horarios}</strong> · {hoje}</p>}
        <div className="el-map-chips">
          {cfg.contato.telefone && <a href={`tel:${cfg.contato.telefone.replace(/\D/g, "")}`}>{cfg.contato.telefone}</a>}
          {cfg.contato.whatsapp && <a href={`https://wa.me/${cfg.contato.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener">{S.chamarWa}</a>}
          {igUrl(cfg.contato.instagram) && <a href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener">@{igHandle(cfg.contato.instagram)}</a>}
        </div>
        <div className="el-map-actions">
          <a className="el-cta" href={route} target="_blank" rel="noopener">{S.tracaRota} <ArrowRight size={14} /></a>
          {ctx.onBook && (
            <button type="button" className="el-cta el-cta-ghost" onClick={() => ctx.onBook!()}>
              {cfg.vocab?.ctaLabel ?? S.ctaAgendar}
            </button>
          )}
        </div>
      </div>
      <TiltCard className="el-map-frame" max={3}>
        <iframe title={`Mapa — ${cfg.nome}`} src={embed} loading="lazy"
          referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </TiltCard>
    </div>
  ));
}

/* ------------------------------------------------------------------
   video.billboard — faixa cinema: o reel em destaque toca mutado em
   loop full-bleed com título overlay (padrão hero-video de hospitality
   sites). Consome o vídeo marcado destaque (ou o primeiro).
------------------------------------------------------------------ */
export function VideoBillboard({ ctx }: { ctx: ElCtx }) {
  const { cfg, S } = ctx;
  const v = (cfg.videos ?? []).find((x) => x.destaque) ?? cfg.videos?.[0];
  if (!v?.src) return null;
  return wrap("el-billboard", (
    <div className="el-bill-frame">
      <video src={v.src} muted loop playsInline autoPlay preload="metadata" />
      <div className="el-bill-shade" aria-hidden />
      <div className="el-bill-copy">
        {eyebrow(<><Zap size={11} /> {S.reelsEyebrow}</>)}
        <h2 className="el-bill-h">{v.titulo}</h2>
        {v.descricao && <p>{v.descricao}</p>}
      </div>
    </div>
  ), false);
}
