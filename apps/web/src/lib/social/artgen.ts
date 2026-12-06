import "server-only";

// Motor de geração visual por difusão — substitui o motor de templates
// (ArtSpec via satori) como caminho premium: o Art Director escreve um
// briefing e um modelo de IMAGEM (Nano Banana / GPT Image via OpenRouter)
// produz a peça publicitária, recebendo as referências como imagens de
// entrada — não só descrições. Revisão multimodal com rubrica ponderada
// e falhas críticas; Ideogram Layerize converte os textos em camadas
// editáveis quando a chave existir.
import { getAppSetting, getSecret, postJson, visionDescribe } from "./ai";
import { engineExtractFull, engineExtractText, layerEngineHealth } from "./layerengine";
import { sniffDataUrlMime, sniffImageMime } from "./layers";

const OR_URL = "https://openrouter.ai/api/v1/chat/completions";
const OR_IMAGES_URL = "https://openrouter.ai/api/v1/images";

/** Cadeias de modelos por modo — tudo configurável por env/admin.
 * Custos reais observados via OR (jan/2026): nano-banana-2.1 ~$0.037,
 * flash-lite-image ~$0.034, gpt-5-image-mini ~$0.045 (lento ~47s),
 * gemini-3.1-flash-image ~$0.067, gemini-3-pro-image ~$0.136,
 * gpt-image-2.6-sunburst/flare ~$0.05–0.13 (endpoint dedicado /images). */
export const IMG_TIERS = {
  essencial: (process.env.SOCIAL_IMG_ESSENCIAL
    || "google/gemini-nano-banana-2.1,openai/gpt-image-2.6-flare,google/gemini-3.1-flash-lite-image").split(",").map((s) => s.trim()),
  premium: (process.env.SOCIAL_IMG_PREMIUM
    || "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image,google/gemini-nano-banana-2.1").split(",").map((s) => s.trim()),
  avancado: (process.env.SOCIAL_IMG_CANDIDATES
    || "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image,openai/gpt-5-image").split(",").map((s) => s.trim()),
} as const;

export type ArtMode = "essencial" | "premium" | "avancado" | "layers";

export interface GenImage {
  url: string;        // data: ou https:
  modelo: string;
  costUsd: number | null;
}

const OR_HEADERS = (key: string) => ({
  Authorization: `Bearer ${key}`, "Content-Type": "application/json",
  "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
  "X-Title": "SeekerAi",
});

/** Image API dedicada do OpenRouter — POST /api/v1/images. Obrigatória
 * para modelos "image-only" (gpt-image-*, recraft, flux, seedream...) que
 * rejeitam chat/completions; aceita `input_references` (refs como imagem),
 * `aspect_ratio`, `quality` (openai/gpt-image) e `output_format`. */
async function orImagesCall(
  model: string, prompt: string, images: string[],
  opts: { aspect?: string; quality?: "low" | "medium" | "high"; background?: "transparent"; markup?: string } = {},
  timeoutMs = 150_000,
  diag?: (msg: string) => void,
): Promise<GenImage | null> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return null;
  const body: Record<string, unknown> = { model, prompt, output_format: "png" };
  if (opts.aspect) body.aspect_ratio = opts.aspect;
  // quality/background só são aceitas pelos endpoints openai/gpt-image
  // (catálogo /images/models). background:"transparent" = alpha nativo.
  if (opts.quality && /^openai\/gpt-image/.test(model)) body.quality = opts.quality;
  if (opts.background === "transparent" && /^openai\/gpt-image/.test(model)) body.background = "transparent";
  if (images.length) {
    body.input_references = images.slice(0, 16)
      .map((u) => ({ type: "image_url", image_url: { url: u } }));
  }
  // Overlay de anotação (edição localizada) — só gpt-image-2.6 honra.
  if (opts.markup && /^openai\/gpt-image-2\.6/.test(model)) {
    body.markup = { type: "image_url", image_url: { url: opts.markup } };
  }
  const data = await postJson(OR_IMAGES_URL, {
    method: "POST", headers: OR_HEADERS(key), body: JSON.stringify(body),
  }, timeoutMs, 1, diag);
  if (!data) return null;
  const usage = data.usage as Record<string, unknown> | undefined;
  const costUsd = typeof usage?.cost === "number" ? usage.cost : null;
  const arr = Array.isArray(data.data) ? data.data : [];
  for (const img of arr) {
    const o = img && typeof img === "object" ? img as Record<string, unknown> : {};
    if (typeof o.url === "string" && o.url) return { url: o.url, modelo: model, costUsd };
    if (typeof o.b64_json === "string" && o.b64_json) {
      const mt = sniffImageMime(Buffer.from(o.b64_json.slice(0, 88), "base64"))
        ?? (typeof o.media_type === "string" ? o.media_type : "image/png");
      return { url: `data:${mt};base64,${o.b64_json}`, modelo: model, costUsd };
    }
  }
  return null;
}

