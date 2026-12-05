// Creative Brief v4 (§15) — o diretor de arte devolve DECISÕES
// estruturadas (conceito, composição, tipografia, cores, textos exatos)
// e o compilador monta o prompt de imagem numa ordem fixa e legível.
// Sem chamada extra: o Creative Brief sai na MESMA resposta do AD;
// a compilação é 100% local (determinística e testável).

const s = (v: unknown, max = 500): string =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as Record<string, unknown>[] : [];

export interface BriefTexto {
  papel?: string;      // titulo|subtitulo|apoio|cta|badge|assinatura|...
  texto?: string;      // conteúdo EXATO que aparece na arte
  tratamento?: string; // família/peso/ênfase/cor — decisão concreta
}

export interface CreativeBrief {
  conceito?: string;          // ideia central da campanha
  mensagem?: string;          // o que o público deve sentir/entender
  linguagem?: string;         // linguagem visual do repertório
  composicao?: string;        // como a tela se organiza (estrutura real)
  ponto_focal?: string;
  hierarquia?: string;        // ordem de leitura
  plano_grafico?: string;     // estrutura gráfica: banda/plano/recorte da marca
  elementos_graficos?: string;// elementos com finalidade (ou "nenhum")
  tipografia?: string;        // tratamento tipográfico concreto
  cores?: string;             // quais hexes da paleta em cada papel e por quê
  fotografia?: string;        // direção fotográfica
  referencias?: string;       // como cada referência é usada
  assinatura?: string;        // como a marca assina a peça
  cta?: string;               // tipografico|editorial|faixa|ausente
  textos?: BriefTexto[];      // textos exatos por papel
  negativos?: string;         // o que NÃO pode aparecer
}

const PAPEL_LABEL: Record<string, string> = {
  titulo: "Título", title: "Título",
  subtitulo: "Subtítulo", subtitle: "Subtítulo",
  apoio: "Texto de apoio", body: "Texto de apoio",
  cta: "CTA", badge: "Selo/destaque", assinatura: "Assinatura da marca",
};

/** Extrai e normaliza o Creative Brief do JSON do AD (§15). Aceita
 * o objeto aninhado em `creative_brief` ou os campos no topo. */
export function parseCreativeBrief(raw: unknown): CreativeBrief | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const src = (o.creative_brief && typeof o.creative_brief === "object")
    ? o.creative_brief as Record<string, unknown> : o;
  const brief: CreativeBrief = {
    conceito: s(src.conceito, 300) || undefined,
    mensagem: s(src.mensagem, 200) || undefined,
    linguagem: s(src.linguagem, 120) || undefined,
    composicao: s(src.composicao, 400) || undefined,
    ponto_focal: s(src.ponto_focal, 150) || undefined,
    hierarquia: s(src.hierarquia, 200) || undefined,
    plano_grafico: s(src.plano_grafico, 300) || undefined,
    elementos_graficos: s(src.elementos_graficos, 300) || undefined,
    tipografia: s(src.tipografia, 400) || undefined,
    cores: s(src.cores, 300) || undefined,
    fotografia: s(src.fotografia, 400) || undefined,
    referencias: s(src.referencias, 300) || undefined,
    assinatura: s(src.assinatura, 200) || undefined,
    cta: s(src.cta, 30) || undefined,
    negativos: s(src.negativos, 300) || undefined,
    textos: arr(src.textos).map((t) => ({
      papel: s(t.papel, 30) || undefined,
      texto: s(t.texto, 200) || undefined,
      tratamento: s(t.tratamento, 200) || undefined,
    })).filter((t) => t.texto),
  };
  return (brief.conceito || brief.composicao || (brief.textos?.length ?? 0) > 0) ? brief : null;
}

/** Compila o Creative Brief no prompt de imagem (§16): nove seções em
 * ordem fixa — conceito → composição → fotografia → linguagem gráfica →
 * tipografia → cores → textos exatos → referências → restrições. O
 * compilador garante que nenhuma decisão se perca no caminho e que o
 * prompt não vire uma sopa de adjetivos. */
