# AI editing / layerize / variation prompts

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## layerizeArt — vision decomposition prompt

**`raw/artgen.ts` lines 309–460**

```ts
1|export async function layerizeArt(imageBytes: Buffer, contentType: string): Promise<LayerizeResult | null> {
2|  const key = await getSecret("IDEOGRAM_API_KEY");
3|  if (!key) return null;
4|  const form = new FormData();
5|  form.append("image_file", new Blob([new Uint8Array(imageBytes)], { type: contentType }), "art.png");
6|  const res = await fetch(IDEOGRAM_LAYERIZE_URL, {
7|    method: "POST", headers: { "Api-Key": key }, body: form,
8|    signal: AbortSignal.timeout(90_000),
9|  }).catch(() => null);
10|  if (!res?.ok) return null;
11|  const j = (await res.json().catch(() => null)) as Record<string, unknown> | null;
12|  if (!j) return null;
13|  // Schema real: {textless_image?: {url|base64}, text_layers?: [{...}]}
14|  const textless = j.textless_image as Record<string, unknown> | undefined;
15|  const base = (textless?.url ?? textless?.base64) as string | undefined;
16|  const layers = Array.isArray(j.text_layers) ? j.text_layers : [];
17|  const texts: LayerizeText[] = [];
18|  for (const l of layers) {
19|    const o = l as Record<string, unknown>;
20|    const box = (o.bounding_box ?? o.box ?? o) as Record<string, unknown>;
21|    const n = (v: unknown) => typeof v === "number" ? v : undefined;
22|    texts.push({
23|      text: String(o.text ?? o.content ?? ""),
24|      x: n(box.x_percent ?? box.x) ?? 0,
25|      y: n(box.y_percent ?? box.y) ?? 0,
26|      w: n(box.width_percent ?? box.width) ?? 30,
27|      h: n(box.height_percent ?? box.height) ?? 10,
28|      size: n(o.font_size), color: typeof o.color === "string" ? o.color : undefined,
29|      font: typeof o.font === "string" ? o.font : undefined,
30|      weight: n(o.font_weight), align: typeof o.alignment === "string" ? o.alignment : undefined,
31|    });
32|  }
33|  if (!base && !texts.length) return null;
34|  return { baseImageUrl: base ?? null, texts: texts.filter((t) => t.text.trim()) };
35|}
36|
37|// ── Extração de camadas editáveis — abstração de provedores ────────────
38|// Cadeia configurável via app_settings.social_layer_provider:
39|//   auto         → ideogram (se chave) → engine_light (se serviço) → vision
40|//   ideogram     → só Ideogram Layerize (requer IDEOGRAM_API_KEY)
41|//   engine_light → só Layer Engine (PaddleOCR/RapidOCR + LaMa) — CPU, grátis
42|//   engine_full  → só Qwen-Image-Layered (camadas RGBA) — GPU no serviço
43|//   vision       → OCR multimodal (Gemini) + base limpa via edição generativa
44|
45|export type LayerProvider = "auto" | "ideogram" | "engine_light" | "engine_full" | "vision";
46|
47|export interface LayerExtraction {
48|  baseImageUrl: string | null;        // data: ou https:
49|  texts: LayerizeText[];
50|  rasterLayers?: { name: string; imageB64: string; coverage: number }[];
51|  provider: string;
52|  warnings: string[];
53|}
54|
55|/** OCR multimodal — Gemini detecta blocos com box_2d normalizada (0-1000).
56| * Prova de conceito real: 3/3 blocos exatos na arte flare, US$ 0,0004. */
57|async function visionOcr(imageB64: string): Promise<LayerizeText[]> {
58|  const prompt = [
59|    "Detect EVERY text block in this advertising image (titles, subtitles,",
60|    "body, badges, buttons, logos text, prices). Return ONLY a JSON array,",
61|    'each item: {"text":"exact","box_2d":[ymin,xmin,ymax,xmax] (0-1000),',
62|    '"role":"title|subtitle|body|cta|badge|foot|logo-text",',
63|    '"color":"#hex dominant text color","weight":300-900,"align":"left|center|right",',
64|    '"size_px":glyph height px estimate,"confidence":0-1}',
65|  ].join(" ");
66|  const res = await visionDescribe(prompt, [labelB64(imageB64)], 1200);
67|  const txt = res?.content ?? "";
68|  const m = txt.match(/\[[\s\S]*\]/);
69|  if (!m) return [];
70|  try {
71|    const arr = JSON.parse(m[0]) as Record<string, unknown>[];
72|    const texts: LayerizeText[] = [];
73|    for (const o of arr) {
74|      const b = Array.isArray(o.box_2d) ? o.box_2d as number[] : null;
75|      if (!b || b.length < 4) continue;
76|      const [ymin, xmin, ymax, xmax] = b;
77|      const t: LayerizeText = {
78|        text: String(o.text ?? ""),
79|        x: +(xmin / 10).toFixed(2), y: +(ymin / 10).toFixed(2),
80|        w: +((xmax - xmin) / 10).toFixed(2), h: +((ymax - ymin) / 10).toFixed(2),
81|        size: typeof o.size_px === "number" ? o.size_px : undefined,
82|        color: typeof o.color === "string" && /^#[0-9a-f]{3,8}$/i.test(o.color) ? o.color : undefined,
83|        weight: typeof o.weight === "number" ? o.weight : undefined,
84|        align: ["left", "center", "right"].includes(String(o.align)) ? String(o.align) : undefined,
85|      };
86|      if (o.role) t.role = String(o.role);
87|      if (typeof o.confidence === "number") t.conf = o.confidence;
88|      if (t.text.trim()) texts.push(t);
89|    }
90|    return texts;
91|  } catch { return []; }
92|}
93|
94|async function visionExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
95|  const imageB64 = imageBytes.toString("base64");
96|  const texts = await visionOcr(imageB64);
97|  if (!texts.length) return null;
98|  // Base limpa via edição generativa — regenera o fundo sem os textos.
99|  // Ressalva: pode alterar sutilmente pixels fora das áreas de texto.
100|  const gen = await editArtImage(
101|    labelB64(imageB64),
102|    "remove ALL text, letters, numbers and typography, seamlessly reconstructing the background behind them; keep every photographic element identical",
103|    [], "essencial", { quality: "high" });
104|  return {
105|    baseImageUrl: gen?.url ?? null,
106|    texts, provider: "vision",
107|    warnings: ["base reconstruída por IA generativa — pode alterar detalhes fora do texto"],
108|  };
109|}
110|
111|async function engineLightExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
112|  const r = await engineExtractText(imageBytes);
113|  if (!r || !r.texts.length) return null;
114|  return {
115|    baseImageUrl: r.base_image_b64 ? labelB64(r.base_image_b64) : null,
116|    texts: r.texts.map((t) => ({
117|      text: t.text, x: t.x, y: t.y, w: t.w, h: t.h,
118|      size: t.size_px ?? undefined, color: t.color ?? undefined,
119|      weight: t.weight ?? undefined,
120|      align: (["left", "center", "right"].includes(t.align ?? "") ? t.align : undefined) as LayerizeText["align"],
121|    })),
122|    provider: `engine_light(${r.ocr_provider}+${r.inpaint_provider})`,
123|    warnings: r.warnings,
124|  };
125|}
126|
127|async function engineFullExtract(imageBytes: Buffer): Promise<LayerExtraction | null> {
128|  const r = await engineExtractFull(imageBytes);
129|  if (!r || !r.layers.length) return null;
130|  return {
131|    baseImageUrl: r.layers[0] ? labelB64(r.layers[0].image_b64) : null,
132|    rasterLayers: r.layers.map((l) => ({ name: l.name, imageB64: l.image_b64, coverage: l.coverage })),
133|    texts: r.texts.map((t) => ({
134|      text: t.text, x: t.x, y: t.y, w: t.w, h: t.h,
135|      size: t.size_px ?? undefined, color: t.color ?? undefined,
136|      weight: t.weight ?? undefined,
137|      align: (["left", "center", "right"].includes(t.align ?? "") ? t.align : undefined) as LayerizeText["align"],
138|    })),
139|    provider: "engine_full(qwen-image-layered)",
140|    warnings: r.warnings,
141|  };
142|}
143|
144|async function ideogramExtract(imageBytes: Buffer, contentType: string): Promise<LayerExtraction | null> {
145|  const lz = await layerizeArt(imageBytes, contentType);
146|  if (!lz || (!lz.baseImageUrl && !lz.texts.length)) return null;
147|  return { baseImageUrl: lz.baseImageUrl, texts: lz.texts, provider: "ideogram", warnings: [] };
148|}
149|
150|/** Status para o painel admin — capacidades de cada provedor. */
151|export async function layerProvidersStatus(): Promise<Record<string, string>> {
152|  const [ideo, engine] = await Promise.all([getSecret("IDEOGRAM_API_KEY"), layerEngineHealth()]);
```