/** Chat completions + modalities — caminho histórico (gemini via chat).
 * Mantido como fallback para modelos fora do catálogo /images. */
async function orChatImageCall(
  model: string, prompt: string, images: string[], timeoutMs = 120_000,
  diag?: (msg: string) => void,
): Promise<GenImage | null> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return null;
  const content: unknown[] = [{ type: "text", text: prompt }];
  for (const u of images) {
    if (!u) continue;
    content.push({ type: "image_url", image_url: { url: u } });
  }
  const data = await postJson(OR_URL, {
    method: "POST",
    headers: OR_HEADERS(key),
    body: JSON.stringify({
      model, modalities: ["image", "text"],
      messages: [{ role: "user", content }],
    }),
  }, timeoutMs, 1, diag);
  if (!data) return null;
  const usage = data.usage as Record<string, unknown> | undefined;
  const costUsd = typeof usage?.cost === "number" ? usage.cost : null;
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const message = choices[0] && typeof choices[0] === "object"
    ? (choices[0] as Record<string, unknown>).message : null;
  const imgs = message && typeof message === "object" && Array.isArray((message as Record<string, unknown>).images)
    ? (message as Record<string, unknown>).images as unknown[] : [];
  for (const img of imgs) {
    const u = img && typeof img === "object"
      ? ((img as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url : null;
    if (typeof u === "string" && u) return { url: normalizeImageUrl(u), modelo: model, costUsd };
  }
  return null;
}

/** data URL rotulada pelo conteúdo real (provedores erram o MIME). */
function normalizeImageUrl(u: string): string {
  if (!u.startsWith("data:")) return u;
  const i = u.indexOf(",");
  if (i < 0) return u;
  const mt = sniffDataUrlMime(u, "image/png");
  return `data:${mt};base64,${u.slice(i + 1)}`;
}

/** Rotula b64 cru pelo magic bytes. */
function labelB64(b64: string, fallback = "image/png"): string {
  const mt = sniffImageMime(Buffer.from(b64.slice(0, 88), "base64")) ?? fallback;
  return `data:${mt};base64,${b64}`;
}

// ── Ideogram como gerador (opcional — requer IDEOGRAM_API_KEY) ──

const IDEOGRAM_GEN_URL = "https://api.ideogram.ai/v1/ideogram-v3/generate";
const IDEOGRAM_ASPECT: Record<string, string> = {
  "1:1": "1x1", "4:5": "4x5", "9:16": "9x16", "16:9": "16x9", "3:4": "3x4",
};

/** Ideogram 4.x — forte em tipografia/cartaz/design editorial. Sem chave
 * devolve null (admin mostra "aguardando configuração"). */
async function ideogramCall(
  model: string, prompt: string, opts: { aspect?: string } = {},
  diag?: (msg: string) => void,
): Promise<GenImage | null> {
  const key = await getSecret("IDEOGRAM_API_KEY");
  if (!key) return null;
  const res = await fetch(IDEOGRAM_GEN_URL, {
    method: "POST",
    headers: { "Api-Key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      aspect_ratio: IDEOGRAM_ASPECT[opts.aspect ?? "1:1"] ?? "1x1",
      rendering_speed: "DEFAULT",
    }),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => null);
  if (!res?.ok) {
    diag?.(`${res?.status ?? "rede"} ${(await res?.text().catch(() => ""))?.slice(0, 140) ?? ""}`);
    return null;
  }
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const d = Array.isArray(j?.data) ? (j?.data as Record<string, unknown>[])[0] : null;
  const url = typeof d?.url === "string" ? d.url : null;
  return url ? { url, modelo: model, costUsd: null } : null;
}

/** Roteador por modelo: ids "ideogram/*" → API Ideogram; demais →
 * Image API unificada do OR com fallback pro chat multimodal. */
async function orImageCall(
  model: string, prompt: string, images: string[],
  opts: { aspect?: string; quality?: "low" | "medium" | "high"; background?: "transparent"; markup?: string } = {},
  diag?: (msg: string) => void,
): Promise<GenImage | null> {
  if (model.startsWith("ideogram/")) {
    if (images.length) { diag?.("provedor sem suporte a imagens de entrada"); return null; }
    return ideogramCall(model, prompt, opts, diag);
  }
  const viaImages = await orImagesCall(model, prompt, images, opts, 150_000, diag).catch(() => null);
  if (viaImages) return viaImages;
  return orChatImageCall(model, prompt, images, 120_000, diag);
}

/** Tenta os modelos do tier em ordem até obter imagem; `diag` coleta o
 * motivo da falha de cada modelo para surfacing no erro do job. */
export async function genArtImage(
  prompt: string, refImages: string[], tier: ArtMode,
  opts: { aspect?: string; quality?: "low" | "medium" | "high"; candidates?: string[]; background?: "transparent"; markup?: string } = {},
  diag?: string[],
): Promise<GenImage | null> {
  const models = opts.candidates?.length ? opts.candidates
    : tier === "layers" ? IMG_TIERS.essencial : IMG_TIERS[tier] ?? IMG_TIERS.essencial;
  for (const m of models) {
    const r = await orImageCall(m, prompt, refImages, opts,
      (msg) => diag?.push(`${m.replace(/^.*\//, "")}: ${msg}`)).catch(() => null);
    if (r) return r;
  }
  return null;
}

// ── Frames de edição — prompts dedicados por modalidade ─────
// A arte atual é SEMPRE a primeira referência enviada ao modelo; os
// frames definem o contrato de preservação de cada modalidade.

const EDIT_FRAME_PONTUAL = [
  "Act as a senior graphic designer, professional art director and precision",
  "image editing specialist.",
  "Edit the supplied existing social media artwork according to the user's",
  "specific modification request.",
  "The existing artwork is the primary visual source and must remain the",
  "foundation of the result.",
  "This is an image editing task, not a request to create an entirely new design.",
  "Apply only the modifications explicitly requested by the user.",
  "Preserve all unrelated visual elements as faithfully as possible, including:",
  "overall composition, visual identity, typography, existing texts, layout,",
  "colors, graphic elements, photography, products, people, facial features,",
  "background, lighting, shadows, textures, perspective, proportions,",
  "aspect ratio and visual hierarchy.",
  "Do not unnecessarily redesign the artwork.",
  "Do not introduce additional text, symbols, logos, decorative elements or",
  "visual effects unless requested.",
  "When changing text, preserve its existing typographic style, placement,",
  "alignment, hierarchy and visual integration unless the user requests",
  "otherwise.",
  "When replacing a product or object using a reference image, faithfully",
  "preserve the characteristics of the supplied reference and integrate it",
  "naturally into the existing artwork.",
  "Respect all restrictions related to protected reference images and official",
  "brand assets. Do not modify official logos or protected brand elements",
  "unless explicitly authorized.",
  "Maintain a professional agency-level finish.",
  "The result must look like a precise revision of the existing artwork,",
  "rather than a newly generated and unrelated publication.",
  "",
  "USER EDIT REQUEST:",
].join("\n");

const EDIT_FRAME_REFINO = [
  "Act as a senior art director doing a polish pass on an existing social",
  "media advertisement.",
  "The supplied artwork is final content — your task is to make it BETTER,",
  "not different.",
  "Improve: typographic refinement, layout integration, contrast,",
  "photographic finish, graphic polish and overall craft.",
  "Preserve exactly: all texts and copy, products, commercial information,",
  "brand elements, the official logo, people, the subject and the core",
  "composition.",
  "Do not change wording, do not add or remove offers, prices or claims,",
  "do not replace the product or the scene, do not redesign the piece.",
  "The result must be recognizably the same advertisement — a refined",
  "revision, not a new design.",
  "",
  "USER REFINEMENT NOTE (optional direction):",
].join("\n");

const EDIT_FRAME_VARIACAO = [
  "Act as a senior art director creating a NEW visual interpretation of an",
  "existing social media advertisement.",
  "The supplied artwork defines the content: keep the same copy, commercial",
  "information, brand identity, verified elements and publication goal.",
  "You have creative freedom over: composition, framing, hierarchy, layout,",
  "art direction and graphic elements — explore a distinctly different",
  "arrangement.",
  "Preserve: official logo fidelity, product truthfulness and the exact",
  "wording of texts unless the user asks otherwise.",
  "The result must be a fresh execution of the SAME publication — never",
  "different facts, offers or brand.",
  "",
  "USER VARIATION NOTE (optional direction):",
].join("\n");

export type EditFrame = "pontual" | "refino" | "variacao";

export function editFramePrompt(frame: EditFrame, instruction: string): string {
  const base = frame === "refino" ? EDIT_FRAME_REFINO
    : frame === "variacao" ? EDIT_FRAME_VARIACAO : EDIT_FRAME_PONTUAL;
  return `${base}\n${instruction.trim() || "Improve the piece while honoring the rules above."}`;
}

/** Edição localizada/geral de uma arte já gerada — imagem original + refs
 * como entradas. `frame` escolhe o contrato de preservação (pontual =
 * cirúrgico, refino = polimento, variacao = reinterpretação). `markup`
 * é o overlay PNG de anotação do /images (edição localizada gpt-image-2.6). */
export async function editArtImage(
  artUrl: string, instruction: string, refImages: string[], tier: ArtMode,
  opts: { aspect?: string; quality?: "low" | "medium" | "high"; candidates?: string[]; frame?: EditFrame; markup?: string } = {},
  diag?: string[],
): Promise<GenImage | null> {
  const prompt = opts.frame
    ? editFramePrompt(opts.frame, instruction)
    : `You are editing an existing advertising design. Apply ONLY these corrections, preserving everything else: ${instruction}\nReturn the corrected final artwork.`;
  return genArtImage(
    prompt,
    [artUrl, ...refImages],
    tier,
    { aspect: opts.aspect, quality: opts.quality, candidates: opts.candidates, markup: opts.markup },
    diag,
  );
}

// ── Revisão visual ponderada ─────────────────────────────────

export interface ArtReview {
  strategy?: "detail" | "redesign" | "concept";
  total: number;
  critical: string[];
  fixes: string[];
  scores: Record<string, number>;
}

const RUBRIC = [
  "composicao (15%) — hierarquia, ponto focal, espaço negativo, equilíbrio",
  "direcao_arte (15%) — sofisticação e coerência artística da PEÇA (foto bonita ≠ boa direção de arte)",
  "tipografia (15%) — personalidade tipográfica, contraste de famílias, hierarquia, sem corte nem sobreposição",
  "densidade_texto (10%) — economia verbal: poucos elementos bem escolhidos; excesso de texto/selos/botões penaliza",
  "fotografia (10%) — qualidade, enquadramento, iluminação, atmosfera",
  "identidade_marca (10%) — fidelidade ao Brand Kit e à realidade do estabelecimento",
  "originalidade (10%) — conceito autoral; parecer template ou anúncio genérico penaliza forte",
  "qualidade_publicitaria (10%) — parece campanha profissional, não interface/mockup/arte amadora",
  "referencias (5%) — fidelidade às imagens/instruções enviadas",
].join("\n");

const CRITICAL_RULES = [
  "logotipo sobreposto a texto, rosto ou produto",
  "logotipo cortado, deformado ou com fundo quadrado indesejado",
  "texto ilegível ou sobreposto", "texto cortado nas bordas",
  "erro ortográfico relevante", "preço/oferta/promoção inventada",
  "fachada, produto, prato, ambiente ou logotipo inventados que se apresentam como reais do estabelecimento",
  "produto ou logo que não corresponde às referências",
  "imagem obrigatória ausente", "foto protegida alterada",
  "elementos de interface (botão 3D, card, caixa de app, pill clicável)",
  "aparência de mockup/template genérico em vez de peça publicitária",
  "excesso de texto — mais de ~3 blocos tipográficos ou parágrafos longos na arte",
].join("; ");

/** Avaliador multimodal — recebe o PNG gerado em resolução real. */
export function reviewPrompt(extra: string): string {
  return [
    "Você é um diretor de arte sênior e exigente avaliando uma peça",
    "publicitária gerada para Instagram. Analise a IMAGEM real (não o prompt).",
    "Seja duro: nota alta exige excelência de DIREÇÃO DE ARTE, não só de",
    "fotografia. Uma foto bonita com layout genérico é nota 5-6 no máximo.",
    "Anúncio com cara de anúncio genérico, poluição verbal ou elementos de",
    "interface NÃO passa de 6. Arte sofisticada e econômica em texto pode",
    "chegar a 9+.",
    extra,
    "",
    "Dê nota 0–10 por critério:",
    RUBRIC,
    "",
    `FALHAS CRÍTICAS (qualquer uma → reprovar): ${CRITICAL_RULES}.`,
    "",
    'Responda SOMENTE JSON:',
    '{"scores":{"composicao":0,"direcao_arte":0,"tipografia":0,"densidade_texto":0,"fotografia":0,"identidade_marca":0,"originalidade":0,"qualidade_publicitaria":0,"referencias":0},',
    '"total":0.0,"strategy":"detail|redesign|concept","critical":["..."],"fixes":["correção ESPECÍFICA e acionável"]}',
    "detail: bom conceito, ajuste localizado. redesign: boa fotografia, reconstrua a relação texto/imagem e o CTA. concept: a ideia central não serve; indique uma alternativa concreta.",
  ].join("\n");
}

// ── Rubrica v3 — avaliação artística mais exigente ────────────

const RUBRIC_V3 = [
  "tipografia (15%) — contraste de famílias, hierarquia, escala, tracking, sem efeitos gratuitos (sombra/contorno/glow/3D penaliza)",
  "diagramacao (15%) — grid, margens, alinhamentos intencionais, espaço negativo, integração texto↔foto",
  "direcao_arte (15%) — sofisticação e coerência artística da PEÇA (foto bonita ≠ boa direção de arte)",
  "fotografia (10%) — realismo, iluminação plausível, enquadramento, atmosfera; pessoas naturais e anatomicamente corretas quando presentes",
  "originalidade (10%) — conceito autoral; template ou anúncio genérico penaliza forte",
  "fidelidade_refs (10%) — respeito às referências MANUAIS e suas permissões (produto enviado deve protagonizar); transformação autorizada deve EVOLUIR a foto — reprodução amadora sem evolução penaliza",
  "identidade_marca (10%) — fidelidade ao Brand Kit e à realidade do estabelecimento",
  "densidade_texto (10%) — blocos necessários e bem escolhidos; excesso ou carência injustificada penaliza",
  "qualidade_publicitaria (5%) — campanha profissional, não interface/mockup/arte amadora",
].join("\n");

const CRITICAL_RULES_V3 = CRITICAL_RULES + "; " + [
  "referência manual obrigatória ignorada ou produto enviado substituído por outro",
  "sombra tipográfica pesada, contorno exagerado, brilho, neon ou efeito 3D sem justificativa",
  "selo/insígnia sem finalidade ou promoção inventada",
  "combinação de cores sem harmonia (várias saturadas competindo)",
  "título gigante em caixa alta dominando a arte sem necessidade",
  "texto curvado/arqueado sem função compositiva",
  "quebra de linha cortando expressão no meio (ex.: 'MARÉ DE\\nLUZ' sem intenção)",
  "estrutura repetitiva título+subtítulo+parágrafo+CTA empilhados sem conceito",
  "blocos de texto/CTA soltos sobre área poluída da foto ou espaço sobrando, sem zona de leitura projetada (calma da foto, campo de cor ou banda da marca)",
  "botão/CTA genérico desconectado do conceito visual",
  "tipografia destoando da identidade aprovada (família/peso indevidos)",
  "produto/embalagem/pessoa real alterados além do permitido (formato, cor ou identidade trocados)",
  "pessoa gerada apresentada como profissional/cliente real do estabelecimento",
  "anatomia incorreta — mãos deformadas, dedos extras/faltantes, rosto distorcido",
  "pessoas com pele plástica, sorriso artificial de catálogo ou olhar vazio",
  "ambiente inventado apresentado como o estabelecimento real",
].join("; ");

/** Avaliador multimodal v3 — mais exigente em tipografia, diagramação,
 * fidelidade às referências manuais e diversidade. */
export function reviewPromptV3(extra: string): string {
  return [
    "Você é um diretor de arte sênior premiado avaliando uma peça",
    "publicitária gerada para Instagram. Analise a IMAGEM real (não o prompt).",
    "Seja duro: nota alta exige excelência de DIREÇÃO DE ARTE — tipografia,",
    "diagramação e conceito — não só fotografia bonita. Uma foto bonita com",
    "layout genérico é nota 5-6 no máximo. Cara de anúncio genérico, poluição",
    "verbal ou elementos de interface NÃO passa de 6. Tipografia mal tratada",
    "(sombra, contorno, caixa alta gigante sem motivo) derruba a nota.",
    "Arte sofisticada, original e econômica pode chegar a 9+.",
    extra,
    "",
    "Dê nota 0–10 por critério:",
    RUBRIC_V3,
    "",
    `FALHAS CRÍTICAS (qualquer uma → reprovar): ${CRITICAL_RULES_V3}.`,
    "",
    'Responda SOMENTE JSON:',
    '{"scores":{"tipografia":0,"diagramacao":0,"direcao_arte":0,"fotografia":0,"originalidade":0,"fidelidade_refs":0,"identidade_marca":0,"densidade_texto":0,"qualidade_publicitaria":0},',
    '"total":0.0,"strategy":"detail|redesign|concept","critical":["..."],"fixes":["correção ESPECÍFICA e acionável"]}',
    "detail corrige detalhes; redesign preserva a fotografia mas reconstrói o design; concept pede outra ideia central. Aponte a relação visual que motivou a decisão.",
  ].join("\n");
}

export function parseReviewV3(content: string | null): ArtReview | null {
  const base = parseReview(content);
  if (!base) return null;
  // Recalcula com os pesos v3 (scores vêm com os nomes da rubrica v3).
  try {
    const m = content!.match(/\{[\s\S]*\}/);
    const scores = m ? (JSON.parse(m[0]) as Record<string, unknown>).scores as Record<string, unknown> ?? {} : {};
    const num = (v: unknown) => typeof v === "number" ? v : 0;
    const weighted = num(scores.tipografia) * 0.15 + num(scores.diagramacao) * 0.15
      + num(scores.direcao_arte) * 0.15 + num(scores.fotografia) * 0.10
      + num(scores.originalidade) * 0.10 + num(scores.fidelidade_refs) * 0.10
      + num(scores.identidade_marca) * 0.10 + num(scores.densidade_texto) * 0.10
      + num(scores.qualidade_publicitaria) * 0.05;
    if (Object.keys(scores).length) base.total = Math.min(10, Math.max(0, weighted));
  } catch { /* mantém o total do parse base */ }
  return base;
}

export function parseReview(content: string | null): ArtReview | null {
  if (!content) return null;
  try {
    const m = content.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const scores = (j.scores ?? {}) as Record<string, unknown>;
    const num = (v: unknown) => typeof v === "number" ? v : 0;
    const weighted = num(scores.composicao) * 0.15 + num(scores.direcao_arte) * 0.15
      + num(scores.tipografia) * 0.15 + num(scores.densidade_texto) * 0.10
      + num(scores.fotografia) * 0.10 + num(scores.identidade_marca) * 0.10
      + num(scores.originalidade) * 0.10 + num(scores.qualidade_publicitaria) * 0.10
      + num(scores.referencias) * 0.05;
    const declared = typeof j.total === "number" ? j.total : null;
    // Modelos às vezes devolvem "total" como soma dos critérios (0–80) ou
    // escala 0–100 — fora de 0–10, prefere a média ponderada dos scores.
    const total = declared != null && declared >= 0 && declared <= 10
      ? declared
      : Math.min(10, Math.max(0, Object.keys(scores).length ? weighted : (declared ?? 0)));
    return {
      strategy: j.strategy === "redesign" || j.strategy === "concept" ? j.strategy : "detail",
      total,
      critical: Array.isArray(j.critical) ? (j.critical as unknown[]).map(String).slice(0, 8) : [],
      fixes: Array.isArray(j.fixes) ? (j.fixes as unknown[]).map(String).slice(0, 8) : [],
      scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, num(v)])),
    };
  } catch { return null; }
}

