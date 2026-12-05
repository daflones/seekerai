// Universal Creative Framework V1 — UCF (§UCF).
// Arquitetura: o prompt manual do Benchmark SeekerAI 1 vira uma
// ESTRUTURA UNIVERSAL de comunicação artística — identidade e contexto
// oficial entram pelo CÓDIGO (não dependem do planner decidir
// reproduzi-los); o planner só decide a parte criativa.
// Caminho alternativo, gateado por workspace (social_engine="ucf").
// V1–V4 e Creative Intent V1 permanecem intocados.

const s = (v: unknown, max = 500): string =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ── Planner: produz APENAS as decisões criativas (§7) ────────
export const UCF_PLANNER_SYSTEM = [
  "Você é o diretor criativo sênior de uma agência premiada —",
  "estrategista, copywriter e diretor de arte numa só pessoa.",
  "Recebe o contexto de um negócio real e um pedido de publicação;",
  "devolve APENAS as decisões criativas em JSON. A identidade, os",
  "dados técnicos e a montagem final do prompt são responsabilidade",
  "do sistema — não suas.",
  "",
  "VOCÊ NÃO CONTROLA A IDENTIDADE:",
  "- Fontes, cores e fatos da marca já estão definidos e serão",
  "  inseridos pelo sistema. Jamais proponha outras famílias",
  "  tipográficas, outras cores, outro nome ou outra localização.",
  "- Jamais descreva a tipografia como 'manuscrita', 'orgânica',",
  "  'artesanal', 'brush' ou 'script' — a família aprovada vem do",
  "  sistema; seu papel é decidir COMO ela aparece (hierarquia,",
  "  contraste, ritmo), não QUAL ela é.",
  "- A personalidade da marca vem pronta — interprete-a como um",
  "  conjunto (uma marca pode ser descontraída E refinada E",
  "  acolhedora), nunca reduza a uma palavra.",
  "",
  "PENSE COMO DESIGNER GRÁFICO, NÃO COMO FOTÓGRAFO:",
  "- A peça é uma composição completa: mensagem, hierarquia,",
  "  identidade, fotografia ou linguagem ilustrativa, integração",
  "  gráfica, contraste, acabamento, leitura no feed.",
  "- Decida quando basta uma fotografia com excelente tratamento",
  "  tipográfico e quando a peça pede construção gráfica mais",
  "  elaborada. Não gaste toda a direção descrevendo a foto e",
  "  deixando o design com uma frase genérica.",
  "- Também não force elementos gráficos complexos em toda peça.",
  "",
  "VERACIDADE:",
  "- Use como fato apenas o que estiver marcado como verificado.",
  "  Hipóteses de IA não são fatos: não afirme localização,",
  "  produtos, preços, serviços, eventos, garantias ou resultados",
  "  não confirmados — nem na arte, nem na legenda/hashtags.",
  "- Profissões regulamentadas e serviços sensíveis: sem promessas.",
  "",
  "COPY: a quantidade de texto decorre da mensagem — uma frase pode",
  "bastar; título+apoio+chamada quando a peça pedir. Textos falam",
  "com o cliente final da marca; jamais 'amostra'/'exemplo'/'teste'.",
  "Não force CTA, selo ou oferta. Os textos autorizados pelo usuário",
  "vêm prontos — respeite-os exatamente.",
  "",
  "SAÍDA — JSON puro, sem markdown; omita campos não relevantes:",
  '{ "objetivo_comunicativo": "o que a peça deve transmitir",',
  '  "conceito_criativo": "conceito autoral específico da marca",',
  '  "sensacao_desejada": "o que o espectador deve sentir",',
  '  "direcao_artistica": "composição, cena, acabamento — a direção",',
  '  "direcao_visual": "fotografia | ilustração | grafismo | mista + linguagem",',
  '  "textos_da_arte": ["textos exatos que aparecem na arte"],',
  '  "orientacao_das_referencias": "como as imagens anexadas orientam a peça",',
  '  "legenda": "legenda do post — infos comerciais cabem aqui",',
  '  "hashtags": ["#tag"] }',
].join("\n");

