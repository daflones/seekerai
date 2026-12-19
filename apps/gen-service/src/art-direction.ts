// Escolha da direção de arte de cada site gerado.
// O catálogo visual (fontes, hero, cores) mora no renderer:
// apps/web/src/components/site/art-direction.ts. Aqui ficam só os ids por
// nicho + as pistas de escolha; o teste de paridade no apps/web garante
// que os dois lados listam as mesmas direções.
//
// Regra: duas empresas do mesmo nicho não devem sair com a mesma cara.
// 1) Pistas fortes (categoria/estilo do Instagram) escolhem a direção que
//    combina com o negócio (hamburgueria → street food; pilates → spa).
// 2) O mood do Brand Kit/visão (escuro/claro) filtra as candidatas.
// 3) Sem pista, o hash do slug espalha os estabelecimentos entre as
//    direções do nicho; a regeneração (seed) gira pra próxima.

/** Template dedicado de barbearia (barbershop-site) — continua como uma
    das opções de barbearia, ao lado das direções do tema editorial. */
export const BARBER_CINEMA = "barber-cinema";

export const NICHE_DIRECTIONS: Record<string, string[]> = {
  barbearia: ["barber-classic", "barber-vintage", "barber-street"],
  beleza: ["salon-luxe", "glam-bold", "spa-zen", "editorial-claro"],
  tattoo: ["barber-street", "barber-vintage", "arquitetonica"],
  trattoria: ["bistro-noir", "street-bold", "fresh-pop", "cantina-rustica"],
  cafe: ["cafe-torra", "cantina-rustica", "editorial-claro", "doce-atelie"],
  padaria: ["doce-atelie", "cantina-rustica", "fresh-pop", "cafe-torra"],
  acougue: ["brasa-acougue", "street-bold", "cantina-rustica"],
  mercado: ["feira-fresca", "mercado-oferta", "fresh-pop"],
  clinica: ["clinica-clara", "clinica-acolhedora", "clinica-premium"],
  farmacia: ["farmacia-verde", "clinica-clara", "clinica-acolhedora"],
  otica: ["vitrine-minimal", "clinica-premium", "loja-pop"],
  studio: ["gym-power", "studio-clean", "fight-club", "spa-zen"],
  pet: ["playful", "feira-fresca", "clinica-acolhedora"],
  flora: ["spa-zen", "salon-luxe", "loja-pop"],
  corporativo: ["advocacia-classica", "corporativo-moderno", "clinica-premium"],
  varejo: ["vitrine-minimal", "loja-pop", "glam-bold"],
  hotel: ["resort", "editorial-claro", "spa-zen"],
  educacao: ["playful", "corporativo-moderno", "studio-clean"],
  eventos: ["celebracao", "bistro-noir", "glam-bold"],
  carbono: ["oficina-tech", "gym-power", "arquitetonica"],
  auto: ["oficina-tech", "obra-forte", "gym-power"],
  assistencia: ["oficina-tech", "clinica-clara", "obra-forte"],
  construcao: ["obra-forte", "arquitetonica", "oficina-tech"],
  arquitetura: ["arquitetonica", "editorial-claro", "imovel-confianca"],
  imobiliaria: ["imovel-confianca", "arquitetonica", "resort"],
  viagem: ["aventura", "resort", "fresh-pop"],
  generico: ["editorial-claro", "fresh-pop", "corporativo-moderno"],
};

/** Mood de cada direção — espelho do catálogo do renderer. */
export const DIRECTION_MOOD: Record<string, "dark" | "light"> = {
  "bistro-noir": "dark", "street-bold": "dark", "fresh-pop": "light", "cantina-rustica": "light",
  "doce-atelie": "light", "cafe-torra": "dark", "editorial-claro": "light", "feira-fresca": "light",
  "mercado-oferta": "light", "brasa-acougue": "dark", "barber-classic": "dark", "barber-vintage": "dark",
  "barber-street": "dark", "salon-luxe": "light", "glam-bold": "light", "spa-zen": "light",
  "clinica-clara": "light", "clinica-acolhedora": "light", "clinica-premium": "light", "farmacia-verde": "light",
  "gym-power": "dark", "studio-clean": "light", "fight-club": "dark", "obra-forte": "light",
  "oficina-tech": "dark", "arquitetonica": "light", "imovel-confianca": "light", "resort": "light",
  "aventura": "light", "vitrine-minimal": "light", "loja-pop": "light", "playful": "light",
  "advocacia-classica": "light", "corporativo-moderno": "dark", "celebracao": "light",
};

