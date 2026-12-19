import type { SiteConfig } from "@/lib/sites";

// Site de exemplo do onboarding (etapa "arsenal"): a Horizonte Barbearia
// — o mesmo lead do tour — renderizada pelo MESMO template que os sites
// gerados de verdade usam (BeautySite → TemplateSite com direção de arte).
// Fotos locais em /public/images/onboarding, sem depender do Storage.
// Servido em /onboarding/site-pronto e mostrado num iframe no tour.

const IMG = "/images/onboarding";

export const DEMO_SITE_SLUG = "horizonte-barbearia";

export function onboardingDemoSite(lang: string): SiteConfig {
  const en = lang === "en";
  const es = lang === "es";
  const t = (pt: string, enS: string, esS: string) => (en ? enS : es ? esS : pt);
  return {
    tipo: "beleza",
    nome: "Horizonte Barbearia",
    marca: "Horizonte Barbearia",
    lang: en || es ? lang : "pt",
    cidade: "São Paulo",
    tagline: t(
      "Cortes clássicos e modernos, barba desenhada na navalha e aquele atendimento de respeito, em Pinheiros.",
      "Classic and modern cuts, razor-shaped beards and respectful service, in Pinheiros.",
      "Cortes clásicos y modernos, barba a navaja y atención de respeto, en Pinheiros.",
    ),
    tema: { paleta: "barbearia", direcao: "barber-classic", seed: 0 },
    hero: {
      kicker: t("Barbearia · Pinheiros", "Barbershop · Pinheiros", "Barbería · Pinheiros"),
      titulo: t("Corte de respeito", "Cuts with respect", "Cortes con respeto"),
      destaque: t("navalha afiada", "sharp razor", "navaja afilada"),
    },
    vocab: {
      rotulo: t("BARBEARIA", "BARBERSHOP", "BARBERÍA"),
      em: t("sair renovado", "walk out renewed", "salir renovado"),
      desc: t("cortes clássicos e modernos, barba desenhada e atendimento de respeito.", "classic and modern cuts, shaped beards and respectful service.", "cortes clásicos y modernos, barba perfilada y atención de respeto."),
      prep: t("a barbearia", "the barbershop", "la barbería"),
      marquee: t("Estilo que respeita a sua história", "Style that respects your story", "Estilo que respeta tu historia"),
      ctaEm: t("renovar o visual", "refresh your look", "renovar tu look"),
      schema: "BarberShop",
      cta: "agendar",
      ctaLabel: t("Agendar horário", "Book a slot", "Reservar hora"),
      servicosLabel: t("Serviços", "Services", "Servicios"),
      servicosTitle: t("Escolha o seu", "Pick your", "Elige tu"),
      servicosEm: t("corte", "cut", "corte"),
      servicosHint: t("toque para agendar", "tap to book", "toca para reservar"),
      ofertasTitle: null,
    },
    contato: {
      telefone: "+55 11 99876-5432",
      whatsapp: "+55 11 99876-5432",
      instagram: "https://instagram.com/horizontebarbearia",
      endereco: "Rua dos Pinheiros, 820 · Pinheiros · São Paulo · SP",
    },
    horarios: {
      "0": null,
      "1": [["09:00", "20:00"]], "2": [["09:00", "20:00"]], "3": [["09:00", "20:00"]],
      "4": [["09:00", "21:00"]], "5": [["09:00", "21:00"]], "6": [["08:00", "18:00"]],
    },
    horariosLabel: [
      [t("Seg a Qua", "Mon–Wed", "Lun a Mié"), "09:00 – 20:00"],
      [t("Qui e Sex", "Thu & Fri", "Jue y Vie"), "09:00 – 21:00"],
      [t("Sábado", "Saturday", "Sábado"), "08:00 – 18:00"],
    ],
    servicos: [
      { nome: t("Corte degradê", "Skin fade", "Corte degradado"), duracaoMin: 45, preco: 55, foto: `${IMG}/horizonte-corte.webp`, badge: t("MAIS PEDIDO", "MOST BOOKED", "EL MÁS PEDIDO"), descricao: t("Máquina e tesoura, acabamento na navalha.", "Clippers and scissors, razor finish.", "Máquina y tijera, acabado a navaja.") },
      { nome: t("Barba na navalha", "Razor beard", "Barba a navaja"), duracaoMin: 30, preco: 40, foto: `${IMG}/horizonte-barba.webp`, descricao: t("Toalha quente, desenho e hidratação.", "Hot towel, shaping and balm.", "Toalla caliente, perfilado e hidratación.") },
      { nome: t("Corte + barba", "Cut + beard", "Corte + barba"), duracaoMin: 75, preco: 85, precoDe: 95, badge: t("COMBO", "COMBO", "COMBO") },
      { nome: t("Sobrancelha", "Eyebrows", "Cejas"), duracaoMin: 15, preco: 20 },
      { nome: t("Pigmentação", "Beard pigment", "Pigmentación"), duracaoMin: 30, preco: 45 },
    ],
    profissionais: [],
    fotos: {
      hero: `${IMG}/horizonte-hero.webp`,
      galeria: ["cliente", "detalhe", "ambiente", "equipe", "cadeira"].map((n) => `${IMG}/horizonte-${n}.webp`),
    },
    historia: {
      titulo: t("Tradição de bairro, técnica de hoje", "Neighborhood tradition, modern craft", "Tradición de barrio, técnica de hoy"),
      paragrafos: [t(
        "Há oito anos em Pinheiros, a Horizonte junta o ritual da barbearia clássica com os cortes que estão nas ruas. Cadeira de couro, café passado e hora marcada sem fila.",
        "For eight years in Pinheiros, Horizonte has blended the classic barbershop ritual with the cuts you see on the street. Leather chairs, fresh coffee and no waiting.",
        "Hace ocho años en Pinheiros, Horizonte une el ritual de la barbería clásica con los cortes de la calle. Sillón de cuero, café recién hecho y sin filas.",
      )],
    },
    diferenciais: [
      t("Hora marcada, sem fila", "Booked times, no queue", "Con cita, sin filas"),
      t("Toalha quente em todo serviço de barba", "Hot towel on every beard service", "Toalla caliente en cada barba"),
      t("Café e cerveja gelada por conta da casa", "Coffee and cold beer on the house", "Café y cerveza fría por la casa"),
    ],
    avaliacoes: {
      nota: 4.8, total: 312, fonte: "Google",
      itens: [
        { autor: "Rafael M.", nota: 5, texto: t("Melhor degradê que já fiz. Atendimento pontual e o ambiente é muito bom.", "Best fade I've ever had. On time and a great place.", "El mejor degradado que me hicieron. Puntuales y muy buen ambiente.") },
        { autor: "Diego S.", nota: 5, texto: t("A barba na navalha com toalha quente é outro nível. Virei cliente fixo.", "The hot-towel razor beard is next level. I'm a regular now.", "La barba a navaja con toalla caliente es otro nivel. Ya soy cliente fijo.") },
        { autor: "Lucas P.", nota: 5, texto: t("Agendei pelo site em dois cliques e fui atendido na hora certa.", "Booked on the site in two taps and was seen right on time.", "Reservé en la web en dos clics y me atendieron a la hora.") },
      ],
    },
    faq: [
      { q: t("Preciso agendar?", "Do I need to book?", "¿Necesito reservar?"), a: t("Recomendamos — pelo site ou WhatsApp você garante o horário.", "We recommend it — book on the site or WhatsApp.", "Lo recomendamos — reserva por la web o WhatsApp.") },
      { q: t("Aceitam cartão e Pix?", "Do you take cards?", "¿Aceptan tarjeta?"), a: t("Sim, cartão, Pix e dinheiro.", "Yes, cards and cash.", "Sí, tarjeta y efectivo.") },
    ],
    booking: { slotMin: 30, diasFuturos: 14, antecedenciaMin: 60 },
    seo: { title: "Horizonte Barbearia · Pinheiros", description: "Barbearia em Pinheiros, São Paulo." },
  } as SiteConfig;
}
