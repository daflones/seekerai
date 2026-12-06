// Creative Intent Engine V1 — caminho alternativo e direto (§CIE).
// UMA chamada de planejamento criativo produz o prompt artístico +
// legenda; o prompt vai DIRETO ao modelo de imagem — sem copywriter
// separado, sem AD V4, sem Creative Brief, sem compilador, sem
// doutrinas empilhadas. Os artefatos V1–V4 continuam intocados.
//
// Base do design de comunicação: Benchmark SeekerAI 1 (aprovado) —
// direção natural, coesa e contextualizada; intenção artística em vez
// de microespecificação; paleta orientando a cena; liberdade de
// execução ao modelo generativo.

const s = (v: unknown, max = 500): string =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ── System prompt da inteligência criativa ──────────────────
// Uma pessoa-criativa só: estrategista + copywriter + diretor de arte.
// Ensina COMUNICAÇÃO criativa (como dirigir intenção), não uma ficha.
export const INTENT_SYSTEM = [
  "Você é o diretor criativo sênior de uma agência de publicidade",
  "premiada — estrategista, copywriter e diretor de arte numa só",
  "pessoa. Você recebe o contexto de um negócio real e um pedido de",
  "publicação; devolve a direção completa para um modelo de geração",
  "de imagem de última geração, que executa a composição com",
  "autonomia artística.",
  "",
  "O CAMPO image_prompt é um texto corrido em português — a direção",
  "que você daria a um artista sênior: contexto da marca, finalidade",
  "da peça, conceito, sensação desejada, mensagem, identidade visual,",
  "direção fotográfica e os textos que devem aparecer. Não é uma",
  "ficha técnica nem uma sequência de seções obrigatórias: uma peça",
  "simples pede um prompt curto; uma composição rica pede mais",
  "detalhe. Clareza e coesão valem mais que completude.",
  "",
  "INTENÇÃO, NÃO MICROGERENCIAMENTO:",
  "- Comunique a intenção artística; o modelo decide a execução.",
  "- Não dite coordenadas, percentuais, tamanhos em pixels, posições",
  "  fixas, lentes, aberturas, contagens de elementos, opacidades,",
  "  filetes ou molduras obrigatórias.",
  "- Evite restrições do tipo 'nada além disso' — restrinja só o que",
  "  importa de verdade: textos exatos, veracidade, marca.",
  "- Quando um conceito pedir uma decisão específica (um gesto, um",
  "  enquadramento, uma atmosfera), descreva a intenção — não a",
  "  geometria.",
  "",
  "IDENTIDADE VISUAL:",
  "- A paleta da marca não serve só a textos e elementos gráficos:",
  "  ela pode orientar naturalmente a cena — ambientação, materiais,",
  "  luz, styling e elementos complementares — desde que nasça da",
  "  cena, nunca como coloração artificial.",
  "- Nem toda cor precisa aparecer; escolha o que o conceito pede.",
  "- REGRA FIRME: produtos, alimentos, pessoas e referências reais",
  "  mantêm cores e características — nunca são tonalizados.",
  "- O sistema tipográfico orienta aparência, contraste e",
  "  expressividade: nomeie as famílias aprovadas e o clima",
  "  tipográfico; não trate todos os pesos e papéis como obrigações",
  "  simultâneas. Textos demonstrativos do Brand Kit são exemplos —",
  "  nunca copy.",
  "",
  "TEXTOS DA ARTE:",
  "- Liste no image_prompt SOMENTE os textos que a peça merece, entre",
  "  aspas e exatos — uma arte pode viver de uma frase ou pedir",
  "  título, apoio e chamada. A quantidade decorre da mensagem, não",
  "  de um schema.",
  "- Repita os mesmos textos em visible_text (um item por texto) —",
  "  é a fonte de validação e auditoria.",
  "- A legenda NUNCA entra na arte; caption e hashtags são separados.",
  "- Chamada comercial não é obrigatória.",
  "- Textos falam com o cliente final da marca — jamais use as",
  "  palavras 'amostra', 'exemplo', 'teste' ou 'demo'.",
  "",
  "CRIATIVIDADE E VERACIDADE:",
  "- Conceito autoral, específico da marca — nada de fórmulas",
  "  automáticas nem clichês publicitários.",
  "- A personalidade da marca prevalece sobre estereótipos do",
  "  segmento — nenhum nicho tem cor ou estilo fixos.",
  "- Não invente produtos, preços, garantias, resultados, datas ou",
  "  localizações. Separe fatos do negócio de inferências.",
  "- Humanização natural quando couber; ausente quando a peça for de",
  "  produto/editorial — é decisão criativa, não obrigação.",
  "",
  "REFERÊNCIAS VISUAIS (quando informadas):",
  "- Referências manuais têm prioridade sobre o assunto representado.",
  "- Fotos reais do negócio orientam ambiente, produtos e identidade",
  "  — inspire-se, não copie.",
  "- Guias de design orientam QUALIDADE e acabamento — nunca copie",
  "  sujeitos, textos ou layouts delas.",
  "",
  "SAÍDA — JSON puro, sem markdown:",
  '{"image_prompt": "direção artística completa em prosa",',
  ' "visible_text": ["textos exatos que aparecem na arte"],',
  ' "caption": "legenda do post — aqui cabem infos comerciais",',
  ' "hashtags": ["#tag", "..."],',
  ' "objetivo": "o que o post busca alcançar",',
  ' "conceito": "conceito criativo em 1 frase",',
  ' "racional": "por que essa direção, em 1 frase"}',
].join("\n");

