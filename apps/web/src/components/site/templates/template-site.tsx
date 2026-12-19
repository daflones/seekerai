"use client";

/* Site de estabelecimento com direção de arte (config.tema.direcao).

   Diferente do BeautySite (esqueleto fixo + elementos), aqui a página
   inteira segue a ESTRUTURA de uma família de templates ThemeWagon
   (blueprints.ts): topo, sobre, cardápio/serviços, reserva, galeria,
   depoimentos, contato e rodapé com layouts próprios, escolhidos por
   estabelecimento.

   Regras que valem para toda seção:
   - só aparece com dado real suficiente (nada de caixa vazia, seção de
     um item só ou texto genérico tipo "Escolha o serviço");
   - cada dado aparece uma vez (diferenciais, história, horários);
   - cada foto aparece uma vez (o planejador distribui as fotos);
   - mídia que não carrega some em vez de deixar buraco. */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, Award, Check, ChevronLeft, ChevronRight, Clock3, Heart, Instagram,
  Leaf, MapPin, Menu, MessageCircle, Phone, ShieldCheck, Sparkles, Star, X,
} from "lucide-react";
import type { SiteConfig, SiteServico } from "@/lib/sites";
import { igHandle, igUrl } from "@/lib/app-client";
import { FadeUp, useBooking } from "../primitives";
import { siteLocale, siteMoney, siteStrings } from "../site-i18n";
import { brandFontFamily, brandFontsHref } from "../brand";
import { directionPalette, type ArtDirection } from "../art-direction";
import { composeBlueprint, hashStr, type SectionKind } from "./blueprints";
import { ACERVO_ICON, acervoFor, type Camada } from "./acervo";
import "./templates.css";

/* ---------------- textos próprios (pt/en/es; resto cai no pt) ---------------- */
const T = {
  pt: { kDif: "Diferenciais", kFaq: "Dúvidas", kAgenda: "Agendamento", kEquipe: "Equipe", dentro: "Por dentro da casa", sobre: "Sobre", menu: "Cardápio", servicos: "Serviços", galeria: "Galeria", depo: "Depoimentos", contato: "Contato",
    porque: "Por que nos escolher", reserve: "Reserve seu horário", reserveMesa: "Reserve sua mesa", enviar: "Enviar pelo WhatsApp",
    nome: "Seu nome", dia: "Dia", hora: "Horário", escolha: "Escolha", todos: "Todos", equipe: "Nossa equipe",
    hoje: "Hoje", fechado: "Fechado", aberto: "Aberto agora", avaliacoes: "avaliações no", duvidas: "Perguntas frequentes",
    verMais: "Ver no Instagram", rota: "Como chegar", promo: "Promoção", siga: "Siga", feito: "Site feito com SeekerAi",
    semHorario: "Sem horários livres neste dia", consulte: "Sob consulta", nota: "nota", clientes: "clientes", dizem: "O que dizem", dizemEm: "os clientes" },
  en: { kDif: "Why us", kFaq: "Questions", kAgenda: "Booking", kEquipe: "Team", dentro: "A look inside", sobre: "About", menu: "Menu", servicos: "Services", galeria: "Gallery", depo: "Reviews", contato: "Contact",
    porque: "Why choose us", reserve: "Book your time", reserveMesa: "Book a table", enviar: "Send on WhatsApp",
    nome: "Your name", dia: "Day", hora: "Time", escolha: "Choose", todos: "All", equipe: "Our team",
    hoje: "Today", fechado: "Closed", aberto: "Open now", avaliacoes: "reviews on", duvidas: "FAQ",
    verMais: "See on Instagram", rota: "Directions", promo: "Deal", siga: "Follow", feito: "Site made with SeekerAi",
    semHorario: "No free times this day", consulte: "On request", nota: "rating", clientes: "clients", dizem: "What our", dizemEm: "clients say" },
  es: { kDif: "Diferenciales", kFaq: "Dudas", kAgenda: "Reservas", kEquipe: "Equipo", dentro: "Por dentro de la casa", sobre: "Nosotros", menu: "Menú", servicos: "Servicios", galeria: "Galería", depo: "Opiniones", contato: "Contacto",
    porque: "Por qué elegirnos", reserve: "Reserva tu hora", reserveMesa: "Reserva tu mesa", enviar: "Enviar por WhatsApp",
    nome: "Tu nombre", dia: "Día", hora: "Hora", escolha: "Elige", todos: "Todos", equipe: "Nuestro equipo",
    hoje: "Hoy", fechado: "Cerrado", aberto: "Abierto ahora", avaliacoes: "opiniones en", duvidas: "Preguntas frecuentes",
    verMais: "Ver en Instagram", rota: "Cómo llegar", promo: "Promo", siga: "Sigue", feito: "Sitio hecho con SeekerAi",
    semHorario: "Sin horarios libres este día", consulte: "A consultar", nota: "nota", clientes: "clientes", dizem: "Lo que dicen", dizemEm: "los clientes" },
};
type Tx = typeof T.pt;

const FOOD = /trattoria|cafe|padaria|acougue|mercado/;

/* ---------------- planejamento: dados e fotos por seção ---------------- */
interface PlanSlot { kind: SectionKind; variant: string; photos: string[] }

function uniq(list: (string | null | undefined)[]): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const x of list) if (x && !seen.has(x)) { seen.add(x); out.push(x); }
  return out;
}

