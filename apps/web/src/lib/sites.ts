import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Configuração multi-tenant dos sites premium (/site/<slug>).
// Cada linha em `sites` carrega tudo que a interface precisa — nenhum dado
// do estabelecimento fica hard-coded nos componentes.

export interface SiteServico {
  nome: string;
  duracaoMin: number | null;
  preco: number | null;
  categoria?: string;
  descricao?: string;
  /** Foto real do estabelecimento casada ao serviço pela visão —
      vira card de destaque estilo "treatment" (foto + selo). */
  foto?: string | null;
  /** Selo curto do card ("MAIS PEDIDO", "MELHOR CUSTO") — só quando o
      material real sustenta (serviço mais citado, combo com desconto). */
  badge?: string | null;
  /** Preço "de" riscado — só preenchido quando a fonte real citar os
      dois valores (ex.: "de R$80 por R$68" numa legenda). */
  precoDe?: number | null;
}

export interface SiteConfig {
  tipo: "barbearia" | string;
  nome: string;
  marca: string;
  /** Idioma do site — derivado do país do lead na geração
      ("pt" | "en" | "es" | …). Ausente = "pt" (sites antigos). */
  lang?: string;
  /** ISO do país do estabelecimento ("BR", "US"…) — usado pra
      normalizar o WhatsApp sem assumir "+55". Ausente = "BR". */
  pais?: string;
  /** Categoria do lead ("Hamburgueria", "Barbearia") — escolhe o acervo
      visual do sub-nicho (templates/acervo.ts). Ausente em sites antigos. */
  categoria?: string;
  logo?: string;
  tagline?: string;
  cidade?: string;
  /** Paleta de cores do tema editorial — definida pela categoria do negócio
      (padaria, trattoria, clinica, studio, pet, flora, corporativo…).
      `variant` alterna a composição dos blocos; `cores` sobrepõe o accent
      com as cores dominantes das fotos reais do estabelecimento. */
  tema?: {
    accent?: string;
    paleta?: string;
    variant?: "a" | "b" | "c" | string;
    /** Sobreposição de cor — accent/accent2 vêm das fotos reais; na
        regeneração o esquema inteiro (superfícies+texto) vem girado no
        matiz pra "nova versão" sair com outra identidade visual. */
    cores?: {
      accent: string; accent2: string;
      accentInk?: string; espresso?: string;
      bg?: string; bg2?: string; panel?: string; panel2?: string;
      text?: string; muted?: string;
    };
    /** Brand Kit (dados.brandKit) — fontes do Instagram do negócio.
        display = títulos, body = texto. Carregadas do Google Fonts. */
    fontes?: { display?: string; body?: string };
    /** Personalidade física do kit — radius dos cards/botões e mood. */
    estilo?: { radius?: "sharp" | "soft" | "round" | string; mood?: "dark" | "light" | string };
    /** Direção de arte (components/site/art-direction.ts) — tipografia,
        hero, botões e mood escolhidos pro estabelecimento. Ausente =
        visual editorial clássico (sites antigos). */
    direcao?: string;
    /** Versão da página (regeneração) — gira estrutura e variantes das
        seções (templates/blueprints.ts). Ausente = 0. */
    seed?: number;
  };
  /** Hero escrito pro negócio: kicker curto acima, título (2-6 palavras)
      e destaque opcional. Ausente com direção = nome da marca. */
  hero?: { kicker?: string; titulo?: string; destaque?: string };
  /** Vocabulário por nicho — rótulos e textos do tema ("O estúdio", hero em…). */
  vocab?: {
    rotulo: string;
    em: string;
    desc: string;
    prep: string;
    marquee: string;
    ctaEm: string;
    schema: string;
    /** agendar = fluxo de horário; zap = WhatsApp; mapa = como chegar. */
    cta?: "agendar" | "zap" | "mapa";
    ctaLabel?: string;
    servicosLabel?: string;
    servicosTitle?: string;
    servicosEm?: string;
    servicosHint?: string;
    /** Título da seção de ofertas; quando definido e `ofertas` vier
        da IA (material promocional no IG), a seção aparece. */
    ofertasTitle?: string | null;
  };
  /** Promoções/campanhas detectadas no material do Instagram (mercado,
      restaurante, petshop…) — renderizadas como seção própria. */
  ofertas?: { titulo: string; texto?: string; tag?: string }[];
  contato: {
    telefone?: string;
    whatsapp?: string;
    instagram?: string;
    endereco?: string;
    mapsUrl?: string;
  };
  /** Horários por dia da semana (0=dom): lista de janelas [abre, fecha]. null = fechado. */
  horarios?: Record<string, [string, string][] | null>;
  horariosLabel?: [string, string][];
  servicos: SiteServico[];
  profissionais?: { nome: string; especialidade?: string; foto?: string; cargo?: string }[];
  /** hero = foto do negócio aprovada no QA de mídia. reserva = melhor peça
      fraca, usada no topo só quando o nicho não tem acervo visual. */
  fotos: { hero?: string; reserva?: string; galeria: string[] };
  /** Fotos reais vindas do Instagram (re-hospedadas) — o IgFeedStrip usa
      pra apresentar o feed com link pro perfil. Subconjunto de galeria. */
  igFeed?: string[];
  /** Métricas do Instagram raspadas na busca — alimentam a faixa de stats. */
  social?: { handle?: string; seguidores?: number | null; posts?: number | null; curtidas?: number | null };
  videos?: { src: string; titulo: string; descricao?: string; destaque?: boolean }[];
  /** Par antes/depois casado pela visão (tattoo, reforma, estética) —
      alimenta o slider comparativo da library. */
  compare?: [string, string];
  /** Composição da página — `services` é a variante que SUBSTITUI a
      seção de serviços padrão (vitrine/índice/menu); `extras` é a
      lista ordenada de ids da element library renderizada antes da
      localização. Ausente = esqueleto fixo clássico. */
  layout?: { hero?: string; services?: string; reviews?: string; gallery?: string; contact?: string; extras?: string[]; order?: string[] };
  historia?: { titulo: string; paragrafos: string[] };
  diferenciais?: string[];
  avaliacoes?: {
    nota: number;
    total: number;
    fonte: string;
    itens?: { autor: string; nota?: number; texto: string; quando?: string; foto?: string }[];
    /** Print/depoimento real em imagem (ex.: recado de cliente no WhatsApp). */
    print?: string;
  };
  faq?: { q: string; a: string }[];
  /** Cards de dúvidas em imagem (ex.: carrossel de FAQ do Instagram).
      Se presente, substitui o acordeão por uma esteira de cards. */
  faqImagens?: string[];
  booking: { slotMin: number; diasFuturos: number; antecedenciaMin: number };
  seo?: { title?: string; description?: string };
  /* Estúdio (tipo="custom"): HTML single-file gerado por IA. */
  html?: string;
  /** "web" | "mobile" — mobile renderiza em moldura de telefone. */
  target?: string;
  /** Dono do site (studio) — usado no gate de assinatura/trial. */
  owner?: string;
}

