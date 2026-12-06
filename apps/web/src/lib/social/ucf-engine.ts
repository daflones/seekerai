// Universal Creative Framework V1 — UCF (§UCF, refinamento técnico R1).
// Arquitetura: o prompt manual do Benchmark SeekerAI 1 vira uma
// ESTRUTURA UNIVERSAL de comunicação artística — identidade e contexto
// oficial entram pelo CÓDIGO (não dependem do planner decidir
// reproduzi-los); o planner só decide a parte criativa, CONHECENDO a
// identidade aprovada como contexto (pode decidir COMO usar, jamais
// substituir). Caminho alternativo, gateado por workspace
// (social_engine="ucf"). V1–V4 e Creative Intent V1 intocados.

const s = (v: unknown, max = 500): string =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// Textos exatos (arte/legenda) preservam quebras intencionais (§8) —
// nunca cortamos no meio: só normalizamos pontas e mantemos o conteúdo.
const sKeep = (v: unknown): string => String(v ?? "").trim();
const sSoft = (v: unknown, max = 500): string => {
  const t = String(v ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  // Corta no fim da última sentença antes do limite — nunca mid-frase.
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("; "));
  return (end > max * 0.5 ? cut.slice(0, end + 1) : cut).trim();
};

const HEX_RE = /#[0-9a-fA-F]{6}\b/g;
const isHex = (v: unknown): v is string =>
  typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v.trim());
const upHex = (v: unknown): string => isHex(v) ? v.trim().toUpperCase() : "";

// ── Planner: produz APENAS as decisões criativas (§7/§1) ─────
export const UCF_PLANNER_SYSTEM = [
  "Você é o diretor criativo sênior de uma agência premiada —",
  "estrategista, copywriter e diretor de arte numa só pessoa.",
  "Recebe o contexto de um negócio real e um pedido de publicação;",
  "devolve APENAS as decisões criativas em JSON. A montagem final do",
  "prompt é responsabilidade do sistema — não sua.",
  "",
  "IDENTIDADE APROVADA — CONTEXTO OBRIGATÓRIO:",
  "- O contexto traz as famílias tipográficas, a paleta (HEX + função)",
  "  e a personalidade aprovadas. Você decide COMO usá-las — hierarquia,",
  "  ênfase, integração à cena — mas JAMAIS as substitui: não proponha",
  "  outras famílias, outros nomes de fonte, outros códigos de cor,",
  "  outro nome de marca ou outra localização.",
  "- Características tipográficas da identidade aprovada são legítimas:",
  "  manuscrita, caligráfica, orgânica ou artesanal quando a identidade",
  "  for assim — e ilustrativas quando forem elementos gráficos, não",
  "  propostas de fonte. O que é proibido é propor uma identidade",
  "  alternativa à aprovada.",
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
  "- Repertório disponível, a usar quando o conceito pedir:",
  "  gradientes, texturas, recortes, sobreposições de imagem,",
  "  elementos gráficos autorais, contrastes de escala e peso,",
  "  diagramação não trivial, detalhes de acabamento. Minimalismo",
  "  NÃO é ausência de direção — peça simples também tem composição",
  "  intencional, e fotografia profissional não é design gráfico.",
  "- Também não force elementos gráficos complexos em toda peça,",
  "  nem destaque cromático onde o conceito não pede — nenhuma",
  "  técnica é obrigatória; todas são escolha.",
  "",
  "DADOS COMERCIAIS — CONTEXTO, NÃO CONTEÚDO AUTOMÁTICO:",
  "- Endereço, telefone, WhatsApp, horário e dados verificados do",
  "  negócio existem para INFORMAR suas decisões (ex.: tom local,",
  "  assinatura quando fizer sentido). NÃO são conteúdo obrigatório:",
  "  só aparecem na arte quando o objetivo comunicativo pedir",
  "  (campanha de visitação, inauguracao, delivery) ou o usuário",
  "  solicitar. Na legenda cabem livremente quando relevantes.",
  "- Não force assinatura com endereço, nome da marca, slogan ou",
  "  CTA em toda peça — presença de marca decorre do conceito.",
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
  '  "orientacao_das_referencias": "como as imagens anexadas contribuem ao conceito",',
  '  "legenda": "legenda do post — infos comerciais cabem aqui",',
  '  "hashtags": ["#tag"] }',
].join("\n");

// ── Contexto do planner (§11 — conjunto; §1 — identidade como
// contexto para as decisões, não como autoridade do planner) ──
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
  direcao_arte?: string;         // direção artística aprovada do kit
  tipografia?: string;           // identidade tipográfica concisa (§1)
  paleta?: string;               // identidade cromática concisa (§1)
  memoria?: string;              // anti-repetição
  humanizacao?: string;          // auto|priorizar|nunca
  formato?: string;
  comTextos?: boolean;
  referencias?: string[];        // descrições com papéis reais
  textos_autorizados?: string[]; // textos fornecidos pelo usuário (usar exatos)
  kit_aprovado?: boolean;        // §7 — fallback p/ kit não aprovado nunca é "identidade aprovada"
  pedido_livre?: boolean;        // §7 — sem objetivo informado: planner escolhe o tema
}