// ── Ideogram Layerize (opcional — só roda com IDEOGRAM_API_KEY) ──

export interface LayerizeText {
  text: string;
  x: number; y: number; w: number; h: number; // 0-100 % do canvas
  size?: number; color?: string; font?: string; weight?: number; align?: string;
  role?: string; conf?: number;
}

export interface LayerizeResult {
  baseImageUrl: string | null;  // arte sem os textos
  texts: LayerizeText[];
}

const IDEOGRAM_LAYERIZE_URL = "https://api.ideogram.ai/v2/design/layerize/ideogram-3";

/** Separa os textos da arte gerada (base sem texto + blocos tipográficos).
 * Requer IDEOGRAM_API_KEY; sem chave devolve null — a arte original fica
 * disponível integralmente. */
export async function layerizeArt(imageBytes: Buffer, contentType: string): Promise<LayerizeResult | null> {
  const key = await getSecret("IDEOGRAM_API_KEY");
  if (!key) return null;
  const form = new FormData();
  form.append("image_file", new Blob([new Uint8Array(imageBytes)], { type: contentType }), "art.png");
  const res = await fetch(IDEOGRAM_LAYERIZE_URL, {
    method: "POST", headers: { "Api-Key": key }, body: form,
    signal: AbortSignal.timeout(90_000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!j) return null;
  // Schema real: {textless_image?: {url|base64}, text_layers?: [{...}]}
  const textless = j.textless_image as Record<string, unknown> | undefined;
  const base = (textless?.url ?? textless?.base64) as string | undefined;
  const layers = Array.isArray(j.text_layers) ? j.text_layers : [];
  const texts: LayerizeText[] = [];
  for (const l of layers) {
    const o = l as Record<string, unknown>;
    const box = (o.bounding_box ?? o.box ?? o) as Record<string, unknown>;
    const n = (v: unknown) => typeof v === "number" ? v : undefined;
    texts.push({
      text: String(o.text ?? o.content ?? ""),
      x: n(box.x_percent ?? box.x) ?? 0,
      y: n(box.y_percent ?? box.y) ?? 0,
      w: n(box.width_percent ?? box.width) ?? 30,
      h: n(box.height_percent ?? box.height) ?? 10,
      size: n(o.font_size), color: typeof o.color === "string" ? o.color : undefined,
      font: typeof o.font === "string" ? o.font : undefined,
      weight: n(o.font_weight), align: typeof o.alignment === "string" ? o.alignment : undefined,
    });
  }
  if (!base && !texts.length) return null;
  return { baseImageUrl: base ?? null, texts: texts.filter((t) => t.text.trim()) };
}

// ── Extração de camadas editáveis — abstração de provedores ────────────
// Cadeia configurável via app_settings.social_layer_provider:
//   auto         → ideogram (se chave) → engine_light (se serviço) → vision
//   ideogram     → só Ideogram Layerize (requer IDEOGRAM_API_KEY)
//   engine_light → só Layer Engine (PaddleOCR/RapidOCR + LaMa) — CPU, grátis
//   engine_full  → só Qwen-Image-Layered (camadas RGBA) — GPU no serviço
//   vision       → OCR multimodal (Gemini) + base limpa via edição generativa

export type LayerProvider = "auto" | "ideogram" | "engine_light" | "engine_full" | "vision";

export interface LayerExtraction {
  baseImageUrl: string | null;        // data: ou https:
  texts: LayerizeText[];
  rasterLayers?: { name: string; imageB64: string; coverage: number }[];
  provider: string;
  warnings: string[];
}

/** OCR multimodal — Gemini detecta blocos com box_2d normalizada (0-1000).
 * Prova de conceito real: 3/3 blocos exatos na arte flare, US$ 0,0004. */
async function visionOcr(imageB64: string): Promise<LayerizeText[]> {
  const prompt = [
    "Detect EVERY text block in this advertising image (titles, subtitles,",
    "body, badges, buttons, logos text, prices). Return ONLY a JSON array,",
    'each item: {"text":"exact","box_2d":[ymin,xmin,ymax,xmax] (0-1000),',
    '"role":"title|subtitle|body|cta|badge|foot|logo-text",',
    '"color":"#hex dominant text color","weight":300-900,"align":"left|center|right",',
    '"size_px":glyph height px estimate,"confidence":0-1}',
  ].join(" ");
  const res = await visionDescribe(prompt, [labelB64(imageB64)], 1200);
  const txt = res?.content ?? "";
  const m = txt.match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[0]) as Record<string, unknown>[];
    const texts: LayerizeText[] = [];
    for (const o of arr) {
      const b = Array.isArray(o.box_2d) ? o.box_2d as number[] : null;
      if (!b || b.length < 4) continue;
      const [ymin, xmin, ymax, xmax] = b;
      const t: LayerizeText = {
        text: String(o.text ?? ""),
        x: +(xmin / 10).toFixed(2), y: +(ymin / 10).toFixed(2),
        w: +((xmax - xmin) / 10).toFixed(2), h: +((ymax - ymin) / 10).toFixed(2),
        size: typeof o.size_px === "number" ? o.size_px : undefined,
        color: typeof o.color === "string" && /^#[0-9a-f]{3,8}$/i.test(o.color) ? o.color : undefined,
        weight: typeof o.weight === "number" ? o.weight : undefined,
        align: ["left", "center", "right"].includes(String(o.align)) ? String(o.align) : undefined,
      };
      if (o.role) t.role = String(o.role);
      if (typeof o.confidence === "number") t.conf = o.confidence;
      if (t.text.trim()) texts.push(t);
    }
    return texts;
  } catch { return []; }
}