## refinePost flow (edit prompt + review)

**`raw/pipeline.ts` lines 1460–1530**

```ts
1|  for (const a of assets) {
2|    pool.push({ url: a.url, uso: `${a.tipo}${a.nome ? ` (${a.nome})` : ""} — finalidade: ${a.finalidade}`, permite_ia: a.permite_ia });
3|  }
4|  for (const u of (igMediaData?.images ?? []).slice(0, 6)) {
5|    pool.push({ url: u, uso: "foto publicada no Instagram — finalidade: elemento", permite_ia: false });
6|  }
7|  // Imagens já usadas na arte atual ficam autorizadas (espelho próprio).
8|  for (const sl of oldSpec.slides) {
9|    for (const l of sl.layers) {
10|      if (l.type === "image" && l.src) pool.push({ url: l.src, uso: "imagem da arte atual", permite_ia: false });
11|    }
12|  }
13|  const allowed = new Set(pool.map((p) => p.url));
14|  const imageList = pool.slice(0, 12).map((p, i) =>
15|    `IMG${i + 1}: ${p.url} — ${p.uso} — pode_alterar_ia: ${p.permite_ia ? "sim" : "não"}`).join("\n");
16|
17|  // Arte gerada por modelo de imagem (engine "gen") → a edição também é
18|  // generativa: a peça volta ao modelo com a instrução + refs permitidas.
19|  // Refs não autorizadas viram restrição explícita de preservação.
20|  const srcEngine = s(srcMeta.engine, 20);
21|  const modoRef: ArtMode = (["essencial", "premium", "avancado", "layers"].includes(String(input.modo))
22|    ? input.modo : s((ws.preferencias ?? {}).modo_qualidade, 20) as ArtMode) || "premium";
23|  if (srcEngine === "gen" && modoRef !== "layers" && src.images?.[0]) {
24|    const aiRefs = refEntries.filter((e) => e.permite_ia).map((e) => e.urls[0]);
25|    const protectedDesc = refEntries.filter((e) => !e.permite_ia && e.obrigatoria)
26|      .map((e) => e.uso).join("; ");
27|    const instr = [
28|      instruction,
29|      "Mantenha os textos exatos já existentes na arte, exceto quando a instrução pedir mudança neles.",
30|      protectedDesc ? `NÃO altere nem recrie elementos vindos de referências protegidas: ${protectedDesc}` : "",
31|      "Resultado: peça publicitária final revisada — nunca mockup, UI ou template.",
32|    ].filter(Boolean).join(" ");
33|    const renderRef = crypto.randomUUID().slice(0, 10);
34|    const custoUsd: number[] = []; const modelos: string[] = [];
35|    let artUrl: string | null = null;
36|    let quality = 0;
37|    for (let attempt = 1; attempt <= 2; attempt++) {
38|      await report(admin, jobId, 30 + attempt * 25, isVariation ? "Criando a variação" : "Aplicando a edição");
39|      const gen = await editArtImage(artUrl ?? src.images[0], instr, aiRefs.slice(0, 4), modoRef, {
40|        aspect: ASPECT_RATIO[formato] ?? "1:1",
41|        quality: modoRef === "essencial" ? "medium" : "high",
42|        candidates: (await getSetting(`social_img_${modoRef}`, "")).split(",").map((m) => m.trim()).filter(Boolean) || undefined,
43|      });
44|      if (!gen) continue;
45|      if (gen.costUsd != null) custoUsd.push(gen.costUsd);
46|      modelos.push(gen.modelo);
47|      const up = gen.url.startsWith("http") ? gen.url
48|        : await uploadDataUrl(admin, gen.url, `social/${ws.user_id}/gen/${renderRef}ref${attempt}.png`);
49|      if (!up) continue;
50|      artUrl = up;
51|      const rev = await visionDescribe(reviewPrompt(`Edição pedida: ${s(input.prompt, 300)}`), [artUrl], 700);
52|      if (rev) modeloTrail.push(rev.modelo);
53|      const pr = parseReview(rev?.content ?? null);
54|      quality = Math.max(quality, pr?.total ?? 0);
55|      if (pr && pr.critical.length === 0 && pr.total >= 7.5) break;
56|    }
57|    if (!artUrl) throw new Error("A edição generativa não produziu resultado — tente novamente.");
58|    const coresRef = (kit?.cores ?? {}) as Record<string, unknown>;
59|    const spec: ArtSpec = {
60|      v: 1, slides: [{ layers: [{ id: "art0", type: "image", src: artUrl, x: 0, y: 0, w: 100, h: 100, fit: "cover", locked: true, name: "Arte gerada" }] }],
61|      palette: {
62|        bg: s(coresRef.fundo_escuro) || "#171226",
63|        fg: s(coresRef.texto) || "#f6f1ff",
64|        accent: s(coresRef.destaque ?? coresRef.primaria) || "#ffc36b",
65|      },
66|    };
67|    const genMeta = {
68|      engine: "gen" as const, modelo: [...new Set(modelos)].join(","),
69|      custo_usd: custoUsd.length ? +custoUsd.reduce((a, b) => a + b, 0).toFixed(4) : null,
70|      avaliacao: quality || null, modo: modoRef, editado_de: isVariation ? src.id : undefined,
71|    };
```

