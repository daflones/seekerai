# Negative prompts, fallbacks, provider-specific instructions

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## IMG_TIERS, model call wrappers, prompt wiring

**`raw/artgen.ts` lines 1–245**

```ts
1|import "server-only";
2|
3|// Motor de geração visual por difusão — substitui o motor de templates
4|// (ArtSpec via satori) como caminho premium: o Art Director escreve um
5|// briefing e um modelo de IMAGEM (Nano Banana / GPT Image via OpenRouter)
6|// produz a peça publicitária, recebendo as referências como imagens de
7|// entrada — não só descrições. Revisão multimodal com rubrica ponderada
8|// e falhas críticas; Ideogram Layerize converte os textos em camadas
9|// editáveis quando a chave existir.
10|import { getAppSetting, getSecret, postJson, visionDescribe } from "./ai";
11|import { engineExtractFull, engineExtractText, layerEngineHealth } from "./layerengine";
12|import { sniffDataUrlMime, sniffImageMime } from "./layers";
13|
14|const OR_URL = "https://openrouter.ai/api/v1/chat/completions";
15|const OR_IMAGES_URL = "https://openrouter.ai/api/v1/images";
16|
17|/** Cadeias de modelos por modo — tudo configurável por env/admin.
18| * Custos reais observados via OR (jan/2026): nano-banana-2.1 ~$0.037,
19| * flash-lite-image ~$0.034, gpt-5-image-mini ~$0.045 (lento ~47s),
20| * gemini-3.1-flash-image ~$0.067, gemini-3-pro-image ~$0.136,
21| * gpt-image-2.6-sunburst/flare ~$0.05–0.13 (endpoint dedicado /images). */
22|export const IMG_TIERS = {
23|  essencial: (process.env.SOCIAL_IMG_ESSENCIAL
24|    || "google/gemini-nano-banana-2.1,openai/gpt-image-2.6-flare,google/gemini-3.1-flash-lite-image").split(",").map((s) => s.trim()),
25|  premium: (process.env.SOCIAL_IMG_PREMIUM
26|    || "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image,google/gemini-nano-banana-2.1").split(",").map((s) => s.trim()),
27|  avancado: (process.env.SOCIAL_IMG_CANDIDATES
28|    || "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image,openai/gpt-5-image").split(",").map((s) => s.trim()),
29|} as const;
30|
31|export type ArtMode = "essencial" | "premium" | "avancado" | "layers";
32|
33|export interface GenImage {
34|  url: string;        // data: ou https:
35|  modelo: string;
36|  costUsd: number | null;
37|}
38|
39|const OR_HEADERS = (key: string) => ({
40|  Authorization: `Bearer ${key}`, "Content-Type": "application/json",
41|  "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
42|  "X-Title": "SeekerAi",
43|});
44|
45|/** Image API dedicada do OpenRouter — POST /api/v1/images. Obrigatória
46| * para modelos "image-only" (gpt-image-*, recraft, flux, seedream...) que
47| * rejeitam chat/completions; aceita `input_references` (refs como imagem),
48| * `aspect_ratio`, `quality` (openai/gpt-image) e `output_format`. */
49|async function orImagesCall(
50|  model: string, prompt: string, images: string[],
51|  opts: { aspect?: string; quality?: "low" | "medium" | "high" } = {},
52|  timeoutMs = 150_000,
53|  diag?: (msg: string) => void,
54|): Promise<GenImage | null> {
55|  const key = await getSecret("OPENROUTER_API_KEY");
56|  if (!key) return null;
57|  const body: Record<string, unknown> = { model, prompt, output_format: "png" };
58|  if (opts.aspect) body.aspect_ratio = opts.aspect;
59|  // quality só é aceita pelos endpoints openai/gpt-image (catálogo /images/models).
60|  if (opts.quality && /^openai\/gpt-image/.test(model)) body.quality = opts.quality;
61|  if (images.length) {
62|    body.input_references = images.slice(0, 16)
63|      .map((u) => ({ type: "image_url", image_url: { url: u } }));
64|  }
65|  const data = await postJson(OR_IMAGES_URL, {
66|    method: "POST", headers: OR_HEADERS(key), body: JSON.stringify(body),
67|  }, timeoutMs, 1, diag);
68|  if (!data) return null;
69|  const usage = data.usage as Record<string, unknown> | undefined;
70|  const costUsd = typeof usage?.cost === "number" ? usage.cost : null;
71|  const arr = Array.isArray(data.data) ? data.data : [];
72|  for (const img of arr) {
73|    const o = img && typeof img === "object" ? img as Record<string, unknown> : {};
74|    if (typeof o.url === "string" && o.url) return { url: o.url, modelo: model, costUsd };
75|    if (typeof o.b64_json === "string" && o.b64_json) {
76|      const mt = sniffImageMime(Buffer.from(o.b64_json.slice(0, 88), "base64"))
77|        ?? (typeof o.media_type === "string" ? o.media_type : "image/png");
78|      return { url: `data:${mt};base64,${o.b64_json}`, modelo: model, costUsd };
79|    }
80|  }
81|  return null;
82|}
83|
84|/** Chat completions + modalities — caminho histórico (gemini via chat).
85| * Mantido como fallback para modelos fora do catálogo /images. */
86|async function orChatImageCall(
87|  model: string, prompt: string, images: string[], timeoutMs = 120_000,
88|  diag?: (msg: string) => void,
89|): Promise<GenImage | null> {
90|  const key = await getSecret("OPENROUTER_API_KEY");
91|  if (!key) return null;
92|  const content: unknown[] = [{ type: "text", text: prompt }];
93|  for (const u of images) {
94|    if (!u) continue;
95|    content.push({ type: "image_url", image_url: { url: u } });
96|  }
97|  const data = await postJson(OR_URL, {
98|    method: "POST",
99|    headers: OR_HEADERS(key),
100|    body: JSON.stringify({
101|      model, modalities: ["image", "text"],
102|      messages: [{ role: "user", content }],
103|    }),
104|  }, timeoutMs, 1, diag);
105|  if (!data) return null;
106|  const usage = data.usage as Record<string, unknown> | undefined;
107|  const costUsd = typeof usage?.cost === "number" ? usage.cost : null;
108|  const choices = Array.isArray(data.choices) ? data.choices : [];
109|  const message = choices[0] && typeof choices[0] === "object"
110|    ? (choices[0] as Record<string, unknown>).message : null;
111|  const imgs = message && typeof message === "object" && Array.isArray((message as Record<string, unknown>).images)
112|    ? (message as Record<string, unknown>).images as unknown[] : [];
113|  for (const img of imgs) {
114|    const u = img && typeof img === "object"
115|      ? ((img as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url : null;
116|    if (typeof u === "string" && u) return { url: normalizeImageUrl(u), modelo: model, costUsd };
117|  }
118|  return null;
119|}
120|
121|/** data URL rotulada pelo conteúdo real (provedores erram o MIME). */
122|function normalizeImageUrl(u: string): string {
123|  if (!u.startsWith("data:")) return u;
124|  const i = u.indexOf(",");
125|  if (i < 0) return u;
126|  const mt = sniffDataUrlMime(u, "image/png");
127|  return `data:${mt};base64,${u.slice(i + 1)}`;
128|}
129|
130|/** Rotula b64 cru pelo magic bytes. */
131|function labelB64(b64: string, fallback = "image/png"): string {
132|  const mt = sniffImageMime(Buffer.from(b64.slice(0, 88), "base64")) ?? fallback;
133|  return `data:${mt};base64,${b64}`;
134|}
135|
136|// ── Ideogram como gerador (opcional — requer IDEOGRAM_API_KEY) ──
137|
138|const IDEOGRAM_GEN_URL = "https://api.ideogram.ai/v1/ideogram-v3/generate";
139|const IDEOGRAM_ASPECT: Record<string, string> = {
140|  "1:1": "1x1", "4:5": "4x5", "9:16": "9x16", "16:9": "16x9", "3:4": "3x4",
141|};
142|
143|/** Ideogram 4.x — forte em tipografia/cartaz/design editorial. Sem chave
144| * devolve null (admin mostra "aguardando configuração"). */
145|async function ideogramCall(
146|  model: string, prompt: string, opts: { aspect?: string } = {},
147|  diag?: (msg: string) => void,
148|): Promise<GenImage | null> {
149|  const key = await getSecret("IDEOGRAM_API_KEY");
150|  if (!key) return null;
151|  const res = await fetch(IDEOGRAM_GEN_URL, {
152|    method: "POST",
153|    headers: { "Api-Key": key, "Content-Type": "application/json" },
154|    body: JSON.stringify({
155|      prompt,
156|      aspect_ratio: IDEOGRAM_ASPECT[opts.aspect ?? "1:1"] ?? "1x1",
157|      rendering_speed: "DEFAULT",
158|    }),
159|    signal: AbortSignal.timeout(120_000),
160|  }).catch(() => null);
161|  if (!res?.ok) {
162|    diag?.(`${res?.status ?? "rede"} ${(await res?.text().catch(() => ""))?.slice(0, 140) ?? ""}`);
163|    return null;
164|  }
165|  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
166|  const d = Array.isArray(j?.data) ? (j?.data as Record<string, unknown>[])[0] : null;
167|  const url = typeof d?.url === "string" ? d.url : null;
168|  return url ? { url, modelo: model, costUsd: null } : null;
169|}
170|
171|/** Roteador por modelo: ids "ideogram/*" → API Ideogram; demais →
172| * Image API unificada do OR com fallback pro chat multimodal. */
173|async function orImageCall(
174|  model: string, prompt: string, images: string[],
175|  opts: { aspect?: string; quality?: "low" | "medium" | "high" } = {},
176|  diag?: (msg: string) => void,
177|): Promise<GenImage | null> {
178|  if (model.startsWith("ideogram/")) return ideogramCall(model, prompt, opts, diag);
179|  const viaImages = await orImagesCall(model, prompt, images, opts, 150_000, diag).catch(() => null);
180|  if (viaImages) return viaImages;
181|  return orChatImageCall(model, prompt, images, 120_000, diag);
182|}
183|
184|/** Tenta os modelos do tier em ordem até obter imagem; `diag` coleta o
185| * motivo da falha de cada modelo para surfacing no erro do job. */
186|export async function genArtImage(
187|  prompt: string, refImages: string[], tier: ArtMode,
188|  opts: { aspect?: string; quality?: "low" | "medium" | "high"; candidates?: string[] } = {},
189|  diag?: string[],
190|): Promise<GenImage | null> {
191|  const models = opts.candidates?.length ? opts.candidates
192|    : tier === "layers" ? IMG_TIERS.essencial : IMG_TIERS[tier] ?? IMG_TIERS.essencial;
193|  for (const m of models) {
194|    const r = await orImageCall(m, prompt, refImages, opts,
195|      (msg) => diag?.push(`${m.replace(/^.*\//, "")}: ${msg}`)).catch(() => null);
196|    if (r) return r;
197|  }
198|  return null;
199|}
200|
201|/** Edição localizada/geral de uma arte já gerada — imagem original + refs
202| * permitidas como entradas. */
203|export async function editArtImage(
204|  artUrl: string, instruction: string, refImages: string[], tier: ArtMode,
205|  opts: { aspect?: string; quality?: "low" | "medium" | "high"; candidates?: string[] } = {},
206|  diag?: string[],
207|): Promise<GenImage | null> {
208|  return genArtImage(
209|    `You are editing an existing advertising design. Apply ONLY these corrections, preserving everything else: ${instruction}\nReturn the corrected final artwork.`,
210|    [artUrl, ...refImages],
211|    tier,
212|    opts,
213|    diag,
214|  );
215|}
216|
217|// ── Revisão visual ponderada ─────────────────────────────────
218|
219|export interface ArtReview {
220|  total: number;
221|  critical: string[];
222|  fixes: string[];
223|  scores: Record<string, number>;
224|}
225|
226|const RUBRIC = [
227|  "composicao (20%) — hierarquia, ponto focal, espaço negativo, equilíbrio",
228|  "tipografia (15%) — legibilidade, hierarquia, sem corte nem sobreposição",
229|  "fotografia (15%) — qualidade, enquadramento, iluminação",
230|  "brand_kit (15%) — paleta e personalidade da marca aprovadas",
231|  "profissionalismo (15%) — parece trabalho de agência, não template",
232|  "criatividade (10%) — conceito original, não genérico",
233|  "comercial (5%) — mensagem e CTA claros",
234|  "referencias (5%) — fidelidade às imagens/instruções enviadas",
235|].join("\n");
236|
237|const CRITICAL_RULES = [
238|  "texto ilegível ou sobreposto", "texto cortado nas bordas",
239|  "erro ortográfico relevante", "preço/oferta inventada",
240|  "produto ou logo que não corresponde às referências",
241|  "imagem obrigatória ausente", "foto protegida alterada",
242|  "aparência de interface/mockup em vez de peça publicitária",
243|].join("; ");
244|
245|/** Avaliador multimodal — recebe o PNG gerado em resolução real. */
```

## reviewExtra: mandatory texts/refs + negatives

**`raw/pipeline.ts` lines 744–757**

```ts
1|  const globalNeg = await getSetting("social_negative_prompt", "");
2|  const reviewPromptExtra = await getSetting("social_review_prompt_extra", "");
3|  const reviewModel = (await getSetting("social_modelo_review", "")) || undefined;
4|  const editModel = (await getSetting("social_modelo_edicao", "")) || undefined;
5|  const editCandidates = editModel
6|    ? [editModel, ...(candidates ?? IMG_TIERS[tier === "layers" ? "essencial" : tier])] : candidates;
7|  const reviewExtra = [
8|    `Textos que DEVEM constar: ${JSON.stringify(slidesCopy)}.`,
9|    `Referências obrigatórias (devem aparecer): ${refEntries.map((e, i) => e.obrigatoria ? `REF${i + 1}` : null).filter(Boolean).join(",") || "nenhuma"}.`,
10|    ad.negativos ? `Não pode conter: ${ad.negativos}` : "",
11|    globalNeg ? `Proibido em qualquer arte: ${globalNeg}.` : "",
12|    reviewPromptExtra,
13|  ].filter(Boolean).join(" ");
14|
```

## Model constants + fallback order

**`raw/ai.ts` lines 1–60**

```ts
1|import "server-only";
2|
3|// Cliente de IA do Social Studio — roda no servidor Next (não na edge).
4|// Mesma cadeia de provedores do ai-generate: OpenRouter pago primeiro,
5|// depois gratuitos (Groq, OR :free, NVIDIA) como fallback. Chaves vêm do
6|// ambiente ou de integration_secrets (provedor 'edge', AES-GCM).
7|
8|import { createSupabaseAdminClient } from "@/lib/supabase/admin";
9|import { decryptSecret } from "@/lib/security/encryption";
10|import { sniffImageMime } from "./layers";
11|
12|const TEXT_MODEL = process.env.AI_TEXT_MODEL?.trim() || "openai/gpt-4o-mini";
13|const IMAGE_MODEL = process.env.AI_IMAGE_MODEL?.trim() || "google/gemini-2.5-flash-image";
14|const NVIDIA_TEXT_MODEL = process.env.NVIDIA_TEXT_MODEL?.trim() || "meta/llama-3.2-90b-vision-instruct";
15|const NVIDIA_IMAGE_MODEL = process.env.NVIDIA_IMAGE_MODEL?.trim() || "black-forest-labs/flux.2-klein-4b";
16|const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
17|const GROQ_TEXT_MODEL = process.env.GROQ_TEXT_MODEL?.trim() || "openai/gpt-oss-120b";
18|const OR_FREE_TEXT_MODEL = process.env.OR_FREE_TEXT_MODEL?.trim() || "nvidia/nemotron-3-ultra-550b-a55b:free";
19|const VISION_MODELS = (process.env.VISION_MODEL?.trim()
20|  || "openai/gpt-4o-mini,google/gemini-2.5-flash,google/gemma-4-26b-a4b-it:free,google/gemma-4-31b-it:free")
21|  .split(",").map((s) => s.trim()).filter(Boolean);
22|const REVIEW_MODEL = process.env.AI_REVIEW_MODEL?.trim() || "google/gemini-2.5-flash";
23|
24|const secretCache = new Map<string, { v: string | null; t: number }>();
25|
26|export async function getSecret(name: string): Promise<string | null> {
27|  const env = process.env[name];
28|  if (env) return env;
29|  const hit = secretCache.get(name);
30|  if (hit && Date.now() - hit.t < 60_000) return hit.v;
31|  let v: string | null = null;
32|  try {
33|    const { data } = await createSupabaseAdminClient()
34|      .from("integration_secrets").select("valor_criptografado")
35|      .eq("provedor", "edge").eq("nome", name).maybeSingle();
36|    if (data?.valor_criptografado) v = decryptSecret(String(data.valor_criptografado), `edge:${name}`);
37|  } catch { /* sem chave → fallbacks */ }
38|  secretCache.set(name, { v, t: Date.now() });
39|  return v;
40|}
41|
42|/** app_settings com fallback — configurações administráveis do motor. */
43|export async function getAppSetting<T>(key: string, fb: T): Promise<T> {
44|  try {
45|    const { data } = await createSupabaseAdminClient()
46|      .from("app_settings").select("value").eq("key", key).maybeSingle();
47|    return data?.value !== undefined && data.value !== null ? (data.value as T) : fb;
48|  } catch { return fb; }
49|}
50|
51|type Msg = { role: string; content: unknown };
52|
53|function firstContent(data: Record<string, unknown> | null): string | null {
54|  const ch = data && Array.isArray(data.choices) ? data.choices : [];
55|  const c = ch[0] && typeof ch[0] === "object"
56|    ? (ch[0] as Record<string, unknown>).message : null;
57|  const t = c && typeof c === "object" ? (c as Record<string, unknown>).content : null;
58|  return typeof t === "string" && t.trim() ? t : null;
59|}
60|
```

## postJson / chatText / provider fallback logic

**`raw/ai.ts` lines 60–160**

```ts
1|
2|export interface ChatResult { content: string; modelo: string }
3|
4|/** POST JSON com retry em falhas transitórias (429/5xx/rede). 4xx desiste na hora. */
5|export async function postJson(url: string, init: RequestInit, timeoutMs: number, retries = 1, diag?: (msg: string) => void): Promise<Record<string, unknown> | null> {
6|  for (let i = 0; i <= retries; i++) {
7|    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
8|    if (res?.ok) return (await res.json().catch(() => null)) as Record<string, unknown> | null;
9|    if (res) {
10|      const t = await res.text().catch(() => "");
11|      const m = /"message"\s*:\s*"([^"]{5,220})/.exec(t)?.[1] ?? t.slice(0, 140);
12|      diag?.(`${res.status} ${m.replace(/\s+/g, " ").trim().slice(0, 180)}`);
13|    }
14|    if (res && res.status !== 429 && res.status < 500) return null;
15|    if (i < retries) await new Promise((r) => setTimeout(r, 2500 * (i + 1) + Math.random() * 1500));
16|  }
17|  return null;
18|}
19|
20|async function orChat(messages: Msg[], model: string, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
21|  const key = await getSecret("OPENROUTER_API_KEY");
22|  if (!key) return null;
23|  return postJson("https://openrouter.ai/api/v1/chat/completions", {
24|    method: "POST",
25|    headers: {
26|      Authorization: `Bearer ${key}`, "Content-Type": "application/json",
27|      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
28|      "X-Title": "SeekerAi",
29|    },
30|    body: JSON.stringify({ model, max_tokens: maxTokens, messages }),
31|  }, timeoutMs);
32|}
33|
34|async function groqChat(system: string, user: unknown, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
35|  const key = await getSecret("GROQ_API_KEY");
36|  if (!key) return null;
37|  return postJson("https://api.groq.com/openai/v1/chat/completions", {
38|    method: "POST",
39|    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
40|    body: JSON.stringify({
41|      model: GROQ_TEXT_MODEL, stream: false, max_tokens: maxTokens,
42|      ...(GROQ_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
43|      messages: [{ role: "system", content: system }, { role: "user", content: user }],
44|    }),
45|  }, timeoutMs, 2);
46|}
47|
48|let nvidiaDownUntil = 0;
49|
50|async function nvidiaChat(system: string, user: unknown, maxTokens: number, timeoutMs: number, images?: string[]): Promise<Record<string, unknown> | null> {
51|  if (Date.now() < nvidiaDownUntil) return null;
52|  const key = await getSecret("NVIDIA_API_KEY");
53|  if (!key) return null;
54|  const content: unknown = images?.length
55|    ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
56|    : user;
57|  const d = await postJson(`${NVIDIA_BASE}/chat/completions`, {
58|    method: "POST",
59|    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
60|    body: JSON.stringify({
61|      model: NVIDIA_TEXT_MODEL, stream: false, max_tokens: maxTokens,
62|      ...(NVIDIA_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
63|      messages: [{ role: "system", content: system }, { role: "user", content }],
64|    }),
65|  }, timeoutMs);
66|  if (!d) nvidiaDownUntil = Date.now() + 3 * 60_000;
67|  return d;
68|}
69|
70|/** Chat de texto com cadeia de fallbacks. `images` anexa URLs de visão. */
71|export async function chatText(opts: {
72|  system: string;
73|  user: string;
74|  maxTokens?: number;
75|  images?: string[];
76|  model?: string;
77|  timeoutMs?: number;
78|  /** "groq" tenta o Groq antes do pago (rápido, sem custo de OR). */
79|  prefer?: "groq";
80|}): Promise<ChatResult | null> {
81|  const maxTokens = opts.maxTokens ?? 3000;
82|  const timeout = opts.timeoutMs ?? 60_000;
83|  const userContent: unknown = opts.images?.length
84|    ? [{ type: "text", text: opts.user }, ...opts.images.map((url) => ({ type: "image_url", image_url: { url } }))]
85|    : opts.user;
86|  const messages: Msg[] = [
87|    { role: "system", content: opts.system },
88|    { role: "user", content: userContent },
89|  ];
90|  if (opts.prefer === "groq" && !opts.images?.length) {
91|    const g = await groqChat(opts.system, opts.user, Math.min(maxTokens, 8192), timeout);
92|    const gc = firstContent(g);
93|    if (gc) return { content: gc, modelo: GROQ_TEXT_MODEL };
94|  }
95|  // Pago primeiro — qualidade. Modelo de visão quando há imagens.
96|  const model = opts.model ?? (opts.images?.length ? REVIEW_MODEL : TEXT_MODEL);
97|  const paid = await orChat(messages, model, maxTokens, timeout);
98|  let content = firstContent(paid);
99|  if (content) return { content, modelo: model };
100|  // Fallbacks gratuitos (sem visão na maioria — NVIDIA aceita image_url).
101|  if (!opts.images?.length) {
```

## visionDescribe / generateImage / editImage

**`raw/ai.ts` lines 160–282**

```ts
1|  if (!opts.images?.length) {
2|    const g = await groqChat(opts.system, opts.user, Math.min(maxTokens, 8192), Math.min(timeout, 30_000));
3|    content = firstContent(g);
4|    if (content) return { content, modelo: GROQ_TEXT_MODEL };
5|    const f = await orChat(messages, OR_FREE_TEXT_MODEL, maxTokens, Math.min(timeout, 30_000));
6|    content = firstContent(f);
7|    if (content) return { content, modelo: OR_FREE_TEXT_MODEL };
8|  }
9|  const nv = await nvidiaChat(opts.system, opts.user, Math.min(maxTokens, 8192), Math.min(timeout, 30_000), opts.images);
10|  content = firstContent(nv);
11|  if (content) return { content, modelo: NVIDIA_TEXT_MODEL };
12|  return null;
13|}
14|
15|/** Extrai JSON de resposta do modelo (aceita fence ```json). */
16|export function parseJson<T = Record<string, unknown>>(raw: string | null | undefined): T | null {
17|  if (!raw) return null;
18|  let text = raw.trim();
19|  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
20|  if (fence) text = fence[1].trim();
21|  const start = text.indexOf("{"), end = text.lastIndexOf("}");
22|  if (start < 0 || end <= start) {
23|    const aStart = text.indexOf("["), aEnd = text.lastIndexOf("]");
24|    if (aStart < 0 || aEnd <= aStart) return null;
25|    try { return JSON.parse(text.slice(aStart, aEnd + 1)) as T; } catch { return null; }
26|  }
27|  try { return JSON.parse(text.slice(start, end + 1)) as T; } catch { return null; }
28|}
29|
30|/** Visão: descreve imagens com modelos dedicados (gemma free → gemini).
31| * `model` opcional (admin) é tentado antes da cadeia padrão. */
32|export async function visionDescribe(prompt: string, imageUrls: string[], maxTokens = 400, model?: string): Promise<ChatResult | null> {
33|  const content = [
34|    { type: "text", text: prompt },
35|    ...imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
36|  ];
37|  const models = model && !VISION_MODELS.includes(model) ? [model, ...VISION_MODELS] : VISION_MODELS;
38|  for (const model of models) {
39|    const data = await orChat([{ role: "user", content }], model, maxTokens, 45_000);
40|    const out = firstContent(data);
41|    if (out) return { content: out, modelo: model };
42|  }
43|  const nv = await nvidiaChat("You describe images precisely and concisely.", prompt, maxTokens, 45_000, imageUrls);
44|  const out = firstContent(nv);
45|  return out ? { content: out, modelo: NVIDIA_TEXT_MODEL } : null;
46|}
47|
48|/** Geração de imagem: NVIDIA FLUX (grátis) → OpenRouter (pago). */
49|export async function generateImage(prompt: string): Promise<{ url: string; modelo: string } | null> {
50|  const nvidiaKey = await getSecret("NVIDIA_API_KEY");
51|  if (nvidiaKey && Date.now() >= nvidiaDownUntil) {
52|    const res = await fetch(`${NVIDIA_BASE}/images/generations`, {
53|      method: "POST",
54|      headers: { Authorization: `Bearer ${nvidiaKey}`, "Content-Type": "application/json" },
55|      body: JSON.stringify({ model: NVIDIA_IMAGE_MODEL, prompt, size: "1024x1024", response_format: "b64_json" }),
56|      signal: AbortSignal.timeout(120_000),
57|    }).catch(() => null);
58|    if (res?.ok) {
59|      const d = await res.json().catch(() => null) as { data?: { b64_json?: string; url?: string }[] } | null;
60|      const img = d?.data?.[0];
61|      const url = img?.url ?? (img?.b64_json ? `data:${sniffImageMime(Buffer.from(img.b64_json.slice(0, 88), "base64")) ?? "image/png"};base64,${img.b64_json}` : null);
62|      if (url) return { url, modelo: NVIDIA_IMAGE_MODEL };
63|    } else {
64|      nvidiaDownUntil = Date.now() + 3 * 60_000;
65|    }
66|  }
67|  const orKey = await getSecret("OPENROUTER_API_KEY");
68|  if (!orKey) return null;
69|  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
70|    method: "POST",
71|    headers: {
72|      Authorization: `Bearer ${orKey}`, "Content-Type": "application/json",
73|      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
74|      "X-Title": "SeekerAi",
75|    },
76|    body: JSON.stringify({ model: IMAGE_MODEL, modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }),
77|    signal: AbortSignal.timeout(90_000),
78|  }).catch(() => null);
79|  const url = res?.ok ? extractOrImage(await res.json().catch(() => ({}))) : null;
80|  return url ? { url, modelo: IMAGE_MODEL } : null;
81|}
82|
83|function extractOrImage(data: unknown): string | null {
84|  const d = data as Record<string, unknown> | null;
85|  const choices = d && Array.isArray(d.choices) ? d.choices : [];
86|  const message = choices[0] && typeof choices[0] === "object"
87|    ? (choices[0] as Record<string, unknown>).message : null;
88|  const images = message && typeof message === "object" && Array.isArray((message as Record<string, unknown>).images)
89|    ? (message as Record<string, unknown>).images as unknown[] : [];
90|  for (const img of images) {
91|    const u = img && typeof img === "object"
92|      ? ((img as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url : null;
93|    if (typeof u === "string") return u;
94|  }
95|  return null;
96|}
97|
98|/** Edição de imagem por IA — referência com "permite modificações".
99| * Envia a foto pro modelo de imagem do OpenRouter (gemini-image) com a
100| * instrução de adaptação. Sem créditos/chave devolve null → a arte usa
101| * a foto original. */
102|export async function editImage(imageUrl: string, instruction: string): Promise<{ url: string; modelo: string } | null> {
103|  const orKey = await getSecret("OPENROUTER_API_KEY");
104|  if (!orKey) return null;
105|  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
106|    method: "POST",
107|    headers: {
108|      Authorization: `Bearer ${orKey}`, "Content-Type": "application/json",
109|      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
110|      "X-Title": "SeekerAi",
111|    },
112|    body: JSON.stringify({
113|      model: IMAGE_MODEL, modalities: ["image", "text"],
114|      messages: [{ role: "user", content: [
115|        { type: "text", text: `Edit this image: ${instruction.slice(0, 500)}. Return only the edited image.` },
116|        { type: "image_url", image_url: { url: imageUrl } },
117|      ] }],
118|    }),
119|    signal: AbortSignal.timeout(90_000),
120|  }).catch(() => null);
121|  const url = res?.ok ? extractOrImage(await res.json().catch(() => ({}))) : null;
122|  return url ? { url, modelo: IMAGE_MODEL } : null;
123|}
```