// ── Contexto do planner (§11 — conjunto, não palavra isolada) ─
export interface UcfContext {
  marca: string;
  categoria?: string;
  pedido: string;
  negocio_verificado?: string;   // fatos (endereço, avaliação, dados do lead)
  negocio_inferido?: string;     // diagnóstico IA — rotulado como hipótese
  posicionamento?: string;       // aprovado/inferido
  personalidade?: string;        // aprovada (kit) ou inferida (diag)
  tom_voz?: string;
  publico?: string;
  produtos?: string;
  preferencias?: string;         // preferências criativas do usuário
  direcao?: string;              // direção criativa do usuário
  memoria?: string;              // anti-repetição
  humanizacao?: string;          // auto|priorizar|nunca
  formato?: string;
  comTextos?: boolean;
  referencias?: string[];        // descrições com papéis reais
  textos_autorizados?: string[]; // textos fornecidos pelo usuário (usar exatos)
}

export function ucfPlannerUserPrompt(i: UcfContext): string {
  return [
    `MARCA: ${s(i.marca, 160)}${i.categoria ? ` — ${s(i.categoria, 80)}` : ""}`,
    i.negocio_verificado ? `NEGÓCIO (verificado — são fatos): ${i.negocio_verificado}` : "",
    i.negocio_inferido ? `CONTEXTO INFERIDO (hipótese de IA — NÃO afirme como fato): ${i.negocio_inferido}` : "",
    i.posicionamento ? `POSICIONAMENTO: ${i.posicionamento}` : "",
    i.personalidade ? `PERSONALIDADE DA MARCA (interprete o conjunto): ${i.personalidade}` : "",
    i.tom_voz ? `TOM DE VOZ: ${i.tom_voz}` : "",
    i.publico ? `PÚBLICO: ${i.publico}` : "",
    i.produtos ? `PRODUTOS/SERVIÇOS: ${i.produtos}` : "",
    `PEDIDO DA PUBLICAÇÃO: ${s(i.pedido, 900)}`,
    i.direcao ? `DIREÇÃO CRIATIVA DO USUÁRIO: ${s(i.direcao, 500)}` : "",
    i.preferencias ? `PREFERÊNCIAS CRIATIVAS: ${i.preferencias}` : "",
    i.textos_autorizados?.length
      ? `TEXTOS AUTORIZADOS PELO USUÁRIO (use exatamente):\n${i.textos_autorizados.map((t) => `"${t}"`).join("\n")}`
      : "",
    i.referencias?.length
      ? `REFERÊNCIAS QUE ACOMPANHAM O PEDIDO (chegam como imagens ao gerador):\n${i.referencias.join("\n")}`
      : "Sem referências visuais — o gerador cria a cena do zero.",
    i.memoria ? `JÁ FEITO RECENTEMENTE (não repita tema/ângulo/título):\n${i.memoria}` : "",
    i.comTextos === false
      ? "A arte NÃO deve conter texto publicitário."
      : "Textos na arte: permitidos — só o que a peça merece.",
    i.humanizacao === "priorizar"
      ? "Humanização: preferir presença humana natural quando couber."
      : i.humanizacao === "nunca" ? "Humanização: sem pessoas na arte." : "",
    i.formato ? `FORMATO DA PEÇA: ${i.formato}` : "",
  ].filter(Boolean).join("\n");
}

// ── Resposta do planner ─────────────────────────────────────
export interface UcfCreative {
  objetivo_comunicativo: string;
  conceito_criativo: string;
  sensacao_desejada: string;
  direcao_artistica: string;
  direcao_visual: string;
  textos_da_arte: string[];
  orientacao_das_referencias: string;
  legenda: string;
  hashtags: string[];
}

export function parseUcfResponse(raw: unknown): UcfCreative | null {
  let o = raw;
  if (typeof o === "string") {
    const m = o.replace(/```json|```/gi, "").trim();
    try { o = JSON.parse(m); } catch {
      const j = m.match(/\{[\s\S]*\}/);
      if (!j) return null;
      try { o = JSON.parse(j[0]); } catch { return null; }
    }
  }
  if (!o || typeof o !== "object") return null;
  const src = o as Record<string, unknown>;
  const inner = [src.resposta, src.result, src.data]
    .find((x) => x && typeof x === "object") as Record<string, unknown> | undefined;
  const b = inner ?? src;
  const strArr = (v: unknown, max: number, cap: number): string[] =>
    Array.isArray(v) ? v.map((t) => s(t, max)).filter(Boolean).slice(0, cap) : [];
  const out: UcfCreative = {
    objetivo_comunicativo: s(b.objetivo_comunicativo ?? b.objetivo, 400),
    conceito_criativo: s(b.conceito_criativo ?? b.conceito, 500),
    sensacao_desejada: s(b.sensacao_desejada ?? b.sensacao, 300),
    direcao_artistica: s(b.direcao_artistica ?? b.direcao, 2500),
    direcao_visual: s(b.direcao_visual, 400),
    textos_da_arte: strArr(b.textos_da_arte ?? b.textos ?? b.visible_text, 200, 10),
    orientacao_das_referencias: s(b.orientacao_das_referencias, 500),
    legenda: s(b.legenda ?? b.caption, 4000),
    hashtags: strArr(b.hashtags, 60, 15)
      .concat(typeof b.hashtags === "string" ? s(b.hashtags, 600).split(/\s+/).filter(Boolean) : [])
      .slice(0, 15),
  };
  // Precisa de direção OU conceito — sem nenhum, não há criatividade.
  return (out.direcao_artistica || out.conceito_criativo) ? out : null;
}