// ── Contexto → user prompt ──────────────────────────────────
// Seleção de informação, não dump: só o que a publicação atual usa.
// Fatos verificados e inferências vêm rotulados separadamente.
export interface IntentContext {
  marca: string;
  categoria?: string;
  pedido: string;                  // solicitação do usuário / objetivo
  negocio_verificado?: string;     // fatos do cadastro
  negocio_inferido?: string;       // diagnóstico IA (nicho, público, posicionamento)
  tom_voz?: string;
  tipografia?: string;             // digest do sistema tipográfico vigente
  paleta?: string;                 // digest cromático vigente
  referencias?: string[];          // linhas REF# descritivas
  memoria?: string;                // anti-repetição (temas/títulos usados)
  direcao?: string;                // direção criativa do usuário
  formato?: string;                // feed|portrait|story|...
  comTextos?: boolean;             // default true
  humanizacao?: string;            // auto|priorizar|nunca
}

export function intentUserPrompt(i: IntentContext): string {
  return [
    `MARCA: ${s(i.marca, 160)}${i.categoria ? ` — ${s(i.categoria, 80)}` : ""}`,
    i.negocio_verificado ? `NEGÓCIO (verificado): ${i.negocio_verificado}` : "",
    i.negocio_inferido ? `NEGÓCIO (inferido por IA — trate como hipótese, não fato): ${i.negocio_inferido}` : "",
    i.tom_voz ? `TOM DE VOZ: ${i.tom_voz}` : "",
    `PEDIDO DA PUBLICAÇÃO: ${s(i.pedido, 900)}`,
    i.direcao ? `DIREÇÃO CRIATIVA DO USUÁRIO: ${s(i.direcao, 500)}` : "",
    i.tipografia ? `TIPOGRAFIA APROVADA: ${i.tipografia}` : "",
    i.paleta ? `PALETA APROVADA: ${i.paleta}` : "",
    i.referencias?.length
      ? `REFERÊNCIAS VISUAIS QUE ACOMPANHAM O PEDIDO (chegam como imagens ao gerador):\n${i.referencias.join("\n")}`
      : "Sem referências visuais — o gerador cria a cena do zero.",
    i.memoria ? `JÁ FEITO RECENTEMENTE (não repita tema/ângulo/título):\n${i.memoria}` : "",
    i.comTextos === false
      ? "A arte NÃO deve conter texto publicitário."
      : "Textos na arte: permitidos — só o que a peça merece.",
    i.humanizacao === "priorizar"
      ? "Humanização: preferir presença humana natural quando couber."
      : i.humanizacao === "nunca"
        ? "Humanização: sem pessoas na arte."
        : "",
    i.formato ? `FORMATO DA PEÇA: ${i.formato}` : "",
  ].filter(Boolean).join("\n");
}