export interface SiteRow {
  slug: string;
  tipo: string;
  nome: string;
  lead_id: string | null;
  config: SiteConfig;
  publicado: boolean;
  owner_id?: string | null;
}

// Cache em memória por processo (60s) pras leituras públicas — cada
// pageview puxava o config inteiro do Postgres; com crawlers/bots nos
// ~200 sites isso virava GB de egress de API por dia. Misses são o
// caso comum (slug distinto), mas crawlers repetem o mesmo slug.
const siteCache = new Map<string, { at: number; row: SiteRow | null }>();
const SITE_CACHE_TTL = 60_000;

export function loadSiteCached(slug: string): Promise<SiteRow | null> {
  const hit = siteCache.get(slug);
  if (hit && Date.now() - hit.at < SITE_CACHE_TTL) return Promise.resolve(hit.row);
  return loadSite(slug).then((row) => {
    siteCache.set(slug, { at: Date.now(), row });
    if (siteCache.size > 2000) siteCache.delete(siteCache.keys().next().value!);
    return row;
  });
}

export async function loadSite(slug: string, opts: { raw?: boolean } = {}): Promise<SiteRow | null> {
  const admin = createSupabaseAdminClient();
  let query = admin.from("sites")
    .select("slug,tipo,nome,lead_id,config,publicado,created_at,sem_expiracao,owner_id")
    .eq("slug", slug);
  if (!opts.raw) query = query.eq("publicado", true);
  const { data } = await query.maybeSingle();
  if (!data) return null;

  // Trial de 7 dias do site de lead: expira na leitura quando o lead não
  // fechou — garante desativação mesmo sem cron rodando.
  const stale = Date.now() - new Date(data.created_at as string).getTime() > 7 * 86_400_000;
  if (!opts.raw && data.lead_id && stale && !data.sem_expiracao) {
    const { data: lead } = await admin.from("leads")
      .select("status").eq("id", data.lead_id).maybeSingle();
    if (lead?.status !== "ganho") {
      await admin.from("sites")
        .update({
          publicado: false,
          desativado_em: new Date().toISOString(),
          desativado_motivo: "expired",
        })
        .eq("slug", slug).eq("publicado", true);
      return null;
    }
  }
  return { ...data, config: localizeHoursLabel(data.config as SiteConfig) };
}

// Os rótulos de horário vêm do Google em pt ("Segunda-feira", "Fechado")
// mesmo em site de outro idioma — traduz na leitura pela lang do site.
const PT_DAYS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const HOURS_WORDS: Record<string, { closed: string; open24: string }> = {
  en: { closed: "Closed", open24: "Open 24 hours" },
  es: { closed: "Cerrado", open24: "Abierto 24 horas" },
  fr: { closed: "Fermé", open24: "Ouvert 24h/24" },
  de: { closed: "Geschlossen", open24: "24 Stunden geöffnet" },
  it: { closed: "Chiuso", open24: "Aperto 24 ore" },
};
const LOCALES: Record<string, string> = { en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" };

export function localizeHoursLabel(config: SiteConfig): SiteConfig {
  const lang = config.lang ?? "pt";
  const words = HOURS_WORDS[lang];
  if (!words || !config.horariosLabel?.length) return config;
  const weekday = new Intl.DateTimeFormat(LOCALES[lang], { weekday: "long", timeZone: "UTC" });
  const day = (label: string) => {
    const norm = label.trim().toLowerCase();
    const i = PT_DAYS.findIndex((d) => norm.startsWith(d) || (norm.length >= 3 && d.startsWith(norm.replace(/\.$/, ""))));
    if (i < 0) return label;
    // 2024-01-01 foi segunda-feira.
    const name = weekday.format(new Date(Date.UTC(2024, 0, i + 1)));
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const hours = (value: string) => value
    .replace(/^fechado$/i, words.closed)
    .replace(/^aberto 24 horas$/i, words.open24);
  return { ...config, horariosLabel: config.horariosLabel.map(([d, h]) => [day(d), hours(h)] as [string, string]) };
}