export function ucfPlannerUserPrompt(i: UcfContext): string {
  return [
    `MARCA: ${s(i.marca, 160)}${i.categoria ? ` — ${s(i.categoria, 80)}` : ""}`,
    i.negocio_verificado
      ? `NEGÓCIO (verificado — fatos; CONTEXTO para suas decisões, não conteúdo automático da arte): ${i.negocio_verificado}`
      : "",
    i.negocio_inferido ? `CONTEXTO INFERIDO (hipótese de IA — NÃO afirme como fato): ${i.negocio_inferido}` : "",
    i.posicionamento ? `POSICIONAMENTO: ${i.posicionamento}` : "",
    i.personalidade ? `PERSONALIDADE DA MARCA (interprete o conjunto): ${i.personalidade}` : "",
    i.tom_voz ? `TOM DE VOZ: ${i.tom_voz}` : "",
    (i.tipografia || i.paleta)
      ? (i.kit_aprovado === false
        ? `IDENTIDADE DO BRAND KIT (versão NÃO aprovada — rascunho de referência):\n${[i.tipografia, i.paleta].filter(Boolean).join("\n")}`
        : `IDENTIDADE VISUAL APROVADA (contexto — você decide COMO usar, nunca substitui):\n${[i.tipografia, i.paleta].filter(Boolean).join("\n")}`)
      : "",
    i.direcao_arte ? `DIREÇÃO ARTÍSTICA APROVADA DO BRAND KIT: ${i.direcao_arte}` : "",
    i.publico ? `PÚBLICO: ${i.publico}` : "",
    i.produtos ? `PRODUTOS/SERVIÇOS: ${i.produtos}` : "",
    `PEDIDO DA PUBLICAÇÃO: ${s(i.pedido, 900)}`,
    i.pedido_livre
      ? "Objetivo livre: VOCÊ escolhe o tema — varie entre institucional, produto, educativo, bastidores, cultura da marca ou oferta, coerente com a marca e DIFERENTE das artes recentes."
      : "",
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

// ── Resposta do planner (§8 — textos/legenda preservam quebras;
// limites excessivos viram issue na validação, nunca corte mudo) ─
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
  const strArr = (v: unknown, cap: number): string[] =>
    Array.isArray(v) ? v.map((t) => sKeep(t)).filter(Boolean).slice(0, cap) : [];
  const out: UcfCreative = {
    objetivo_comunicativo: sSoft(b.objetivo_comunicativo ?? b.objetivo, 600),
    conceito_criativo: sSoft(b.conceito_criativo ?? b.conceito, 800),
    sensacao_desejada: sSoft(b.sensacao_desejada ?? b.sensacao, 400),
    direcao_artistica: sSoft(b.direcao_artistica ?? b.direcao, 4000),
    direcao_visual: sSoft(b.direcao_visual, 600),
    textos_da_arte: strArr(b.textos_da_arte ?? b.textos ?? b.visible_text, 10),
    orientacao_das_referencias: sSoft(b.orientacao_das_referencias, 800),
    legenda: sKeep(b.legenda ?? b.caption),   // quebras intencionais valem
    hashtags: strArr(b.hashtags, 15)
      .concat(typeof b.hashtags === "string" ? sKeep(b.hashtags).split(/\s+/).filter(Boolean) : [])
      .slice(0, 15),
  };
  // Precisa de direção OU conceito — sem nenhum, não há criatividade.
  return (out.direcao_artistica || out.conceito_criativo) ? out : null;
}

// ── Descrição cromática local e conservadora (§2 + refinamento §4) ──
// Usada APENAS quando o kit não traz nome confiável para aquele HEX
// exato. Classifica por croma (distância do neutro), luminosidade e
// matiz — tons quase-neutros ganham tinta ("branco frio levemente
// azulado") em vez de nome cromático errado. Sem descrição confiável,
// retorna "" — o builder preserva só HEX + função.
const HUES: [number, string][] = [
  [15, "vermelho"], [30, "terracota"], [50, "dourado"], [62, "amarelo"],
  [85, "verde-lima"], [140, "verde"], [162, "verde-água"], [178, "turquesa"],
  [200, "azul-petróleo"], [222, "azul"], [250, "azul-violeta"],
  [282, "violeta"], [315, "magenta"], [340, "rosa"], [360, "vermelho"],
];
function describeHex(hex: string): string {
  const h = parseInt(hex.slice(1), 16);
  const r = (h >> 16) / 255, g = ((h >> 8) & 255) / 255, b = (h & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2, d = mx - mn; // d = croma (0 = neutro puro)
  let hue = 0;
  if (d > 0) {
    const seg = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue = seg * 60; if (hue < 0) hue += 360;
  }
  const tinta = (): string => {
    if (d < 0.02) return ""; // neutro demais para nomear tinta
    const warm = r - b;
    if (Math.abs(warm) < 0.03 && Math.abs(g - (r + b) / 2) < 0.03) return "";
    if (hue >= 150 && hue <= 210) return "levemente azulado";
    if (hue > 210 && hue <= 260) return "levemente azulado";
    if (hue > 260 && hue <= 320) return "levemente arroxeado";
    if (hue > 320 || hue < 20) return "levemente rosado";
    if (hue >= 20 && hue <= 55) return "levemente dourado";
    if (hue > 55 && hue <= 100) return "levemente esverdeado";
    return "levemente esverdeado";
  };
  // Quase-neutro: croma baixo → branco/grafite/cinza + tinta.
  if (d < 0.09) {
    const t = tinta();
    if (l > 0.9) return `branco ${b > r ? "frio" : r > b ? "quente" : "neutro"}${t ? ` ${t}` : ""}`;
    if (l > 0.78) return `branco sujo${t ? ` ${t}` : ""}`;
    if (l < 0.16) return `grafite escuro${t ? ` ${t}` : ""}`;
    if (l < 0.28) return `grafite${t ? ` ${t}` : ""}`;
    if (l < 0.5) return `cinza${t ? ` ${t}` : ""}`;
    return `cinza claro${t ? ` ${t}` : ""}`;
  }
  const base = HUES.find(([lim]) => hue < lim)?.[1] ?? "";
  if (!base) return "";
  const sat = d / (1 - Math.abs(2 * l - 1) || 1);
  // Qualidade por luminosidade e saturação — não só matiz.
  const qual =
    l < 0.22 ? "profundo"
    : l < 0.32 && sat > 0.5 ? "fechado"
    : l > 0.82 ? "claro"
    : l > 0.6 && sat < 0.85 && hue >= 20 && hue <= 55 ? "solar suave"
    : sat > 0.6 ? "vibrante"
    : sat < 0.32 ? "suave" : "";
  return qual ? `${base} ${qual}` : base;
}

// ── Identidade oficial — inserida pelo CÓDIGO (§4A/§9/§10/§2/§3) ─
export function ucfTypoIdentity(fontes: Record<string, unknown> | null | undefined): string {
  if (!fontes) return "";
  const titulo = s(fontes.titulo, 60), texto = s(fontes.texto, 60);
  if (!titulo && !texto) return "";
  // Aparência da proposta SELECIONADA (§3): campos do nível vigente —
  // aparencia_imagem/personalidade/hierarquia — com fallback à proposta
  // casada por famílias e, por último, à análise genérica (nunca às
  // propostas alternativas não escolhidas).
  const sel = Array.isArray(fontes.propostas)
    ? (fontes.propostas as Record<string, unknown>[]).find(
        (p) => s(p.titulo, 60) === titulo && s(p.texto, 60) === texto)
    : undefined;
  const aparencia = s(fontes.aparencia_imagem, 200) || s(sel?.aparencia_imagem, 200);
  const pers = s(fontes.personalidade, 120) || s(sel?.personalidade, 120);
  const hierarquia = s(fontes.hierarquia, 220) || s(sel?.hierarquia, 220);
  const analise = s(fontes.analise, 200); // genérica — último recurso
  return [
    `Tipografia: ${titulo || texto} para títulos e destaques${texto && titulo && texto !== titulo ? `, e ${texto} para textos complementares` : ""}.`,
    aparencia ? `Aparência aprovada: ${aparencia}` : "",
    pers ? `Personalidade tipográfica: ${pers}.` : "",
    hierarquia || (!aparencia && !pers ? analise : "") || "",
    "Trabalhe escala, pesos, estilos e hierarquia conforme a composição, utilizando somente essas famílias e variantes válidas — não substitua por outras fontes.",
  ].filter(Boolean).join("\n");
}

export function ucfPaletteIdentity(cores: Record<string, unknown> | null | undefined): string {
  if (!cores) return "";
  // Nomes só valem para o HEX EXATO declarado (§2 — nomes de outras
  // cores nunca são reaproveitados); funções vêm do mapa da proposta
  // selecionada quando casa com a paleta vigente; sem nome confiável,
  // usa descrição cromática local conservadora.
  const nomes = (cores.nomes && typeof cores.nomes === "object"
    ? cores.nomes as Record<string, string> : {});
  const funcoes = (cores.funcoes && typeof cores.funcoes === "object"
    ? cores.funcoes as Record<string, string> : {});
  const sel = Array.isArray(cores.propostas)
    ? (cores.propostas as Record<string, unknown>[]).find((p) => {
        const pc = p.cores as Record<string, unknown> | undefined;
        return pc && upHex(pc.primaria) === upHex(cores.primaria)
          && upHex(pc.secundaria) === upHex(cores.secundaria);
      })
    : undefined;
  const selFuncoes = (sel?.funcoes && typeof sel.funcoes === "object"
    ? sel.funcoes as Record<string, string> : {});
  const papelDe = (hex: string, papel: string): string => {
    const raw = s(selFuncoes[hex.toLowerCase()] ?? selFuncoes[hex]
      ?? funcoes[hex.toLowerCase()] ?? funcoes[hex], 60);
    // funções do kit podem vir "fundo_escuro"/"tipografica" — normaliza
    const norm = raw.replace(/_/g, " ")
      .replace(/\btipografica\b/i, "tipográfica");
    return norm || papel;
  };
  const linha = (hex: unknown, papel: string): string => {
    const h = upHex(hex);
    if (!h) return "";
    const nome = s(nomes[h] ?? nomes[h.toLowerCase()], 60) || describeHex(h);
    return `${h} — ${nome}, ${papelDe(h, papel)}.`;
  };
  const linhas = [
    linha(cores.primaria, "cor primária"), linha(cores.secundaria, "cor secundária"),
    linha(cores.destaque, "cor de destaque"), linha(cores.fundo_escuro, "fundo escuro"),
    linha(cores.fundo_claro, "fundo claro"), linha(cores.texto, "cor de texto"),
  ].filter(Boolean);
  const auxSel = (sel?.auxiliares as unknown[]) ?? [];
  const aux = [...new Set([
    ...(Array.isArray(cores.auxiliares) ? cores.auxiliares : []),
    ...auxSel,
  ].map(upHex).filter(Boolean))] as string[];
  for (const a of aux.slice(0, 4)) {
    linhas.push(`${a} — ${s(nomes[a] ?? nomes[a.toLowerCase()], 60) || describeHex(a)}, auxiliar.`);
  }
  const pers = s(cores.personalidade_cromatica, 120);
  if (!linhas.length) return "";
  return [
    `Paleta:\n${linhas.join("\n")}`,
    pers ? `Caráter cromático aprovado: ${pers}.` : "",
    "A paleta é repertório — não é necessário utilizar todas as cores.",
  ].filter(Boolean).join("\n");
}

// ── Builder universal — §5/§17 + refinamento §6/§7/§9/§8 ───────
export interface UcfBuildInput {
  marca: string;
  contexto: string;              // descrição relevante (verificado > inferido)
  personalidade: string;
  formato: string;               // "4:5 vertical" etc.
  identidade_tipografica: string;
  paleta: string;
  creative: UcfCreative;
  orientacao_refs_codigo?: string; // código: função/permissões das refs
  comTextos: boolean;
  temReferencias?: boolean;
  textos_autorizados?: string[];
  restricoes?: string[];         // restrições essenciais (veracidade etc.)
  kit_aprovado?: boolean;        // §7 — kit não aprovado ≠ identidade aprovada
}

export function buildUniversalCreativePrompt(p: UcfBuildInput): string {
  const c = p.creative;
  const textos = (p.textos_autorizados?.length
    ? p.textos_autorizados : c.textos_da_arte).filter(Boolean);
  const temTextos = p.comTextos && textos.length > 0;
  const temKit = Boolean(p.identidade_tipografica || p.paleta);
  // Direção: o criativo fala por si — direcao_visual entra na mesma
  // linha, sem bloco separado (§6: menos redundância).
  const direcao = [c.direcao_artistica,
    c.direcao_visual && !c.direcao_artistica.includes(c.direcao_visual)
      ? `Linguagem: ${c.direcao_visual}` : ""]
    .filter(Boolean).join(" ");
  const blocos: string[] = [
    `Crie uma arte profissional de social media para ${p.marca}${p.contexto ? `, ${p.contexto}` : ""}${p.personalidade ? `, com personalidade ${p.personalidade}` : ""}.`,
    `Desenvolva uma publicação no formato ${p.formato}, com acabamento de agência profissional, integrando direção artística e composição gráfica intencional${temTextos ? ", com tratamento tipográfico coerente com a identidade da marca" : ", coerente com a identidade e o posicionamento da marca"}.`,
    c.objetivo_comunicativo || c.conceito_criativo || c.sensacao_desejada
      ? `A composição deve transmitir ${[
          c.objetivo_comunicativo,
          c.conceito_criativo && `explorando ${c.conceito_criativo}`,
          c.sensacao_desejada && `despertando ${c.sensacao_desejada}`,
        ].filter(Boolean).join(", ")}.`
      : "",
    temKit
      ? p.kit_aprovado === false
        ? "Utilize a identidade visual do Brand Kit mais recente (versão em revisão, ainda não aprovada):"
        : "Utilize a identidade visual do Brand Kit aprovado:"
      : "",
    // Tipografia só entra quando há texto na arte (§7) — arte sem
    // texto não precisa de instrução tipográfica.
    temTextos ? p.identidade_tipografica : "",
    p.paleta || "",
    p.paleta
      ? "Integre naturalmente essas cores à direção visual, ao ambiente, aos materiais, à fotografia, à tipografia e aos elementos gráficos, conforme apropriado ao conceito. Preserve as características reais dos produtos, pessoas e ambientes que precisam permanecer fiéis às referências."
      : "",
    direcao,
    temTextos
      ? `Textos da publicação (exatos):\n${textos.map((t) => `"${t}"`).join("\n")}`
      : "",
    temTextos
      ? "Trabalhe a hierarquia visual com contraste de escala, pesos, estilos, cores e organização espacial, conforme a necessidade da publicação."
      : "",
    "Permita elementos gráficos, gradientes, texturas, recortes, sobreposições, formas e detalhes de acabamento quando contribuírem para a identidade e o conceito da peça.",
    "Evite aplicar estética de interfaces digitais à composição gráfica. Não transforme automaticamente assinaturas de marca, informações complementares ou chamadas em botões, cápsulas, badges ou componentes de aplicativo. Prefira soluções tipográficas e gráficas integradas à composição. Utilize esses recursos somente quando forem artisticamente intencionais e coerentes com o objetivo da publicação.",
    "A direção de arte deverá ser coerente com a personalidade da marca, com composição profissional, naturalidade e excelente acabamento, sem aparência de template genérico.",
    // §9: planner diz COMO as refs contribuem ao conceito; o código
    // garante a fidelidade dos assuntos (sem repetir papéis aqui).
    p.temReferencias
      ? [c.orientacao_das_referencias,
         "Preserve a fidelidade dos assuntos reais e respeite as permissões indicadas para cada imagem."]
        .filter(Boolean).join(" ")
      : "",
    "Tenha liberdade para definir composição, iluminação, enquadramento, hierarquia tipográfica, distribuição e integração dos elementos.",
    ...(p.restricoes ?? []),
    "Entregue a arte finalizada, com excelente qualidade visual e acabamento profissional.",
  ];
  return blocos.filter(Boolean).join("\n\n");
}

// ── Papéis explícitos das referências (§15/§9) — função e
// permissão decididas pelo código, nunca pelo planner. ──────────
export function ucfRefLine(idx: number, papel: string, extra?: string): string {
  const map: Record<string, string> = {
    especime_tipografico: "espécime tipográfico — imite fonte/peso/estilo, não copie o conteúdo",
    referencia_instagram: "foto real do estabelecimento — complementa ambiente, produto e contexto; não substitui a referência principal",
    design_lib: "guia artístico de design — emule o nível de acabamento, nunca copie sujeitos/textos/layouts",
  };
  const base = map[papel] ?? `referência ${papel} — respeite sua função específica`;
  return `REF${idx}: ${base}${extra ? ` — ${s(extra, 160)}` : ""}`;
}

/** Linha de papel por entrada do manifesto (fonte+permissão). */
export function ucfRefRoleLine(
  idx: number,
  e: { papel: string; fonte?: string; permite_ia?: boolean | null },
): string {
  const role =
    e.papel === "especime_tipografico" || e.fonte === "especime_tipografico"
      ? "espécime tipográfico — imite aparência das letras, não copie textos nem layout"
      : e.fonte === "design_lib" || e.papel.startsWith("referencia_design")
        ? "guia artístico — emule o acabamento, nunca copie assunto/texto/layout"
        : e.fonte === "instagram" || e.papel === "referencia_instagram"
          ? "foto real do estabelecimento — complementa ambiente/produto/contexto; não substitui a referência principal"
          : e.permite_ia
            ? "foto real da marca — transformação autorizada: eleve a padrão publicitário preservando a identidade do assunto"
            : "foto real da marca — preserve a fidelidade do assunto real";
  return `REF${idx}: ${role}`;
}

// ── Bloco técnico UCF (§16 — guards explícitas; §7 — linguagem
// de peça de social media, não obrigatoriamente "anúncio") ──────
export function ucfTechBlock(p: {
  aspect: string;
  comTextos: boolean;
  logo: "off" | "arquivo";
  refRoles: string[];      // linhas já formatadas (ucfRefRoleLine/ucfRefLine)
}): string {
  const roles = p.refRoles.filter(Boolean);
  return [
    `CANVAS: ${p.aspect}.`,
    roles.length ? `Referências anexadas (${roles.length}): ${roles.join("; ")}.` : "",
    p.comTextos
      ? "Textos na arte: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR."
      : "A arte NÃO contém títulos, legendas, CTAs ou textos publicitários.",
    p.logo === "arquivo"
      ? "O logotipo oficial anexado como ÚLTIMA imagem de referência — reproduza-o com fidelidade total (não redesenhe nem altere cores, formas ou letras) integrado ao layout em zona limpa e legível, nunca cobrindo textos ou sujeitos da peça."
      : "Não invente logotipo, símbolos como se fossem oficiais, marca-d'água ou assinatura — o nome da marca só aparece como texto normal quando fizer parte dos textos autorizados.",
    "Peça final de social media — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.",
  ].filter(Boolean).join("\n");
}

// ── Validação local pré-geração (§18 + refinamento §5) — zero
// chamadas pagas. Detecta conflitos estruturais; correção
// determinística quando segura, erro identificado quando não. ────
export interface UcfValidation {
  ok: boolean;
  issues: string[];
  creative: UcfCreative;          // possivelmente corrigida
}

// Famílias populares — detectar proposta explícita de fonte estranha
// às aprovadas. Crescer a lista não é necessário: só famílias NOMEADAS
// contam como conflito (não há como fazer lista exaustiva semântica).
const KNOWN_FONTS = [
  "arial", "helvetica", "roboto", "montserrat", "poppins", "inter", "lato",
  "open sans", "raleway", "oswald", "bebas neue", "playfair display",
  "cormorant", "cormorant garamond", "manrope", "fraunces", "karla",
  "lora", "merriweather", "source sans", "work sans", "sora", "jost",
  "space grotesk", "ibm plex", "archivo", "archivo black", "dm sans",
  "dm serif", "nunito", "quicksand", "outfit", "urbanist", "lexend",
  "libre baskerville", "crimson text", "eb garamond", "garamond",
  "bodoni", "didot", "futura", "gotham", "proxima nova", "avenir",
  "georgia", "times new roman", "comic sans", "pacifico", "dancing script",
  "great vibes", "alex brush", "lobster", "satisfy", "caveat",
];
// Nomes que também são palavras comuns — exigem contexto tipográfico
// na MESMA sentença para contar como proposta de fonte (§5:
// "interação"/"explorar"/"empresarial"/"relato" não são fontes).
const AMBIGUOUS_FONTS = new Set(["inter", "outfit", "sora", "jost", "lora", "lato", "urbanist"]);
const TYPO_CONTEXT_RE = /(tipograf|fonte|fam[ií]lia|typeface|letras?|t[ií]tulo|serif|sans|peso tipogr)/i;
// Negação tipográfica legítima — "sem usar fonte X", "nunca Comic Sans".
const NEG_FONT_RE = /(sem|nunca|n[aã]o|jamais|evit\w+|proibid\w+)\b[^.!?]*$/i;
const escRe = (w: string): string => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TYPO_BOUND_RE =
  /(tipografia|fonte|fam[ií]lia tipogr[aá]fica|letras?|t[ií]tulo)\s+(manuscrit[ao]s?|script|brush|caligr[aá]fic[ao]s?|handwritten|g[oó]tic[ao]s?|blackletter|monospace)/i;

/** Nome de fonte encontrado como PALAVRA COMPLETA (limites de palavra)
 * — e, para nomes ambíguos, com contexto tipográfico na sentença. */
function fontMentioned(f: string, sentence: string): boolean {
  const re = new RegExp(`\\b${escRe(f)}\\b`, "i");
  if (!re.test(sentence)) return false;
  // Instrução negativa ("sem usar fonte Helvetica") não é proposta.
  if (NEG_FONT_RE.test(sentence.slice(0, sentence.search(re)))) return false;
  return !AMBIGUOUS_FONTS.has(f) || TYPO_CONTEXT_RE.test(sentence);
}
function fontAprovada(f: string, fontesOk: string[]): boolean {
  return fontesOk.some((ok) => ok === f || ok.includes(f) || f.includes(ok));
}
// Nomes de cor em pt — instrução cromática conflitante (§6): HEX
// estranho + nome de cor fora da paleta na mesma sentença = decisão
// de cor que a remoção do código não resolve → conflito, aborta.
const COLOR_WORDS = [
  "vermelho", "laranja", "amarelo", "verde", "azul", "roxo", "rosa",
  "turquesa", "ciano", "magenta", "lilás", "lilas", "coral", "dourado",
  "prateado", "prata", "marrom", "bege", "creme", "branco", "preto",
  "cinza", "grafite", "vinho", "bordô", "bordo", "fúcsia", "fucsia",
  "terracota", "âmbar", "ambar", "oliva", "menta", "petróleo",
  "petroleo", "salmão", "salmao", "pêssego", "pessego", "lavanda",
  "chocolate", "ocre", "mostarda", "chumbo", "grená", "grena",
];
const colorWordIn = (v: string): string | undefined =>
  COLOR_WORDS.find((w) => new RegExp(`\\b${escRe(w)}\\b`, "i").test(v));

export function validateUcfPlan(
  ctx: { comTextos: boolean; hexes: string[]; fontes: string[]; refsCount: number; identidade?: string; negocio_verificado?: string; pedido?: string },
  creative: UcfCreative,
): UcfValidation {
  const issues: string[] = [];
  const c = { ...creative, textos_da_arte: [...creative.textos_da_arte] };

  if (!c.direcao_artistica && !c.conceito_criativo) {
    issues.push("erro: sem direção criativa nem conceito — planejamento inválido");
    return { ok: false, issues, creative: c };
  }

  if (!ctx.comTextos && c.textos_da_arte.length) {
    c.textos_da_arte = [];
    issues.push("corrigido: textos_da_arte descartados — arte configurada sem texto");
  }

  // Fontes aprovadas (§5): detecta apenas famílias NOMEADAS e
  // incompatíveis — características de estilo pertencentes à
  // identidade aprovada são legítimas (§4). Pinceladas ilustrativas
  // não são propostas tipográficas.
  const fontesOk = ctx.fontes.map((f) => f.toLowerCase());
  const identidade = (ctx.identidade ?? "").toLowerCase();
  // Radical do estilo — "manuscrita"/"manuscrito" são a mesma
  // característica; a identidade aprovada legitima seus próprios termos.
  const stem = (w: string): string => w.toLowerCase().replace(/(a|o|os|as)$/, "");
  const styleBadIn = (v: string): boolean => {
    const m = v.match(TYPO_BOUND_RE);
    return m ? !identidade.includes(stem(m[2])) : false;
  };
  const stripSentences = (v: string, pred: (sent: string) => boolean): string =>
    v.split(/(?<=[.!?])\s+/).filter((sent) => !pred(sent)).join(" ").trim();

  for (const key of ["direcao_artistica", "direcao_visual", "conceito_criativo"] as const) {
    const v = c[key];
    if (!v) continue;
    const sentences = v.split(/(?<=[.!?])\s+/);

    // a) Famílias NOMEADAS incompatíveis (limite de palavra + contexto
    // para nomes ambíguos; negação tipográfica é legítima — §5)
    const foreigns = [...new Set(KNOWN_FONTS.filter((f) =>
      sentences.some((sent) => fontMentioned(f, sent)) && !fontAprovada(f, fontesOk)))];
    // b) Estilo tipográfico explícito não presente na identidade
    const styleBad = styleBadIn(v);
    if (foreigns.length || styleBad) {
      const fixed = stripSentences(v, (sent) =>
        foreigns.some((f) => fontMentioned(f, sent)) || styleBadIn(sent));
      if (!fixed) {
        issues.push(`erro: ${key} propõe identidade tipográfica fora da aprovada — planejamento inválido (ucf_identity_conflict)`);
        return { ok: false, issues, creative: c };
      }
      c[key] = fixed;
      issues.push(`corrigido: sentença com identidade tipográfica não aprovada removida de ${key}`);
    }

    // c) HEX fora da paleta (§5/§6): código sozinho → remoção
    // cirúrgica; HEX estranho + NOME de cor não aprovada na mesma
    // sentença = decisão cromática que o código não resolve com
    // segurança → conflito identificado, geração paga interrompida.
    const cur = c[key];
    const foreignHex = (cur.match(HEX_RE) ?? [])
      .filter((h) => !ctx.hexes.includes(h.toUpperCase()));
    if (foreignHex.length) {
      const colorConflict = cur.split(/(?<=[.!?])\s+/).some((sent) => {
        const sh = (sent.match(HEX_RE) ?? []).filter((h) => !ctx.hexes.includes(h.toUpperCase()));
        const w = colorWordIn(sent);
        return sh.length > 0 && w && !identidade.includes(w.toLowerCase());
      });
      if (colorConflict) {
        issues.push(`erro: ${key} instrui cor fora da paleta (nome + código) — correção local insegura (ucf_identity_conflict)`);
        return { ok: false, issues, creative: c };
      }
      c[key] = cur.replace(HEX_RE, (h) =>
        ctx.hexes.includes(h.toUpperCase()) ? h : "").replace(/\s{2,}/g, " ").trim();
      if (!c[key]) {
        issues.push(`erro: ${key} esvaziou após remover HEX não aprovado — planejamento inválido`);
        return { ok: false, issues, creative: c };
      }
      issues.push(`corrigido: HEX fora da paleta removido de ${key} (${foreignHex.join(",")})`);
    }
  }

  // Re-validação pós-correção: campos essenciais não podem esvaziar.
  if (!c.direcao_artistica && !c.conceito_criativo) {
    issues.push("erro: correções esvaziaram a direção criativa — planejamento inválido");
    return { ok: false, issues, creative: c };
  }
  if (c.textos_da_arte.some((t) => t.length > 240)) {
    issues.push("aviso: texto de arte acima de ~240 caracteres — verifique legibilidade");
  }
  if (c.legenda.length > 2200) {
    issues.push("aviso: legenda muito longa");
  }
  if (!c.legenda) issues.push("aviso: legenda ausente");
  if (ctx.refsCount === 0 && c.orientacao_das_referencias) {
    issues.push("aviso: orientacao_das_referencias sem referências anexadas");
  }
  // §1 — dados comerciais são contexto, não conteúdo automático:
  // texto da arte repetindo o endereço verificado (≥3 tokens) sem o
  // pedido pedir localização → aviso (não bloqueia — assinatura com
  // endereço curto pode ser escolha legítima).
  const endM = String(ctx.negocio_verificado ?? "").match(/endereço:\s*([^;]+)/i);
  const pedLoc = /(visite|endere[cç]o|local|inaugura|delivery|unidade|posto)/i.test(ctx.pedido ?? "");
  if (endM && !pedLoc) {
    const toks = endM[1].toLowerCase().split(/[^a-zà-ú0-9]+/).filter((t) => t.length >= 3);
    if (c.textos_da_arte.some((t) => {
      const tl = t.toLowerCase();
      return toks.filter((tok) => tl.includes(tok)).length >= 3;
    })) {
      issues.push("aviso: texto da arte repete o endereço verificado sem pedido de localização — dados comerciais são contexto, não conteúdo automático");
    }
  }
  return { ok: true, issues, creative: c };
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
    orientacao_das_referencias: "As fotos reais orientam ambiente, produtos e identidade do estabelecimento.",
    legenda: "",
    hashtags: [],
  };
}

// ── Snapshot do Preview reutilizável (§10 + validação §8) — funções
// puras para o "Gerar com este prompt": busca com escopo de workspace,
// consumo único (anti duplo-clique) e detecção de drift do contexto.
export interface UcfPreviewEntry {
  id: string;
  wsId: string;
  ts?: string;
  consumido?: boolean;
  gerado_url?: string;
  snapshot: Record<string, unknown>;
}

/** Busca o snapshot SOMENTE dentro do workspace do pedido — um
 * snapshot de outro cliente nunca é reutilizado (§8). */
export function findUcfSnapshot(
  previews: UcfPreviewEntry[], id: string, wsId: string,
): UcfPreviewEntry | undefined {
  return previews.find((p) => p.id === id && p.wsId === wsId);
}

/** Marca o snapshot como consumido — impede geração duplicada por
 * clique duplo: a segunda tentativa encontra `consumido:true`. */
export function markUcfSnapshotConsumed(
  previews: UcfPreviewEntry[], id: string, wsId: string, geradoUrl: string,
): UcfPreviewEntry[] {
  return previews.map((p) =>
    p.id === id && p.wsId === wsId ? { ...p, consumido: true, gerado_url: geradoUrl } : p);
}

/** Drift entre o snapshot e o estado atual — retorna o que mudou;
 * lista vazia = snapshot segue válido para gerar sem re-planejar. */
export function ucfSnapshotDrift(snap: {
  formato?: string; ratio?: string; prompt_enviado?: string;
  identidade?: { tipografia?: string; paleta?: string };
  referencias?: { url: string }[];
  params?: { aspect_ratio?: string; quality?: string };
}, now: { tipografia: string; paleta: string; refUrls: string[] }): string[] {
  const mudou: string[] = [];
  if (!snap?.prompt_enviado) mudou.push("snapshot sem prompt_enviado");
  if (now.tipografia !== (snap.identidade?.tipografia ?? "")) mudou.push("tipografia do Brand Kit");
  if (now.paleta !== (snap.identidade?.paleta ?? "")) mudou.push("paleta do Brand Kit");
  if ((snap.referencias ?? []).map((r) => r.url).join("|") !== now.refUrls.join("|")) {
    mudou.push("referências selecionadas");
  }
  // Coerência interna do snapshot — formato é fonte única de verdade:
  // o ratio enviado ao provedor deve corresponder ao formato pedido.
  if (snap.params?.aspect_ratio && snap.ratio
    && snap.params.aspect_ratio !== snap.ratio) {
    mudou.push("parâmetros de geração divergem do formato do snapshot");
  }
  return mudou;
}