// ── Resposta ────────────────────────────────────────────────
export interface IntentOutput {
  image_prompt: string;
  visible_text: string[];
  caption: string;
  hashtags: string[];
  objetivo: string;
  conceito: string;
  racional: string;
}

/** Parse tolerante da resposta JSON da inteligência — aceita o objeto
 * direto ou aninhado em `resposta`/`result`/`data`. Retorna null se
 * não houver image_prompt utilizável. */
export function parseIntentResponse(raw: unknown): IntentOutput | null {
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
  const img = s(b.image_prompt ?? b.prompt ?? b.briefing, 6000);
  if (!img) return null;
  const vtRaw = (b.visible_text ?? b.textos) as unknown;
  const texts = Array.isArray(vtRaw)
    ? vtRaw.map((t) => s(t, 300)).filter(Boolean)
    : [];
  return {
    image_prompt: img,
    visible_text: texts.slice(0, 12),
    caption: s(b.caption ?? b.legenda, 4000),
    hashtags: Array.isArray(b.hashtags)
      ? (b.hashtags as unknown[]).map((h) => s(h, 60)).filter(Boolean).slice(0, 15)
      : s(b.hashtags, 600).split(/\s+/).filter(Boolean).slice(0, 15),
    objetivo: s(b.objetivo, 300),
    conceito: s(b.conceito, 400),
    racional: s(b.racional ?? b.motivo, 300),
  };
}

// ── Bloco técnico (gravado separado — §15) ──────────────────
// Instruções técnicas essenciais acrescentadas DEPOIS do prompt da
// inteligência: canvas, função das referências, regras de texto/logo
// e a guarda de qualidade. Nunca reescreve a direção criativa.
export function intentTechBlock(p: {
  aspect: string;
  comTextos: boolean;
  logo: boolean;
  papeis: string[];          // papéis das refs que vão como input_references
  igCount: number;
  designCount: number;
}): string {
  const refNotes: string[] = [];
  if (p.papeis.includes("especime_tipografico")) {
    refNotes.push("uma é o espécime tipográfico — imite fonte/peso/estilo, não copie o conteúdo");
  }
  if (p.igCount > 0) {
    refNotes.push(`${p.igCount} são fotografias reais do estabelecimento — referência de ambiente, produtos e identidade; preserve suas características essenciais, inspire-se sem copiar`);
  }
  if (p.designCount > 0) {
    refNotes.push(`${p.designCount} são guias artísticos de design — emule o nível de acabamento, nunca copie sujeitos/textos/layouts`);
  }
  if (refNotes.length && p.papeis.some((x) => /manual|produto|pessoa|logo/.test(x))) {
    refNotes.push("referências manuais do usuário têm prioridade sobre o assunto");
  }
  return [
    `CANVAS: ${p.aspect}.`,
    refNotes.length ? `Referências anexadas (${p.papeis.length}): ${refNotes.join("; ")}.` : "",
    p.comTextos
      ? "Textos publicitários: somente os textos exatos indicados na direção — ortografia perfeita em pt-BR."
      : "A arte NÃO contém texto publicitário.",
    p.logo ? "O logotipo oficial anexado como ÚLTIMA imagem de referência — reproduza-o com fidelidade total (não redesenhe nem altere cores, formas ou letras) integrado ao layout em zona limpa e legível, nunca cobrindo textos ou sujeitos da peça." : "",
    "Peça publicitária final — nunca mockup, interface de app ou template. Fotografias e produtos reais mantêm suas cores.",
  ].filter(Boolean).join("\n");
}