async function visionExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
  const imageB64 = imageBytes.toString("base64");
  const texts = await visionOcr(imageB64);
  if (!texts.length) return null;
  // Base limpa via edição generativa — regenera o fundo sem os textos.
  // Ressalva: pode alterar sutilmente pixels fora das áreas de texto.
  const gen = await editArtImage(
    labelB64(imageB64),
    "remove ALL text, letters, numbers and typography, seamlessly reconstructing the background behind them; keep every photographic element identical",
    [], "essencial", { quality: "high" });
  return {
    baseImageUrl: gen?.url ?? null,
    texts, provider: "vision",
    warnings: ["base reconstruída por IA generativa — pode alterar detalhes fora do texto"],
  };
}

async function engineLightExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
  const r = await engineExtractText(imageBytes);
  if (!r || !r.texts.length) return null;
  return {
    baseImageUrl: r.base_image_b64 ? labelB64(r.base_image_b64) : null,
    texts: r.texts.map((t) => ({
      text: t.text, x: t.x, y: t.y, w: t.w, h: t.h,
      size: t.size_px ?? undefined, color: t.color ?? undefined,
      weight: t.weight ?? undefined,
      align: (["left", "center", "right"].includes(t.align ?? "") ? t.align : undefined) as LayerizeText["align"],
    })),
    provider: `engine_light(${r.ocr_provider}+${r.inpaint_provider})`,
    warnings: r.warnings,
  };
}