export function planPage(cfg: SiteConfig, slots: { kind: SectionKind; variant: string }[], opts: { booking: boolean; cta: boolean; stock?: string[] }) {
  const svcPhotos = new Set((cfg.servicos ?? []).map((s) => s.foto).filter(Boolean) as string[]);
  const pool = uniq([...(cfg.fotos.galeria ?? []), ...(cfg.igFeed ?? [])])
    .filter((u) => u !== cfg.fotos.hero && u !== cfg.fotos.reserva && !svcPhotos.has(u));
  let next = 0;
  const take = (n: number) => { const out = pool.slice(next, next + n); next += out.length; return out; };
  const left = () => pool.length - next;

  const difs = (cfg.diferenciais ?? []).filter((d) => d.trim().length > 3);
  const historia = Boolean(cfg.historia?.titulo || cfg.historia?.paragrafos?.[0]);
  const reviews = (cfg.avaliacoes?.itens ?? []).filter((r) => r.texto && r.texto.trim().length > 25);
  const servicos = cfg.servicos ?? [];
  const contato = Boolean(cfg.contato.endereco || cfg.contato.telefone || cfg.contato.whatsapp);
  let difsUsed = false; let ctaUsed = false; let bookingUsed = false;
  const out: PlanSlot[] = [];

  for (const { kind, variant } of slots) {
    let v = variant; let photos: string[] = [];
    switch (kind) {
      case "topbar":
        if (!(cfg.contato.telefone || cfg.contato.whatsapp) || !(cfg.horariosLabel?.length || cfg.contato.endereco)) continue;
        break;
      case "hero": break;
      case "about": {
        if (!historia && !cfg.tagline) continue;
        if (v === "photo-checklist" && difs.length < 3) v = "split-dark";
        // Sem foto própria, as fotos do acervo do nicho seguram o layout.
        const stock = opts.stock ?? [];
        if (v === "statement" && stock.length) v = stock.length > 1 ? "collage-badge" : "split-dark";
        if (v === "collage-badge") {
          photos = take(2);
          if (photos.length < 2) photos = [...photos, ...stock].slice(0, 2);
          if (photos.length < 2) v = photos.length ? "split-dark" : "statement";
        }
        if (v === "split-dark" || v === "photo-checklist") {
          if (!photos.length) photos = take(1);
          if (!photos.length && stock.length) photos = [stock[stock.length - 1]];
          if (!photos.length) v = "statement";
        }
        if (v === "photo-checklist") difsUsed = true;
        break;
      }
      case "features":
        if (difsUsed || difs.length < 3) continue;
        difsUsed = true; break;
      case "menu": {
        if (servicos.length < 3) continue;
        const comFoto = servicos.filter((s) => s.foto).length;
        if (v === "zigzag" && comFoto < 2) v = "cards";
        break;
      }
      case "offers":
        if (!(cfg.ofertas?.length)) continue;
        v = cfg.ofertas.length === 1 ? "ribbon" : "cards";
        if (v === "ribbon") photos = take(1);
        break;
      case "video":
        if (!cfg.videos?.length) continue;
        break;
      case "cta":
        if (ctaUsed || !opts.cta) continue;
        photos = take(1);
        if (!photos.length && opts.stock?.length) photos = [opts.stock[opts.stock.length - 1]];
        if (!photos.length) v = "split-color";
        ctaUsed = true; break;
      case "booking":
        if (bookingUsed || !opts.booking || !servicos.length) continue;
        bookingUsed = true; break;
      case "team":
        if (!(cfg.profissionais?.length)) continue;
        break;
      case "reviews":
        if (!reviews.length) continue;
        if (reviews.length < 3 && v === "cards") v = "big-quote";
        if (reviews.length < 2 && v === "slider") v = "big-quote";
        break;
      case "gallery": {
        const want = v === "fullbleed" ? 8 : v === "masonry" ? 7 : 8;
        if (left() < 4) continue;
        photos = take(want);
        if (v === "fullbleed" && photos.length < 4) v = "rail";
        break;
      }
      case "faq":
        if ((cfg.faq?.length ?? 0) < 2) continue;
        break;
      case "contact":
        if (!contato) continue;
        if (v === "map-split" && !cfg.contato.endereco) v = "cards";
        break;
      case "footer": break;
    }
    out.push({ kind, variant: v, photos });
  }
  // Sobra de fotos boas e nenhuma galeria na estrutura: a última faixa de
  // fotos entra antes do contato (o feed não fica sem lugar).
  if (!out.some((p) => p.kind === "gallery") && left() >= 6) {
    const i = out.findIndex((p) => p.kind === "contact");
    out.splice(i < 0 ? out.length - 1 : i, 0, { kind: "gallery", variant: "rail", photos: take(8) });
  }
  return out;
}

/* ---------------- peças pequenas ---------------- */
function Img({ src, alt = "", className, style }: { src: string; alt?: string; className?: string; style?: React.CSSProperties }) {
  const [dead, setDead] = useState(false);
  if (dead) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} style={style} loading="lazy" decoding="async" onError={() => setDead(true)} />;
}

function Head({ kicker, title, em, center }: { kicker?: string; title: string; em?: string; center?: boolean }) {
  return (
    <FadeUp className={`tw-head${center ? " tw-center" : ""}`}>
      {kicker && <span className="tw-kicker">{kicker}</span>}
      <h2 className="tw-h2">{title}{em && <> <em>{em}</em></>}</h2>
    </FadeUp>
  );
}

function difIcon(text: string) {
  const t = text.toLowerCase();
  if (/local|centr|endere|bairro|perto/.test(t)) return MapPin;
  if (/rápid|rapid|hora|tempo|agil|24h|pontual/.test(t)) return Clock3;
  if (/qualidade|premium|exclusiv|artesanal|especial|selecion/.test(t)) return Award;
  if (/natural|orgân|organ|vegan|fresc|planta/.test(t)) return Leaf;
  if (/segur|garant|confian|higien|certific/.test(t)) return ShieldCheck;
  if (/atendimento|carinho|acolh|famíl|humaniz|amor/.test(t)) return Heart;
  return Sparkles;
}

/** Nome do ícone do acervo equivalente ao ícone lucide do diferencial. */
function difIconName(text: string) {
  const I = difIcon(text);
  return I === MapPin ? "pin_localizacao" : I === Clock3 ? "relogio" : I === Award ? "estrela"
    : I === ShieldCheck ? "check" : I === Heart ? "coracao" : "brilho";
}

/** Moldura do topo com os recortes do acervo presos aos cantos e um
    bloco pontilhado atrás (Razor/Brber/Restoran). Enfeite: aria-hidden. */
function Stage({ kind, pins, children }: { kind: string; pins: string[]; children: ReactNode }) {
  return (
    <div className={`tw-stage tw-stage--${kind}`}>
      <span className="tw-stage-dots" aria-hidden />
      {children}
      {pins.slice(0, 2).map((u, k) => <Img key={u} className={`tw-pin tw-pin-${k}`} src={u} />)}
    </div>
  );
}

/** Vista explodida (Feane/Restoran): o produto aparece montado no centro
    do disco e, assim que a página abre, explode camada por camada; depois
    cada camada flutua de leve. Só CSS — sem JS, sem custo de rolagem. */
function ExplodeStage({ camadas, badge }: { camadas: Camada[]; badge?: ReactNode }) {
  const n = camadas.length;
  // A explosão só começa com todas as camadas carregadas (senão explode
  // no vazio e a camada chega já parada no lugar).
  // Imagem que carrega antes da hidratação não dispara onLoad no React:
  // conta pelo DOM (complete) e escuta só as que faltam.
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const imgs = Array.from(ref.current?.querySelectorAll("img.tw-x-layer") ?? []) as HTMLImageElement[];
    let left = imgs.filter((i) => !i.complete).length;
    if (!left) { setReady(true); return; }
    const done = () => { left -= 1; if (left <= 0) setReady(true); };
    imgs.filter((i) => !i.complete).forEach((i) => { i.addEventListener("load", done, { once: true }); i.addEventListener("error", done, { once: true }); });
    // rede lenta: não segura o topo montado pra sempre
    const t = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div ref={ref} className={`tw-hero-media tw-xstage${ready ? " is-ready" : ""}`} aria-hidden>
      <span className="tw-x-disc" /><span className="tw-x-wave" /><span className="tw-x-wave tw-x-wave-2" />
      {camadas.map((c, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={c.src} className="tw-x-layer" src={c.src} alt="" decoding="async"
          style={{ ["--w" as string]: `${c.w}%`, ["--y0" as string]: `${c.y0}%`, ["--y1" as string]: `${c.y1}%`, ["--r" as string]: `${c.r}deg`,
            // explode do meio pra fora: as camadas das pontas saem por último
            ["--d" as string]: `${0.9 + Math.abs(k - (n - 1) / 2) * 0.07}s`, ["--b" as string]: `${-k * 0.6}s`, zIndex: k + 1 }} />
      ))}
      {/* migalhas de gergelim saindo no instante da explosão */}
      {Array.from({ length: 14 }, (_, k) => (
        <span key={k} className="tw-x-crumb" style={{ ["--a" as string]: `${k * 25.7 + (k % 3) * 7}deg`, ["--dist" as string]: `${150 + (k % 4) * 38}px`, ["--s" as string]: `${0.7 + (k % 3) * 0.3}` }} />
      ))}
      <span className="tw-x-shadow" />
      {badge}
    </div>
  );
}