export function compileImagePrompt(
  brief: CreativeBrief,
  ctx: { marca: string; canvas: string; comTextos?: boolean },
): string {
  const textos = (brief.textos ?? []).filter((t) => t.texto);
  const textosTxt = textos.map((t) => {
    const label = PAPEL_LABEL[s(t.papel, 30).toLowerCase()] ?? (s(t.papel, 30) || "Texto");
    return `${label}: "${t.texto}"${t.tratamento ? ` — ${t.tratamento}` : ""}`;
  }).join("\n");
  const ctaMode = s(brief.cta, 30).toLowerCase();
  return [
    `Peça publicitária ${s(ctx.canvas, 40)} para ${s(ctx.marca, 80)} — design gráfico profissional, não fotografia com texto sobreposto.`,
    brief.conceito ? `CONCEITO: ${brief.conceito}${brief.mensagem ? ` — ${brief.mensagem}` : ""}` : "",
    [brief.composicao ? `COMPOSIÇÃO: ${brief.composicao}` : "",
     brief.ponto_focal ? `Ponto focal: ${brief.ponto_focal}.` : "",
     brief.hierarquia ? `Leitura: ${brief.hierarquia}.` : ""].filter(Boolean).join(" "),
    [brief.fotografia ? `FOTOGRAFIA: ${brief.fotografia}` : "",
     brief.referencias ? `Referências: ${brief.referencias}` : ""].filter(Boolean).join(" "),
    [brief.linguagem ? `LINGUAGEM: ${brief.linguagem}.` : "",
     brief.plano_grafico ? `Estrutura gráfica: ${brief.plano_grafico}.` : "",
     brief.elementos_graficos && !/^nenhum|^none/i.test(brief.elementos_graficos)
       ? `Elementos: ${brief.elementos_graficos}.` : ""].filter(Boolean).join(" "),
    [brief.tipografia ? `TIPOGRAFIA: ${brief.tipografia}` : "",
     brief.assinatura ? `Assinatura: ${brief.assinatura}.` : "",
     brief.cores ? `Cores: ${brief.cores}.` : ""].filter(Boolean).join(" "),
    ctx.comTextos === false
      ? "A arte NÃO contém texto publicitário."
      : textosTxt ? `TEXTOS EXATOS (reproduzir com fidelidade):\n${textosTxt}` : "",
    ctaMode === "ausente"
      ? "Sem CTA — a peça é institucional/editorial."
      : ctaMode ? `CTA: tratamento ${ctaMode}, integrado à composição, sem competir com a mensagem principal.` : "",
    ["RESTRIÇÕES: texto exato sem erros ortográficos; itálico no máximo em",
     "um papel; sem sombra/contorno/gradiente/3D nos textos; fotografias",
     "reais mantêm suas cores (sem tonalizar o produto); elementos",
     "gráficos e textos usam só cores da paleta aprovada; sem mockup,",
     "sem interface de app, sem marca d'água.",
     brief.negativos ? `Não pode conter: ${brief.negativos}.` : ""].filter(Boolean).join(" "),
  ].filter(Boolean).join("\n\n");
}


/** Direct Creative (experimental) — compila o Creative Brief como
 * INTENÇÃO artística em prosa: mesma ordem de leitura, mas sem o bloco
 * rígido de restrições mecânicas. O modelo de imagem recebe conceito,
 * atmosfera e textos exatos — e executa a composição com autonomia. */
export function compileImagePromptDirect(
  brief: CreativeBrief,
  ctx: { marca: string; canvas: string; comTextos?: boolean },
): string {
  const textos = (brief.textos ?? []).filter((t) => t.texto);
  const textosTxt = textos.map((t) => {
    const label = PAPEL_LABEL[s(t.papel, 30).toLowerCase()] ?? (s(t.papel, 30) || "Texto");
    return `${label}: "${t.texto}"${t.tratamento ? ` — ${t.tratamento}` : ""}`;
  }).join("\n");
  return [
    `Peça publicitária ${s(ctx.canvas, 40)} para ${s(ctx.marca, 80)} — acabamento de agência profissional.`,
    brief.conceito ? `CONCEITO: ${brief.conceito}${brief.mensagem ? ` — ${brief.mensagem}` : ""}` : "",
    [brief.linguagem ? `LINGUAGEM: ${brief.linguagem}.` : "",
     brief.fotografia ? `DIREÇÃO FOTOGRÁFICA: ${brief.fotografia}` : "",
     brief.composicao ? `INTENÇÃO DE COMPOSIÇÃO: ${brief.composicao}` : "",
     brief.ponto_focal ? `Foco: ${brief.ponto_focal}.` : "",
     brief.hierarquia ? `Leitura: ${brief.hierarquia}.` : ""].filter(Boolean).join(" "),
    [brief.cores ? `IDENTIDADE CROMÁTICA: ${brief.cores}` : "",
     brief.elementos_graficos && !/^nenhum|^none/i.test(brief.elementos_graficos)
       ? `Elementos gráficos: ${brief.elementos_graficos}.` : "",
     brief.tipografia ? `TIPOGRAFIA: ${brief.tipografia}` : "",
     brief.assinatura ? `Assinatura: ${brief.assinatura}.` : ""].filter(Boolean).join(" "),
    brief.referencias ? `Referências: ${brief.referencias}` : "",
    ctx.comTextos === false
      ? "A arte NÃO contém texto publicitário."
      : textosTxt ? `TEXTOS EXATOS (reproduzir com fidelidade):\n${textosTxt}` : "",
    ["Fotografias e referências reais mantêm suas cores (produtos e",
     "alimentos nunca são tonalizados). Ortografia perfeita. Sem mockup,",
     "sem interface de app, sem marca d'água.",
     brief.negativos ? `Não pode conter: ${brief.negativos}.` : ""].filter(Boolean).join(" "),
  ].filter(Boolean).join("\n\n");
}