async function engineFullExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
  const r = await engineExtractFull(imageBytes);
  if (!r || !r.layers.length) return null;
  return {
    baseImageUrl: r.layers[0] ? labelB64(r.layers[0].image_b64) : null,
    rasterLayers: r.layers.map((l) => ({ name: l.name, imageB64: l.image_b64, coverage: l.coverage })),
    texts: r.texts.map((t) => ({
      text: t.text, x: t.x, y: t.y, w: t.w, h: t.h,
      size: t.size_px ?? undefined, color: t.color ?? undefined,
      weight: t.weight ?? undefined,
      align: (["left", "center", "right"].includes(t.align ?? "") ? t.align : undefined) as LayerizeText["align"],
    })),
    provider: "engine_full(qwen-image-layered)",
    warnings: r.warnings,
  };
}

async function ideogramExtract(imageBytes: Buffer, contentType: string): Promise<LayerExtraction | null> {
  const lz = await layerizeArt(imageBytes, contentType);
  if (!lz || (!lz.baseImageUrl && !lz.texts.length)) return null;
  return { baseImageUrl: lz.baseImageUrl, texts: lz.texts, provider: "ideogram", warnings: [] };
}

/** Status para o painel admin — capacidades de cada provedor. */
export async function layerProvidersStatus(): Promise<Record<string, string>> {
  const [ideo, engine] = await Promise.all([getSecret("IDEOGRAM_API_KEY"), layerEngineHealth()]);
  return {
    ideogram: ideo ? "configurado" : "aguardando IDEOGRAM_API_KEY",
    engine_light: engine ? `online (ocr=${engine.paddle ? "paddle" : engine.rapidocr ? "rapidocr" : "—"} inpaint=${engine.lama ? "lama" : "opencv"})` : "offline (LAYER_ENGINE_URL)",
    engine_full: engine?.qwen ? `online (gpu ${engine.vram_gb ?? "?"}GB)` : "indisponível (requer GPU)",
    vision: "disponível (Gemini OCR + edição generativa)",
  };
}

/** Extrai camadas editáveis respeitando o provedor configurado. */
export async function extractArtLayers(
  imageBytes: Buffer, contentType: string,
): Promise<LayerExtraction | null> {
  const provider = (await getAppSetting("social_layer_provider", "auto") as LayerProvider) || "auto";
  const try_ = async (p: LayerProvider): Promise<LayerExtraction | null> => {
    if (p === "ideogram") return ideogramExtract(imageBytes, contentType).catch(() => null);
    if (p === "engine_light") return engineLightExtract(imageBytes).catch(() => null);
    if (p === "engine_full") return engineFullExtract(imageBytes).catch(() => null);
    if (p === "vision") return visionExtract(imageBytes).catch(() => null);
    return null;
  };
  if (provider !== "auto") return try_(provider);
  for (const p of ["ideogram", "engine_light", "vision"] as const) {
    const r = await try_(p);
    if (r) return r;
  }
  return null;
}