/** Leque explosivo (todos os nichos sem camadas): o objeto principal do
    nicho surge no centro do disco e, num estalo, os outros objetos saem de
    trás dele para posições fixas de uma composição assimétrica — os de
    baixo passam na frente (profundidade). Efeitos (ervas, gotas, sal…)
    estouram mais longe, menores. Mesmo relógio da vista explodida. */
const BURST_LAYOUTS: [number, number, number, number][][] = [
  // [x%, y%, largura%, giro°] — satélites
  [[17, 21, 30, -10], [84, 23, 27, 9], [83, 80, 31, -5], [15, 79, 25, 7]],
  [[14, 64, 31, 8], [81, 15, 28, -8], [87, 68, 25, 10], [27, 13, 23, -6]],
];
const FX_SPOTS: [number, number, number, number][] = [
  [10, 30, 26, -20], [88, 18, 22, 25], [92, 60, 20, -12], [14, 76, 24, 14], [70, 92, 22, -30], [34, 6, 18, 18],
];
function BurstStage({ main, sats, fx, layout, badge }: { main: string; sats: string[]; fx: string[]; layout: number; badge?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const imgs = Array.from(ref.current?.querySelectorAll("img.tw-b-img") ?? []) as HTMLImageElement[];
    let left = imgs.filter((i) => !i.complete).length;
    if (!left) { setReady(true); return; }
    const done = () => { left -= 1; if (left <= 0) setReady(true); };
    imgs.filter((i) => !i.complete).forEach((i) => { i.addEventListener("load", done, { once: true }); i.addEventListener("error", done, { once: true }); });
    const t = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(t);
  }, [main]);
  const spots = BURST_LAYOUTS[layout % BURST_LAYOUTS.length];
  const items = [
    ...sats.slice(0, 4).map((src, k) => ({ src, at: spots[k], fx: false, d: 0.95 + k * 0.08 })),
    ...fx.slice(0, 6).map((src, k) => ({ src, at: FX_SPOTS[k], fx: true, d: 0.92 + k * 0.05 })),
  ];
  return (
    <div ref={ref} className={`tw-hero-media tw-bstage${ready ? " is-ready" : ""}`} aria-hidden>
      <span className="tw-x-disc" /><span className="tw-x-wave" /><span className="tw-x-wave tw-x-wave-2" />
      {items.map(({ src, at: [x, y, w, r], fx: isFx, d }, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" decoding="async" className={`tw-b-img tw-b-sat${isFx ? " tw-b-fx" : ""}`}
          style={{ ["--x" as string]: `${x}%`, ["--y" as string]: `${y}%`, ["--w" as string]: `${w}%`, ["--r" as string]: `${r}deg`,
            ["--d" as string]: `${d}s`, ["--b" as string]: `${-k * 0.7}s`, zIndex: !isFx && y > 60 ? 6 : 2 }} />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={main} alt="" decoding="async" className="tw-b-img tw-b-main" />
      <span className="tw-x-shadow" />
      {badge}
    </div>
  );
}

function splitTitle(t: string): [string, string | undefined] {
  const w = t.trim().split(/\s+/);
  if (w.length < 3) return [t, undefined];
  const cut = Math.ceil(w.length / 2);
  return [w.slice(0, cut).join(" "), w.slice(cut).join(" ")];
}

/* ================================================================ */
export function TemplateSite({ slug, config: cfg, dir }: { slug: string; config: SiteConfig; dir: ArtDirection }) {
  const S = siteStrings(cfg.lang);
  const L: Tx = T[(cfg.lang ?? "pt").slice(0, 2) as keyof typeof T] ?? T.pt;
  const money = siteMoney(cfg.lang);
  const locale = siteLocale(cfg.lang);
  const vocab = cfg.vocab;
  const paleta = cfg.tema?.paleta ?? "generico";
  const food = FOOD.test(paleta);
  const marca = cfg.marca || cfg.nome;
  const acervo = useMemo(() => acervoFor(paleta, cfg.categoria), [paleta, cfg.categoria]);

  const { bk, setBk, dias, slots, waNumber, bookingEnabled } = useBooking(cfg);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Dia da semana só no cliente (evita divergência de hidratação/fuso).
  const [hoje, setHoje] = useState<number | null>(null);
  useEffect(() => { setHoje(new Date().getDay()); }, []);

  /* ---- CTA ---- */
  const ctaKind = (vocab?.cta ?? "agendar") === "agendar" && !bookingEnabled ? "zap" : (vocab?.cta ?? "agendar");
  const ctaLabel = vocab?.ctaLabel ?? S.ctaAgendar;
  const waHref = waNumber ? `https://wa.me/${waNumber}` : null;
  const telHref = cfg.contato.telefone ? `tel:${cfg.contato.telefone.replace(/\D/g, "")}` : null;
  const mapsHref = cfg.contato.mapsUrl
    ?? (cfg.contato.endereco ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cfg.contato.endereco)}` : null);
  const booking = ctaKind === "agendar" && bookingEnabled && Boolean(waNumber);
  const ctaHref = booking ? "#reservar" : ctaKind === "mapa" ? (mapsHref ?? waHref ?? telHref) : (waHref ?? mapsHref ?? telHref);
  const external = Boolean(ctaHref && !ctaHref.startsWith("#"));
  const Cta = ({ className, children }: { className: string; children?: ReactNode }) => ctaHref
    ? <a className={className} href={ctaHref} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{children ?? ctaLabel}</a>
    : null;

  /* ---- página ---- */
  // Topo sem foto própria: o nicho com foto vertical no acervo alterna, por
  // estabelecimento/versão, entre a foto emoldurada e o movimento do nicho
  // (explosão/leque); os outros sempre usam o movimento.
  const heroPlan = useMemo(() => {
    if (cfg.fotos.hero || !acervo) return { motion: null as null | "explode" | "burst", layout: 0 };
    const h = hashStr(`${slug}|${cfg.tema?.seed ?? 0}|acervo`);
    const motion = acervo.motion === "explode" || !acervo.hero || h % 2 === 0 ? acervo.motion : null;
    return { motion, layout: (h >>> 3) % 2 };
  }, [cfg.fotos.hero, acervo, slug, cfg.tema?.seed]);
  const blueprint = useMemo(() => composeBlueprint({ paleta, slug, seed: cfg.tema?.seed, dirHero: dir.hero }), [paleta, slug, cfg.tema, dir.hero]);
  const plan = useMemo(() => planPage(cfg, blueprint.slots, { booking, cta: Boolean(ctaHref), stock: acervo ? (heroPlan.motion && acervo.hero ? [acervo.hero, acervo.ambiente] : [acervo.ambiente]) : [] }), [cfg, blueprint, booking, ctaHref, acervo, heroPlan]);
  const has = (k: SectionKind) => plan.some((p) => p.kind === k);

  /* ---- tema ---- */
  const pal = cfg.tema?.cores?.bg ? cfg.tema.cores : directionPalette(dir, cfg.tema?.cores);
  const fontes = { display: cfg.tema?.fontes?.display ?? dir.display, body: cfg.tema?.fontes?.body ?? dir.body, script: dir.script };
  const fontsHref = brandFontsHref(fontes);
  const vars = {
    "--c-bg": pal.bg, "--c-bg2": pal.bg2, "--c-panel": pal.panel, "--c-panel2": pal.panel2,
    "--c-text": pal.text, "--c-muted": pal.muted, "--c-accent": pal.accent, "--c-accent2": pal.accent2,
    "--c-ink": pal.accentInk, "--c-deep": pal.espresso,
    "--f-display": brandFontFamily(fontes.display) ?? "Georgia, serif",
    "--f-body": brandFontFamily(fontes.body) ?? "system-ui, sans-serif",
    "--f-script": fontes.script ? brandFontFamily(fontes.script) ?? "cursive" : "inherit",
    "--d-weight": String(dir.weight), "--d-track": `${dir.tracking}em`,
  } as React.CSSProperties;

  const heroTitulo = cfg.hero?.titulo?.trim() || marca;
  const heroDestaque = cfg.hero?.titulo?.trim() ? cfg.hero?.destaque?.trim() : undefined;
  const heroKicker = cfg.hero?.kicker?.trim() || vocab?.rotulo;
  const heroDesc = cfg.tagline && cfg.tagline !== heroTitulo ? cfg.tagline : vocab?.desc;
  const nota = cfg.avaliacoes?.nota ?? 0;
  const total = cfg.avaliacoes?.total ?? 0;
  const showRating = nota >= 4.3 && total >= 5;
  // Sem foto própria no topo, a foto vertical do acervo do nicho entra —
  // só em formato emoldurado (dividido/arco/bloco/círculo): em tela cheia
  // ela estica e borra. Foto real sempre tem prioridade.
  const heroStock = !cfg.fotos.hero && acervo && !heroPlan.motion ? acervo.hero : undefined;
  // Sem foto aprovada e sem acervo pro nicho: a melhor peça fraca segura o topo.
  const heroReserva = !cfg.fotos.hero && !acervo ? cfg.fotos.reserva : undefined;
  const heroImg = cfg.fotos.hero || heroStock || heroReserva;
  const framed = (k: string) => (["split", "editorial", "block", "cutout"].includes(k) ? k : dir.mood === "dark" ? "editorial" : "split");
  const heroKind = cfg.fotos.hero || heroReserva ? (blueprint.hero ?? dir.hero) : heroPlan.motion ? heroPlan.motion : heroStock ? framed(blueprint.hero ?? dir.hero) : "centered";
  const heroAlt = heroStock ? "" : marca;
  const svcWord = food ? L.menu : (vocab?.servicosLabel ?? L.servicos);
  const menuAnchor = has("menu") ? "#menu" : null;

  const navLinks = [
    has("about") && ["#sobre", L.sobre], has("menu") && ["#menu", svcWord], has("gallery") && ["#galeria", L.galeria],
    has("reviews") && ["#depoimentos", L.depo], has("contact") && ["#contato", L.contato],
  ].filter(Boolean) as [string, string][];

  /* ---------------- seções ---------------- */
  const render = (p: PlanSlot, i: number): ReactNode => {
    switch (p.kind) {
      case "topbar": {
        const today = hoje !== null ? cfg.horarios?.[String(hoje)] : undefined;
        return (
          <div className="tw-topbar" key={i}>
            <div className="tw-wrap">
              {cfg.contato.endereco && <span><MapPin size={13} /> {cfg.cidade ?? cfg.contato.endereco.split(",")[0]}</span>}
              {hoje !== null && cfg.horarios && <span><Clock3 size={13} /> {L.hoje}: {today?.length ? today.map(([a, b]) => `${a}–${b}`).join(" · ") : L.fechado}</span>}
              {(cfg.contato.telefone || cfg.contato.whatsapp) && <a href={telHref ?? waHref ?? "#"}><Phone size={13} /> {cfg.contato.telefone ?? cfg.contato.whatsapp}</a>}
            </div>
          </div>
        );
      }

      case "hero": {
        const h1 = (
          <h1 className="tw-h1">
            <span>{heroTitulo}</span>
            {heroDestaque && <em className="tw-h1-em">{heroDestaque}</em>}
          </h1>
        );
        const copy = (
          <div className="tw-hero-copy">
            {(heroKicker || cfg.cidade) && (
              <span className="tw-kicker">{heroKicker}{heroKicker && cfg.cidade && <span className="tw-kicker-sep" aria-hidden> · </span>}{cfg.cidade && <span className="tw-kicker-city">{cfg.cidade}</span>}</span>
            )}
            {h1}
            {heroDesc && <p className="tw-hero-desc">{heroDesc}</p>}
            <div className="tw-hero-actions">
              <Cta className="tw-btn" />
              {menuAnchor && <a className="tw-link" href={menuAnchor}>{svcWord} <ArrowRight size={15} /></a>}
            </div>
            {showRating && (
              <span className="tw-rating"><Star size={14} fill="currentColor" /> <b>{nota.toFixed(1)}</b> · {total} {L.avaliacoes} {cfg.avaliacoes?.fonte ?? "Google"}</span>
            )}
          </div>
        );
        return (
          <header className={`tw-hero tw-hero--${heroKind}`} id="top" key={i}>
            {(heroKind === "bleed" || heroKind === "centered") && heroImg && <Img className="tw-hero-bg" src={heroImg} />}
            <div className="tw-wrap tw-hero-grid">
              {copy}
              {heroPlan.motion === "burst" && acervo?.main && (
                <BurstStage main={acervo.main} sats={acervo.sats} fx={acervo.fx} layout={heroPlan.layout}
                  badge={showRating ? <span className="tw-circle-badge"><b>{nota.toFixed(1)}</b><small>{L.nota}</small></span> : undefined} />
              )}
              {heroPlan.motion === "explode" && acervo?.camadas && (
                <ExplodeStage camadas={acervo.camadas}
                  badge={showRating ? <span className="tw-circle-badge"><b>{nota.toFixed(1)}</b><small>{L.nota}</small></span> : undefined} />
              )}
              {heroImg && ["split", "editorial", "block", "cutout"].includes(heroKind) && (
                <Stage kind={heroKind} pins={acervo?.pins ?? []}>
                  {heroKind === "split" && <div className="tw-hero-media"><Img src={heroImg} alt={heroAlt} /></div>}
                  {heroKind === "editorial" && <div className="tw-hero-media tw-hero-arch"><Img src={heroImg} alt={heroAlt} /></div>}
                  {heroKind === "block" && <div className="tw-hero-media tw-hero-blockimg"><Img src={heroImg} alt={heroAlt} /></div>}
                  {heroKind === "cutout" && (
                    <div className="tw-hero-media tw-hero-circle"><Img src={heroImg} alt={heroAlt} />{showRating && <span className="tw-circle-badge"><b>{nota.toFixed(1)}</b><small>{L.nota}</small></span>}</div>
                  )}
                </Stage>
              )}
              {heroImg && heroKind === "collage" && (
                <div className="tw-hero-media tw-hero-collage">
                  <Img src={heroImg} alt={marca} />
                  {(cfg.servicos ?? []).filter((s) => s.foto).slice(0, 2).map((s) => <Img key={s.nome} src={s.foto!} alt={s.nome} />)}
                </div>
              )}
            </div>
          </header>
        );
      }

      case "about": {
        const tit = cfg.historia?.titulo || cfg.tagline || marca;
        const paras = (cfg.historia?.paragrafos ?? []).slice(0, 2);
        const [a, b] = splitTitle(tit);
        const difs = (cfg.diferenciais ?? []).slice(0, 5);
        const kicker = `${L.sobre} ${marca}`;
        if (p.variant === "statement") return (
          <section className="tw-sec tw-about-statement" id="sobre" key={i}>
            <div className="tw-wrap tw-narrow">
              <FadeUp><span className="tw-kicker">{kicker}</span></FadeUp>
              <FadeUp><p className="tw-statement">{tit}</p></FadeUp>
              {paras.map((t, k) => <FadeUp key={k} delay={0.05 * k}><p className="tw-p">{t}</p></FadeUp>)}
              {cfg.logo && <Img className="tw-sign" src={cfg.logo} alt={marca} />}
            </div>
          </section>
        );
        if (p.variant === "collage-badge") return (
          <section className="tw-sec tw-about-collage" id="sobre" key={i}>
            <div className="tw-wrap tw-split">
              <div className="tw-collage">
                <Img src={p.photos[0]} /><Img src={p.photos[1]} />
                {showRating ? <span className="tw-badge"><b>{nota.toFixed(1)}</b><small>{total} {L.avaliacoes} Google</small></span>
                  : cfg.logo ? <span className="tw-badge tw-badge-logo"><Img src={cfg.logo} alt={marca} /></span> : null}
              </div>
              <div>
                <Head kicker={kicker} title={a} em={b} />
                {paras.map((t, k) => <p key={k} className="tw-p">{t}</p>)}
                <Cta className="tw-btn tw-btn-ghost" />
              </div>
            </div>
          </section>
        );
        return (
          <section className={`tw-sec tw-about-${p.variant}`} id="sobre" key={i}>
            <div className="tw-wrap tw-split">
              {p.photos[0] && <div className="tw-about-img"><Img src={p.photos[0]} alt={marca} /></div>}
              <div>
                <Head kicker={kicker} title={a} em={b} />
                {paras.slice(0, p.variant === "photo-checklist" ? 1 : 2).map((t, k) => <p key={k} className="tw-p">{t}</p>)}
                {p.variant === "photo-checklist" && (
                  <ul className="tw-checks">{difs.map((d) => <li key={d}><Check size={16} /> {d}</li>)}</ul>
                )}
              </div>
            </div>
          </section>
        );
      }

      case "features": {
        const difs = (cfg.diferenciais ?? []).filter((d) => d.trim().length > 3).slice(0, p.variant === "band" ? 4 : 6);
        if (p.variant === "band") return (
          <section className="tw-features-band" key={i}>
            <div className="tw-wrap tw-band-grid">
              {difs.map((d) => {
                const I = difIcon(d);
                return <FadeUp key={d} className="tw-band-item">{acervo ? <span className="tw-acv-ic tw-acv-ic-lg" style={{ ["--ic" as string]: `url(${ACERVO_ICON(difIconName(d))})` }} /> : <I size={26} />}<span>{d}</span></FadeUp>;
              })}
            </div>
          </section>
        );
        return (
          <section className={`tw-sec tw-features-${p.variant}`} key={i}>
            <div className="tw-wrap">
              <Head kicker={L.kDif} title={L.porque} center />
              <div className="tw-feat-grid">
                {difs.map((d, k) => {
                  const I = difIcon(d);
                  return (
                    <FadeUp key={d} delay={k * 0.05} className="tw-feat">
                      {p.variant === "numbered" ? <span className="tw-feat-n">{String(k + 1).padStart(2, "0")}</span>
                        : acervo ? <span className="tw-feat-ic"><span className="tw-acv-ic" style={{ ["--ic" as string]: `url(${ACERVO_ICON(difIconName(d))})` }} /></span>
                        : <span className="tw-feat-ic"><I size={22} /></span>}
                      <p>{d}</p>
                    </FadeUp>
                  );
                })}
              </div>
            </div>
          </section>
        );
      }

      case "menu": return <MenuSection key={i} vitrine={acervo?.vitrine} variant={p.variant} cfg={cfg} L={L} money={money} title={vocab?.servicosTitle ?? svcWord} em={vocab?.servicosEm} label={svcWord} waNumber={waNumber} prep={vocab?.prep} />;

      case "offers": {
        const of = cfg.ofertas ?? [];
        if (p.variant === "ribbon") return (
          <section className="tw-offer-ribbon" key={i}>
            {p.photos[0] && <Img className="tw-offer-bg" src={p.photos[0]} />}
            <div className="tw-wrap tw-offer-row">
              <span className="tw-tag">{of[0].tag ?? L.promo}</span>
              <div><h3>{of[0].titulo}</h3>{of[0].texto && <p>{of[0].texto}</p>}</div>
              <Cta className="tw-btn" />
            </div>
          </section>
        );
        return (
          <section className="tw-sec tw-offers" key={i}>
            <div className="tw-wrap">
              <Head kicker={L.promo} title={vocab?.ofertasTitle ?? S.ofertas} />
              <div className="tw-offer-grid">
                {of.slice(0, 4).map((o, k) => (
                  <FadeUp key={k} delay={k * 0.06} className="tw-offer-card">
                    <span className="tw-tag">{o.tag ?? L.promo}</span><h3>{o.titulo}</h3>{o.texto && <p>{o.texto}</p>}
                  </FadeUp>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "video": return <VideoSection key={i} cfg={cfg} />;

      case "cta": return (
        <section className={`tw-cta tw-cta-${p.variant}`} key={i}>
          {p.photos[0] && <Img className="tw-cta-bg" src={p.photos[0]} />}
          <div className="tw-wrap tw-cta-row">
            <h2 className="tw-h2">{vocab?.ctaEm ? <>{marca} <em>{vocab.ctaEm}</em></> : marca}</h2>
            <Cta className="tw-btn" />
          </div>
        </section>
      );

      case "booking": return (
        <BookingSection key={i} cfg={cfg} L={L} S={S} title={food ? L.reserveMesa : L.reserve}
          bk={bk} setBk={setBk} dias={dias} slots={slots} waNumber={waNumber} locale={locale} photo={heroImg} />
      );

      case "team": return (
        <section className="tw-sec tw-team" key={i}>
          <div className="tw-wrap">
            <Head kicker={L.kEquipe} title={L.equipe} center />
            <div className="tw-team-grid">
              {(cfg.profissionais ?? []).slice(0, 8).map((pr) => (
                <FadeUp key={pr.nome} className="tw-member">
                  {pr.foto ? <Img src={pr.foto} alt={pr.nome} /> : <span className="tw-member-ini">{pr.nome.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>}
                  <b>{pr.nome}</b>{(pr.especialidade || pr.cargo) && <small>{pr.especialidade ?? pr.cargo}</small>}
                </FadeUp>
              ))}
            </div>
          </div>
        </section>
      );

      case "reviews": return <ReviewsSection key={i} variant={p.variant} cfg={cfg} L={L} nota={nota} total={total} />;

      case "gallery": return (
        <section className={`tw-gallery tw-gallery-${p.variant}`} id="galeria" key={i}>
          {p.variant !== "fullbleed" && <div className="tw-wrap"><Head kicker={L.galeria} title={L.dentro} /></div>}
          <div className={p.variant === "fullbleed" ? "tw-gal-grid" : p.variant === "masonry" ? "tw-wrap tw-gal-masonry" : "tw-gal-rail"}>
            {p.photos.map((u) => <Img key={u} src={u} alt={marca} />)}
          </div>
          {igUrl(cfg.contato.instagram) && (
            <div className="tw-wrap tw-gal-foot"><a className="tw-link" href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener"><Instagram size={15} /> @{igHandle(cfg.contato.instagram)}</a></div>
          )}
        </section>
      );

      case "faq": {
        const faq = (cfg.faq ?? []).slice(0, 8);
        return (
          <section className={`tw-sec tw-faq tw-faq-${p.variant}`} key={i}>
            <div className={`tw-wrap ${p.variant === "two-col" ? "tw-split tw-split-top" : "tw-narrow"}`}>
              <Head kicker={L.kFaq} title={L.duvidas} />
              <div className="tw-faq-list">
                {faq.map((f, k) => (
                  <details key={k} className="tw-faq-item"><summary>{f.q}</summary><p>{f.a}</p></details>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "contact": return (
        <ContactSection key={i} fachada={acervo?.fachada} variant={p.variant} cfg={cfg} L={L} S={S} hoje={hoje} mapsHref={mapsHref} waHref={waHref} telHref={telHref} />
      );

      case "footer": return (
        <footer className={`tw-footer tw-footer--${p.variant}`} key={i}>
          <div className="tw-wrap">
            {p.variant === "giant" && <div className="tw-footer-giant" aria-hidden>{marca}</div>}
            <div className="tw-footer-grid">
              <div className="tw-footer-brand">
                {cfg.logo ? <Img className="tw-logo-img" src={cfg.logo} alt={marca} /> : null}
                <b className="tw-footer-name">{marca}</b>
                {cfg.tagline && <p>{cfg.tagline}</p>}
              </div>
              {p.variant === "columns" && navLinks.length > 0 && (
                <nav className="tw-footer-col">{navLinks.map(([h, t]) => <a key={h} href={h}>{t}</a>)}</nav>
              )}
              <div className="tw-footer-col">
                {cfg.contato.endereco && <span>{cfg.contato.endereco}</span>}
                {cfg.contato.telefone && <a href={telHref ?? "#"}>{cfg.contato.telefone}</a>}
                {igUrl(cfg.contato.instagram) && <a href={igUrl(cfg.contato.instagram)!} target="_blank" rel="noopener">@{igHandle(cfg.contato.instagram)}</a>}
              </div>
            </div>
            <div className="tw-footer-bar">
              <small>© {new Date().getFullYear()} {cfg.nome}</small>
              <small>{L.feito}</small>
            </div>
          </div>
        </footer>
      );
    }
  };

  return (
    <div className="tw" style={vars} data-dir={dir.id} data-mood={dir.mood} data-btn={dir.button} data-em={dir.em}
      data-caps={dir.caps ? "1" : undefined} data-estrutura={blueprint.estrutura} data-hero={heroKind}>
      {fontsHref && <link rel="stylesheet" href={fontsHref} />}
      <nav className={`tw-nav${scrolled ? " is-scrolled" : ""}${has("topbar") ? " has-topbar" : ""}`}>
        <div className="tw-wrap tw-nav-row">
          <a href="#top" className="tw-logo">
            {cfg.logo && <Img src={cfg.logo} alt="" />}
            <span>{marca}</span>
          </a>
          <div className="tw-nav-links">
            {navLinks.map(([h, t]) => <a key={h} href={h}>{t}</a>)}
          </div>
          <Cta className="tw-btn tw-btn-sm tw-nav-cta" />
          <button className="tw-burger" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {menuOpen && (
          <div className="tw-mobile">
            {navLinks.map(([h, t]) => <a key={h} href={h} onClick={() => setMenuOpen(false)}>{t}</a>)}
            <Cta className="tw-btn" />
          </div>
        )}
      </nav>
      <main>{plan.map(render)}</main>
      {waHref && (
        <a className="tw-float" href={waHref} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><MessageCircle size={24} /></a>
      )}
    </div>
  );
}

/* ---------------- cardápio / serviços ---------------- */
function MenuSection({ variant, cfg, L, money, title, em, label, waNumber, prep, vitrine }: {
  variant: string; cfg: SiteConfig; L: Tx; money: Intl.NumberFormat; title: string; em?: string; label: string; waNumber: string; prep?: string; vitrine?: string;
}) {
  const all = (cfg.servicos ?? []).slice(0, 14);
  const cats = Array.from(new Set(all.map((s) => s.categoria).filter(Boolean))) as string[];
  const [cat, setCat] = useState<string | null>(null);
  const items = cat ? all.filter((s) => s.categoria === cat) : all;
  // Foto no card só quando a maioria tem: metade com foto e metade sem
  // deixa a grade torta (a foto vira índice da lista nesse caso).
  const fotos = all.filter((s) => s.foto).length >= all.length * 0.6;
  const price = (s: SiteServico) => s.preco != null ? money.format(s.preco) : null;
  const ask = (s: SiteServico) => waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`Olá! Tenho interesse em ${s.nome}${prep ? "" : ""}.`)}` : undefined;
  // Abas só quando filtram de verdade: com 4 serviços em 4 categorias cada
  // aba mostraria um item só (elemento sem sentido).
  const porCat = cats.map((c) => all.filter((s) => s.categoria === c).length);
  const tabs = cats.length >= 2 && all.length >= 6 && porCat.every((n) => n >= 2) && (
    <div className="tw-tabs" role="tablist">
      <button role="tab" aria-selected={!cat} onClick={() => setCat(null)}>{L.todos}</button>
      {cats.map((c) => <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}>{c}</button>)}
    </div>
  );
  const head = vitrine ? (
    <div className="tw-head-row">
      <Head kicker={label} title={title} em={em} center={variant !== "index"} />
      <span className="tw-vitrine" aria-hidden><span className="tw-vitrine-disc" /><Img src={vitrine} /></span>
    </div>
  ) : <Head kicker={label} title={title} em={em} center={variant !== "index"} />;

  if (variant === "dotted-tabs") return (
    <section className="tw-sec tw-menu tw-menu-dotted" id="menu">
      <div className="tw-wrap">
        {head}{tabs}
        <div className="tw-dotted-grid">
          {items.map((s) => (
            <FadeUp key={s.nome} className="tw-dotted">
              {fotos && s.foto && <Img className="tw-dotted-img" src={s.foto} alt={s.nome} />}
              <div>
                <div className="tw-dotted-row"><b>{s.nome}</b><i aria-hidden />{price(s) && <span>{price(s)}</span>}</div>
                {s.descricao && <p>{s.descricao}</p>}
              </div>
            </FadeUp>
          ))}
        </div>
      </div>
    </section>
  );
  if (variant === "zigzag") return (
    <section className="tw-sec tw-menu tw-menu-zigzag" id="menu">
      <div className="tw-wrap">
        {head}
        {all.filter((s) => s.foto).slice(0, 4).map((s, k) => (
          <FadeUp key={s.nome} className={`tw-zig${k % 2 ? " tw-zig-r" : ""}`}>
            <Img src={s.foto!} alt={s.nome} />
            <div>
              {s.categoria && <span className="tw-kicker">{s.categoria}</span>}
              <h3 className="tw-h3">{s.nome}</h3>
              {s.descricao && <p className="tw-p">{s.descricao}</p>}
              {price(s) && <b className="tw-price">{price(s)}</b>}
            </div>
          </FadeUp>
        ))}
        {all.filter((s) => !s.foto).length > 0 && (
          <ul className="tw-pills">{all.filter((s) => !s.foto).map((s) => <li key={s.nome}>{s.nome}{price(s) && <b> {price(s)}</b>}</li>)}</ul>
        )}
      </div>
    </section>
  );
  if (variant === "index") return (
    <section className="tw-sec tw-menu tw-menu-index" id="menu">
      <div className="tw-wrap tw-split tw-split-top">
        {head}
        <ol className="tw-index">
          {all.map((s, k) => (
            <li key={s.nome}>
              <span className="tw-index-n">{String(k + 1).padStart(2, "0")}</span>
              <div><b>{s.nome}</b>{s.descricao && <p>{s.descricao}</p>}</div>
              {price(s) ? <span className="tw-index-p">{price(s)}</span> : ask(s) ? <a className="tw-index-go" href={ask(s)} target="_blank" rel="noopener" aria-label={s.nome}><ArrowRight size={18} /></a> : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
  // cards
  return (
    <section className="tw-sec tw-menu tw-menu-cards" id="menu">
      <div className="tw-wrap">
        {head}{tabs}
        <div className="tw-card-grid">
          {items.map((s, k) => (
            <FadeUp key={s.nome} delay={(k % 3) * 0.05} className={`tw-card${fotos && s.foto ? "" : " tw-card-text"}`}>
              {fotos && s.foto ? <Img src={s.foto} alt={s.nome} /> : <span className="tw-card-n">{String(all.indexOf(s) + 1).padStart(2, "0")}</span>}
              <div className="tw-card-body">
                {s.badge && <span className="tw-tag">{s.badge}</span>}
                <h3>{s.nome}</h3>
                {s.descricao && <p>{s.descricao}</p>}
                {price(s) && <b className="tw-price">{s.precoDe != null && <s>{money.format(s.precoDe)}</s>} {price(s)}</b>}
              </div>
            </FadeUp>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- vídeo (some se o arquivo não carregar) ---------------- */
function VideoSection({ cfg }: { cfg: SiteConfig }) {
  const v = cfg.videos?.find((x) => x.destaque) ?? cfg.videos?.[0];
  const [ok, setOk] = useState<boolean | null>(null);
  if (!v || ok === false) return null;
  return (
    <section className="tw-video" data-ready={ok ? "1" : undefined}>
      <video src={v.src} muted loop playsInline autoPlay preload="metadata"
        onLoadedData={() => setOk(true)} onError={() => setOk(false)} />
      {ok && v.titulo && <div className="tw-wrap tw-video-cap"><h3>{v.titulo}</h3></div>}
    </section>
  );
}

/* ---------------- depoimentos ---------------- */
function ReviewsSection({ variant, cfg, L, nota, total }: { variant: string; cfg: SiteConfig; L: Tx; nota: number; total: number }) {
  const items = (cfg.avaliacoes?.itens ?? []).filter((r) => r.texto && r.texto.trim().length > 25).slice(0, 9);
  const [i, setI] = useState(0);
  const cur = items[i % items.length];
  const stars = (n?: number) => <span className="tw-stars" aria-label={`${n ?? 5}/5`}>{"★★★★★".slice(0, Math.round(n ?? 5))}</span>;
  const head = (
    <>
      <Head kicker={L.depo} title={L.dizem} em={L.dizemEm} center={variant !== "cards"} />
      {nota > 0 && total > 0 && (
        <p className={`tw-rev-score${variant !== "cards" ? " tw-center" : ""}`}><Star size={16} fill="currentColor" /> <b>{nota.toFixed(1)}</b> · {total} {L.avaliacoes} {cfg.avaliacoes?.fonte ?? "Google"}</p>
      )}
    </>
  );
  if (variant === "cards") return (
    <section className="tw-sec tw-reviews tw-reviews-cards" id="depoimentos">
      <div className="tw-wrap">
        {head}
        <div className="tw-rev-grid">
          {items.slice(0, 6).map((r, k) => (
            <FadeUp key={k} delay={(k % 3) * 0.05} className="tw-rev">
              {stars(r.nota)}<p>“{r.texto}”</p><b>{r.autor}</b>{r.quando && <small>{r.quando}</small>}
            </FadeUp>
          ))}
        </div>
      </div>
    </section>
  );
  // Um depoimento só não sustenta uma seção inteira centralizada: vira faixa
  // com a nota grande ao lado.
  if (items.length === 1) return (
    <section className="tw-sec tw-reviews tw-reviews-solo" id="depoimentos">
      <div className="tw-wrap tw-rev-solo">
        <FadeUp className="tw-rev-solo-score">
          <span className="tw-kicker">{L.depo}</span>
          {nota > 0 ? <b>{nota.toFixed(1)}</b> : stars(cur.nota)}
          {nota > 0 && total > 0 && <small>{stars(nota)} {total} {L.avaliacoes} {cfg.avaliacoes?.fonte ?? "Google"}</small>}
        </FadeUp>
        <FadeUp delay={0.06}>
          <blockquote className="tw-quote">
            <p>“{cur.texto.length > 320 ? `${cur.texto.slice(0, 317)}…` : cur.texto}”</p>
            <footer><b>{cur.autor}</b>{cur.quando && <small> · {cur.quando}</small>}</footer>
          </blockquote>
        </FadeUp>
      </div>
    </section>
  );
  return (
    <section className={`tw-sec tw-reviews tw-reviews-${variant}`} id="depoimentos">
      <div className="tw-wrap tw-narrow tw-center">
        {head}
        <blockquote className="tw-quote" key={i}>
          {stars(cur.nota)}
          <p>“{cur.texto.length > 320 ? `${cur.texto.slice(0, 317)}…` : cur.texto}”</p>
          <footer><b>{cur.autor}</b>{cur.quando && <small> · {cur.quando}</small>}</footer>
        </blockquote>
        {variant === "slider" && items.length > 1 && (
          <div className="tw-slider-nav">
            <button aria-label="Anterior" onClick={() => setI((x) => (x - 1 + items.length) % items.length)}><ChevronLeft size={20} /></button>
            <span>{(i % items.length) + 1} / {items.length}</span>
            <button aria-label="Próximo" onClick={() => setI((x) => (x + 1) % items.length)}><ChevronRight size={20} /></button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------- reserva (formulário → WhatsApp) ---------------- */
function BookingSection({ cfg, L, S, title, bk, setBk, dias, slots, waNumber, locale, photo }: {
  cfg: SiteConfig; L: Tx; S: ReturnType<typeof siteStrings>; title: string;
  bk: ReturnType<typeof useBooking>["bk"]; setBk: ReturnType<typeof useBooking>["setBk"];
  dias: { d: Date; aberto: boolean }[]; slots: string[]; waNumber: string; locale: string; photo?: string;
}) {
  const [erro, setErro] = useState("");
  const fmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });
  const abertos = dias.filter((d) => d.aberto);
  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bk.servico || !bk.data || !bk.hora || !bk.nome.trim()) return setErro(`${L.escolha}: ${[!bk.servico && S.sumServico, !bk.data && L.dia, !bk.hora && L.hora, !bk.nome.trim() && L.nome].filter(Boolean).join(", ")}`);
    const msg = [S.waBookHello(cfg.nome), `• ${S.sumServico}: ${bk.servico.nome}`, `• ${S.sumData}: ${fmt.format(bk.data)}`, `• ${S.sumHora}: ${bk.hora}`, `• ${S.sumNome}: ${bk.nome}`].join("\n");
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  return (
    <section className="tw-sec tw-booking" id="reservar">
      {photo && <Img className="tw-booking-bg" src={photo} />}
      <div className="tw-wrap tw-booking-box">
        <Head kicker={L.kAgenda} title={title} center />
        <form className="tw-form" onSubmit={enviar}>
          <label>{S.sumServico}
            <select value={bk.servico?.nome ?? ""} onChange={(e) => setBk((b) => ({ ...b, servico: (cfg.servicos ?? []).find((s) => s.nome === e.target.value) ?? null, hora: null }))}>
              <option value="">{L.escolha}…</option>
              {(cfg.servicos ?? []).map((s) => <option key={s.nome}>{s.nome}</option>)}
            </select>
          </label>
          <label>{L.dia}
            <select value={bk.data ? bk.data.toDateString() : ""} onChange={(e) => setBk((b) => ({ ...b, data: abertos.find((d) => d.d.toDateString() === e.target.value)?.d ?? null, hora: null }))}>
              <option value="">{L.escolha}…</option>
              {abertos.map(({ d }) => <option key={d.toDateString()} value={d.toDateString()}>{fmt.format(d)}</option>)}
            </select>
          </label>
          <label>{L.hora}
            <select value={bk.hora ?? ""} disabled={!bk.data} onChange={(e) => setBk((b) => ({ ...b, hora: e.target.value || null }))}>
              <option value="">{bk.data && !slots.length ? L.semHorario : `${L.escolha}…`}</option>
              {slots.map((h) => <option key={h}>{h}</option>)}
            </select>
          </label>
          <label>{L.nome}
            <input value={bk.nome} onChange={(e) => setBk((b) => ({ ...b, nome: e.target.value }))} autoComplete="name" />
          </label>
          <button className="tw-btn" type="submit"><MessageCircle size={16} /> {L.enviar}</button>
          {erro && <p className="tw-erro" role="alert">{erro}</p>}
        </form>
      </div>
    </section>
  );
}

/* ---------------- contato + horários ---------------- */
function ContactSection({ variant, cfg, L, S, hoje, mapsHref, waHref, telHref, fachada }: {
  variant: string; cfg: SiteConfig; L: Tx; S: ReturnType<typeof siteStrings>; hoje: number | null;
  mapsHref: string | null; waHref: string | null; telHref: string | null; fachada?: string;
}) {
  // Fachada 3D do acervo: ilustração no fluxo, acima do título (nunca
  // por cima de botão ou mapa) — não é a fachada real do lugar.
  const ilustra = fachada ? <span className="tw-fachada" aria-hidden><Img src={fachada} /></span> : null;
  const rows = cfg.horariosLabel ?? [];
  const dowIdx = (k: number) => (k + 1) % 7; // horariosLabel começa na segunda
  const hours = rows.length > 0 && (
    <ul className="tw-hours">
      {rows.map(([d, h], k) => <li key={d} className={hoje !== null && dowIdx(k) === hoje ? "is-today" : undefined}><span>{d}</span><b>{h}</b></li>)}
    </ul>
  );
  const info = (
    <div className="tw-contact-info">
      {cfg.contato.endereco && <p><MapPin size={16} /> {cfg.contato.endereco}</p>}
      {cfg.contato.telefone && <p><Phone size={16} /> <a href={telHref ?? "#"}>{cfg.contato.telefone}</a></p>}
      <div className="tw-contact-actions">
        {mapsHref && <a className="tw-btn" href={mapsHref} target="_blank" rel="noopener">{L.rota}</a>}
        {waHref && <a className="tw-btn tw-btn-ghost" href={waHref} target="_blank" rel="noopener"><MessageCircle size={15} /> {S.chamarWa}</a>}
      </div>
    </div>
  );
  const q = encodeURIComponent(cfg.contato.endereco ?? cfg.nome);
  if (variant === "map-split") return (
    <section className="tw-sec tw-contact tw-contact-map" id="contato">
      <div className="tw-wrap tw-split">
        <div>{ilustra}<Head kicker={L.contato} title={S.esperamosA} em={S.esperamosB} />{info}{hours}</div>
        <iframe className="tw-map" title={`Mapa — ${cfg.nome}`} src={`https://www.google.com/maps?q=${q}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      </div>
    </section>
  );
  return (
    <section className={`tw-sec tw-contact tw-contact-${variant}`} id="contato">
      <div className="tw-wrap">
        {ilustra}
        <Head kicker={L.contato} title={S.esperamosA} em={S.esperamosB} center={variant === "cards"} />
        <div className="tw-contact-grid">
          <div className="tw-contact-card">{info}</div>
          {hours && <div className="tw-contact-card"><span className="tw-kicker">{S.horarios}</span>{hours}</div>}
        </div>
      </div>
    </section>
  );
}