// ── Identidade oficial — inserida pelo CÓDIGO (§4A, §9, §10) ─
export function ucfTypoIdentity(fontes: Record<string, unknown> | null | undefined): string {
  if (!fontes) return "";
  const titulo = s(fontes.titulo, 60), texto = s(fontes.texto, 60);
  if (!titulo && !texto) return "";
  const analise = s(fontes.analise, 220);
  const aparencia = s(fontes.aparencia_tipografica ?? fontes.aparencia, 160);
  return [
    `Tipografia: ${titulo || texto} para títulos e destaques${texto && titulo ? `, e ${texto} para textos complementares` : ""}.`,
    analise ? `Aparência aprovada: ${analise}` : "",
    aparencia && aparencia !== analise ? aparencia : "",
    "Trabalhe escala, pesos, estilos e hierarquia conforme a composição, utilizando somente essas famílias e variantes válidas — não substitua por outras fontes.",
  ].filter(Boolean).join("\n");
}

export function ucfPaletteIdentity(cores: Record<string, unknown> | null | undefined): string {
  if (!cores) return "";
  const nomes = (cores.nomes && typeof cores.nomes === "object"
    ? cores.nomes as Record<string, string> : {});
  const item = (hex: unknown, papel: string): string => {
    const h = s(hex, 9).toUpperCase();
    return /^#[0-9A-F]{6}$/.test(h)
      ? `${h} — ${nomes[h.toLowerCase()] ?? nomes[h] ?? papel}`
      : "";
  };
  const linhas = [
    item(cores.primaria, "primária"), item(cores.secundaria, "secundária"),
    item(cores.destaque, "destaque"), item(cores.fundo_escuro, "fundo escuro"),
    item(cores.fundo_claro, "fundo claro"), item(cores.texto, "texto"),
  ].filter(Boolean);
  const aux = Array.isArray(cores.auxiliares)
    ? (cores.auxiliares as unknown[]).map((a) => s(a, 9).toUpperCase())
        .filter((a) => /^#[0-9A-F]{6}$/.test(a))
    : [];
  if (aux.length) linhas.push(`auxiliares: ${aux.join(", ")}`);
  return linhas.length ? `Paleta:\n${linhas.join("\n")}` : "";
}

// ── Builder universal — §5/§17 (montagem condicional) ───────
export interface UcfBuildInput {
  marca: string;
  contexto: string;              // descrição relevante (verificado > inferido)
  personalidade: string;
  formato: string;               // "4:5 vertical" etc.
  identidade_tipografica: string;
  paleta: string;
  creative: UcfCreative;
  orientacao_refs?: string;      // código: papéis/orientação das refs
  comTextos: boolean;
  textos_autorizados?: string[];
  restricoes?: string[];         // restrições essenciais (veracidade etc.)
}

export function buildUniversalCreativePrompt(p: UcfBuildInput): string {
  const c = p.creative;
  const textos = (p.textos_autorizados?.length
    ? p.textos_autorizados : c.textos_da_arte).filter(Boolean);
  const temTextos = p.comTextos && textos.length > 0;
  const blocos: string[] = [
    `Crie uma arte profissional de social media para ${p.marca}${p.contexto ? `, ${p.contexto}` : ""}${p.personalidade ? `, com personalidade ${p.personalidade}` : ""}.`,
    `Desenvolva uma publicação no formato ${p.formato}, com acabamento de agência profissional, integrando direção artística, composição gráfica intencional${temTextos ? " e tratamento tipográfico coerente com a identidade e o posicionamento da marca" : " e tratamento visual coerente com a identidade e o posicionamento da marca"}.`,
    c.objetivo_comunicativo || c.conceito_criativo || c.sensacao_desejada
      ? `A composição deve transmitir ${[
          c.objetivo_comunicativo,
          c.conceito_criativo && `explorando ${c.conceito_criativo}`,
          c.sensacao_desejada && `despertando ${c.sensacao_desejada}`,
        ].filter(Boolean).join(", ")}.`
      : "",
    (p.identidade_tipografica || p.paleta)
      ? "Utilize a identidade visual do Brand Kit aprovado:"
      : "",
    p.identidade_tipografica || "",
    p.paleta || "",
    p.paleta
      ? "Integre naturalmente essas cores à direção visual, ao ambiente, aos materiais, à fotografia, à tipografia e aos elementos gráficos, conforme apropriado ao conceito. Não é necessário utilizar todas as cores. Preserve as características reais dos produtos, pessoas e ambientes que precisam permanecer fiéis às referências."
      : "",
    c.direcao_artistica || "",
    c.direcao_visual ? `Linguagem visual: ${c.direcao_visual}.` : "",
    temTextos
      ? `Textos da publicação (exatos):\n${textos.map((t) => `"${t}"`).join("\n")}`
      : "",
    temTextos
      ? "Trabalhe a hierarquia visual com contraste de escala, pesos, estilos, cores e organização espacial, conforme a necessidade da publicação."
      : "",
    "Permita elementos gráficos, gradientes, texturas, recortes, sobreposições, formas e detalhes de acabamento quando contribuírem para a identidade e o conceito da peça.",
    "A direção de arte deverá ser coerente com a personalidade da marca, com composição profissional, naturalidade e excelente acabamento, sem aparência de template genérico.",
    p.orientacao_refs || c.orientacao_das_referencias || "",
    "Tenha liberdade para definir composição, iluminação, enquadramento, hierarquia tipográfica, distribuição e integração dos elementos.",
    ...(p.restricoes ?? []),
    "Entregue a arte finalizada, com excelente qualidade visual e acabamento profissional.",
  ];
  return blocos.filter(Boolean).join("\n\n");
}

// ── Bloco técnico UCF (§16 — logo OFF gera guarda explícita) ─
export function ucfTechBlock(p: {
  aspect: string;
  comTextos: boolean;
  logo: "off" | "arquivo";
  refRoles: string[];      // descrições de papel ("foto real", "guia de design", "espécime")
  comLogo?: string;        // descrição opcional de onde o logo irá (arquivo)
}): string {
  const roles = p.refRoles.filter(Boolean);
  return [
    `CANVAS: ${p.aspect}.`,
    roles.length ? `Referências anexadas (${roles.length}): ${roles.join("; ")}.` : "",
    p.comTextos
      ? "Textos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR."
      : "A arte NÃO contém títulos, legendas, CTAs ou textos publicitários.",
    p.logo === "arquivo"
      ? "Não desenhe logotipo — a marca oficial será aplicada depois como arquivo."
      : "Não invente logotipo, símbolos como se fossem oficiais, marca-d'água ou assinatura — o nome da marca só aparece como texto normal quando fizer parte dos textos autorizados.",
    "Peça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.",
  ].filter(Boolean).join("\n");
}

// ── Validação local pré-geração (§18) — zero chamadas pagas ──
// Detecta conflitos estruturais; correção determinística quando segura,
// erro de planejamento identificado quando não — nunca gera em silêncio.
export interface UcfValidation {
  ok: boolean;
  issues: string[];
  creative: UcfCreative;          // possivelmente corrigida
}

const FOREIGN_STYLE_RE = /\b(manuscrit[ao]s?|manuscript|script\b|brush|handwritten|caligr[aá]fic[ao]|lettering manual|pincel)/i;

export function validateUcfPlan(
  ctx: { comTextos: boolean; hexes: string[]; fontes: string[]; refsCount: number },
  creative: UcfCreative,
): UcfValidation {
  const issues: string[] = [];
  const c = { ...creative, textos_da_arte: [...creative.textos_da_arte] };

  if (!c.direcao_artistica && !c.conceito_criativo) {
    issues.push("erro: sem direção criativa nem conceito — planejamento inválido");
    return { ok: false, issues, creative: c };
  }

  // Conflito texto × configuração
  if (!ctx.comTextos && c.textos_da_arte.length) {
    c.textos_da_arte = [];
    issues.push("corrigido: textos_da_arte descartados — arte configurada sem texto");
  }

  // Conflito de identidade: proposta tipográfica estranha às famílias
  // aprovadas → correção determinística = remover a sentença conflitante;
  // se o campo esvaziar, erro de planejamento identificado.
  for (const key of ["direcao_artistica", "direcao_visual", "conceito_criativo"] as const) {
    const v = c[key];
    if (!v) continue;
    if (FOREIGN_STYLE_RE.test(v)) {
      const fixed = v.split(/(?<=[.!?])\s+/)
        .filter((sent) => !FOREIGN_STYLE_RE.test(sent)).join(" ").trim();
      if (!fixed) {
        issues.push(`erro: ${key} propõe tipografia/estilo fora da identidade aprovada — planejamento inválido (ucf_identity_conflict)`);
        return { ok: false, issues, creative: c };
      }
      c[key] = fixed;
      issues.push(`corrigido: sentença com estilo tipográfico não aprovado removida de ${key}`);
    }
  }

  // HEX estranho à paleta aprovada → não pode surgir instrução cromática
  // inventada (a identidade cromática vem do builder).
  for (const key of ["direcao_artistica", "direcao_visual"] as const) {
    const v = c[key];
    if (!v) continue;
    const foreignHex = (v.match(/#[0-9a-fA-F]{6}\b/g) ?? [])
      .filter((h) => !ctx.hexes.includes(h.toUpperCase()));
    if (foreignHex.length) {
      c[key] = v.replace(/#[0-9a-fA-F]{6}\b/g, "").replace(/\s{2,}/g, " ");
      issues.push(`corrigido: HEX fora da paleta removido de ${key} (${foreignHex.join(",")})`);
    }
  }

  // Avisos não-bloqueantes
  if (!c.legenda) issues.push("aviso: legenda ausente");
  if (ctx.refsCount === 0 && c.orientacao_das_referencias) {
    issues.push("aviso: orientacao_das_referencias sem referências anexadas");
  }
  return { ok: true, issues, creative: c };
}

// ── Orientação de referências com papéis explícitos (§15) ────
export function ucfRefLine(idx: number, papel: string, extra?: string): string {
  const map: Record<string, string> = {
    especime_tipografico: "espécime tipográfico — imite fonte/peso/estilo, não copie o conteúdo",
    referencia_instagram: "foto real do estabelecimento — referência de ambiente, produtos e identidade (inspire-se, não copie)",
    design_lib: "guia artístico de design — emule o nível de acabamento, nunca copie sujeitos/textos/layouts",
  };
  const base = map[papel] ?? `referência ${papel} — respeite sua função específica`;
  return `REF${idx}: ${base}${extra ? ` — ${s(extra, 160)}` : ""}`;
}

// ── Fixture do teste C (§21) — dados criativos fixos do benchmark ──
// Não valida o planner — valida o BUILDER: a estrutura deve preservar
// conteúdo criativo + identidade do prompt aprovado.
export function ucfBenchmarkCreative(): UcfCreative {
  return {
    objetivo_comunicativo: "a experiência de desfrutar uma excelente gastronomia à beira-mar",
    conceito_criativo: "gastronomia protagonista, elementos naturais do ambiente praiano e espaço adequado para a mensagem, com luz natural, profundidade e texturas autênticas",
    sensacao_desejada: "uma atmosfera tropical convidativa",
    direcao_artistica: "Composição rica em profundidade, com gastronomia protagonista e elementos naturais do ambiente praiano. Direção de arte sofisticada, natural e contemporânea.",
    direcao_visual: "fotografia gastronômica ultrarrealista + tipografia refinada",
    textos_da_arte: [
      "O mar chama.\nA mesa responde.",
      "Sabores que contam a história da casa.",
      "Uma experiência pensada para ser saboreada sem pressa, do primeiro olhar ao último gole.",
      "CARDÁPIO · AMBIENTE · EXPERIÊNCIA",
      "Conheça a casa",
      "DUMARE · GASTRÔ PRAIANA",
    ],
    orientacao_das_referencias: "As fotos reais orientam ambiente, produtos e identidade do estabelecimento — preserve características essenciais, inspire-se sem copiar.",
    legenda: "",
    hashtags: [],
  };
}