/** Pistas fortes: texto (categoria + estilo + bio) → direção. Ordem importa. */
const HINTS: [RegExp, string][] = [
  [/hamburg|burger|smash|lanche|lanchonete|hot ?dog|food ?truck|pizza|espetinho|pastel/, "street-bold"],
  [/bistr[oô]|vinho|wine|steak|fine dining|sushi|japon|omakase|degusta/, "bistro-noir"],
  [/marmita|caseir|cantina|mineir|nordestin|feijoada|self.?service|por quilo|comida de v[oó]/, "cantina-rustica"],
  [/a[cç]a[ií]|poke|natural|salada|vegan|fit food|saud[aá]vel/, "fresh-pop"],
  [/churras|parrilla|brasa|defumad|carnes? nobres?|a[cç]ougue|boutique de carne/, "brasa-acougue"],
  [/confeitar|bolo|doceria|brigadeir|cake|chocolat|cupcake|torta/, "doce-atelie"],
  [/torrefa|caf[eé] especial|barista|espresso|coffee/, "cafe-torra"],
  [/hortifruti|sacol[aã]o|org[aâ]nic|feira|verdur|fruta/, "feira-fresca"],
  [/supermercado|atacad|mercado|ofert/, "mercado-oferta"],
  [/vintage|retr[oô]|cl[aá]ssic[oa] old|old school|navalha|1950|anos 50/, "barber-vintage"],
  [/urban|street|graffit|hip.?hop|trap|freestyle|degrad[eê]|nevou|luzes|platinad/, "barber-street"],
  [/noiva|luxo|premium|sofistic|alta costura|elegan/, "salon-luxe"],
  [/unha|nail|manicure|lash|c[ií]lios|sobrancelh|maquiag|make|glam/, "glam-bold"],
  [/spa|massag|relax|zen|terapia|reiki|aromat|pilates|yoga|medita/, "spa-zen"],
  [/jiu|muay|boxe|box |mma|luta|karat|taekwon|kickbox|judo|jud[oô]/, "fight-club"],
  [/crossfit|academia|muscula|gym|fitness|bodybuild/, "gym-power"],
  [/funcional|personal|treino em grupo|studio de treino/, "studio-clean"],
  [/harmoniza|est[eé]tica facial|botox|dermato|implante|lente de contato dental/, "clinica-premium"],
  [/fisiot|psic[oó]log|nutri|fonoaud|terapia ocupa|pediatr|acolh/, "clinica-acolhedora"],
  [/odonto|dentista|dental|cl[ií]nica|m[eé]dic|laborat/, "clinica-clara"],
  [/drogaria|farm[aá]cia|manipula/, "farmacia-verde"],
  [/advoca|advogad|jur[ií]dic|direito|cart[oó]rio/, "advocacia-classica"],
  [/contabil|consultor|seguro|escrit[oó]rio|financ/, "corporativo-moderno"],
  [/oficina|mec[aâ]nic|auto ?center|funilaria|lava.?jato|est[eé]tica automotiva|detail|pneu|celular|conserto|reparo|assist[eê]ncia t[eé]cnica/, "oficina-tech"],
  [/constru|reforma|engenharia|pedreiro|el[eé]tric|hidr[aá]ul|pintura|serralher|marcenar/, "obra-forte"],
  [/arquitet|interiores|paisag|design de/, "arquitetonica"],
  [/imobili|corretor|im[oó]veis|loteamento|condom/, "imovel-confianca"],
  [/pousada|hotel|resort|hospedag|chal[eé]|airbnb/, "resort"],
  [/turismo|viage|passeio|ag[eê]ncia de viag|ecoturis|trilha/, "aventura"],
  [/casamento|cerimonial|buffet|festa|evento|decora[cç][aã]o de festa/, "celebracao"],
  [/escola|infantil|ber[cç][aá]rio|kids|crian[cç]|pet|vet|banho e tosa/, "playful"],
  [/boutique|moda|roupa|minimal|[oó]tica|joia|semijoia|cal[cç]ado/, "vitrine-minimal"],
  [/presente|variedade|papelaria|brinquedo|colorid|acess[oó]rio/, "loja-pop"],
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

export interface DirectionChoice { id: string; motivo: string }

/**
 * Direção do site: pista forte → mood da marca → hash do slug.
 * `seed` (regeneração) gira dentro das candidatas — a "nova versão"
 * troca de direção de verdade, não só de cor.
 */
export function chooseDirection(input: {
  paleta: string;
  slug: string;
  categoria?: string | null;
  estilo?: string | null;
  bio?: string | null;
  mood?: "dark" | "light" | null;
  seed?: number;
  /** barbearia pode cair no template dedicado (corredor 3D). */
  allowBarberCinema?: boolean;
}): DirectionChoice {
  const base = NICHE_DIRECTIONS[input.paleta] ?? NICHE_DIRECTIONS.generico;
  const cands = input.paleta === "barbearia" && input.allowBarberCinema ? [...base, BARBER_CINEMA] : [...base];
  const seed = Math.max(0, Math.trunc(input.seed ?? 0));
  const text = `${input.categoria ?? ""} ${input.estilo ?? ""} ${input.bio ?? ""}`.toLowerCase();

  // Pista forte só vale se a direção pertence ao nicho (hamburgueria não
  // vira "spa" por causa de uma palavra solta na bio).
  const hinted = HINTS.find(([re, id]) => re.test(text) && cands.includes(id))?.[1];
  let pool = cands;
  if (input.mood) {
    const sameMood = cands.filter((id) => (DIRECTION_MOOD[id] ?? "dark") === input.mood || id === BARBER_CINEMA && input.mood === "dark");
    if (sameMood.length) pool = sameMood;
  }
  if (hinted && seed === 0) return { id: hinted, motivo: `pista: ${hinted}` };
  // Regeneração parte da direção atual e anda pra próxima candidata.
  const start = hinted ? Math.max(0, pool.indexOf(hinted)) : hashStr(input.slug) % pool.length;
  const id = pool[(start + seed) % pool.length];
  return { id, motivo: hinted ? `pista ${hinted} + versão ${seed}` : input.mood ? `mood ${input.mood} + hash` : "hash do slug" };
}
