# Visual review prompts (reviewer + checkArt)

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## reviewPrompt — senior art director rubric

**`raw/artgen.ts` lines 246–308**

```ts
1|export function reviewPrompt(extra: string): string {
2|  return [
3|    "Você é um diretor de arte sênior e exigente avaliando uma peça",
4|    "publicitária gerada para Instagram. Analise a IMAGEM real (não o prompt).",
5|    extra,
6|    "",
7|    "Dê nota 0–10 por critério:",
8|    RUBRIC,
9|    "",
10|    `FALHAS CRÍTICAS (qualquer uma → reprovar): ${CRITICAL_RULES}.`,
11|    "",
12|    'Responda SOMENTE JSON:',
13|    '{"scores":{"composicao":0,"tipografia":0,"fotografia":0,"brand_kit":0,"profissionalismo":0,"criatividade":0,"comercial":0,"referencias":0},',
14|    '"total":0.0,"critical":["..."],"fixes":["correção ESPECÍFICA e acionável"]}',
15|  ].join("\n");
16|}
17|
18|export function parseReview(content: string | null): ArtReview | null {
19|  if (!content) return null;
20|  try {
21|    const m = content.match(/\{[\s\S]*\}/);
22|    if (!m) return null;
23|    const j = JSON.parse(m[0]) as Record<string, unknown>;
24|    const scores = (j.scores ?? {}) as Record<string, unknown>;
25|    const num = (v: unknown) => typeof v === "number" ? v : 0;
26|    const weighted = num(scores.composicao) * 0.20 + num(scores.tipografia) * 0.15
27|      + num(scores.fotografia) * 0.15 + num(scores.brand_kit) * 0.15
28|      + num(scores.profissionalismo) * 0.15 + num(scores.criatividade) * 0.10
29|      + num(scores.comercial) * 0.05 + num(scores.referencias) * 0.05;
30|    const declared = typeof j.total === "number" ? j.total : null;
31|    // Modelos às vezes devolvem "total" como soma dos critérios (0–80) ou
32|    // escala 0–100 — fora de 0–10, prefere a média ponderada dos scores.
33|    const total = declared != null && declared >= 0 && declared <= 10
34|      ? declared
35|      : Math.min(10, Math.max(0, Object.keys(scores).length ? weighted : (declared ?? 0)));
36|    return {
37|      total,
38|      critical: Array.isArray(j.critical) ? (j.critical as unknown[]).map(String).slice(0, 8) : [],
39|      fixes: Array.isArray(j.fixes) ? (j.fixes as unknown[]).map(String).slice(0, 8) : [],
40|      scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, num(v)])),
41|    };
42|  } catch { return null; }
43|}
44|
45|// ── Ideogram Layerize (opcional — só roda com IDEOGRAM_API_KEY) ──
46|
47|export interface LayerizeText {
48|  text: string;
49|  x: number; y: number; w: number; h: number; // 0-100 % do canvas
50|  size?: number; color?: string; font?: string; weight?: number; align?: string;
51|  role?: string; conf?: number;
52|}
53|
54|export interface LayerizeResult {
55|  baseImageUrl: string | null;  // arte sem os textos
56|  texts: LayerizeText[];
57|}
58|
59|const IDEOGRAM_LAYERIZE_URL = "https://api.ideogram.ai/v2/design/layerize/ideogram-3";
60|
61|/** Separa os textos da arte gerada (base sem texto + blocos tipográficos).
62| * Requer IDEOGRAM_API_KEY; sem chave devolve null — a arte original fica
63| * disponível integralmente. */
```

## Layered-path review vision prompt + scoring

**`raw/pipeline.ts` lines 1330–1360**

```ts
1|        if (!images.length) {
2|          reviewNotes = [...reviewNotes, "O render falhou — simplifique a composição."];
3|          spec = null;
4|          continue;
5|        }
6|        if (attempt >= maxAttempts) break;
7|        const rev = await visionDescribe(
8|          [
9|            "Você é um diretor de arte sênior avaliando um post de social media.",
10|            `Marca: ${s(ws.nome, 120)}. Paleta esperada: ${JSON.stringify(palette)}.`,
11|            "Avalie a arte renderizada (NÃO a descrição): composição, hierarquia,",
12|            "legibilidade, contraste, harmonia de cores, aparência profissional,",
13|            "aderência à marca, criatividade. JSON puro:",
14|            '{"total":0-10,"issues":["problema específico"],"fixes":["correção acionável"]}',
15|            "Seja exigente — nota 9+ só para peça de agência.",
16|          ].join("\n"),
17|          [images[0]], 500,
18|        );
19|        if (rev) modeloTrail.push(rev.modelo);
20|        const score = parseJson<{ total?: number; issues?: string[]; fixes?: string[] }>(rev?.content);
21|        quality = typeof score?.total === "number" ? Math.min(10, Math.max(0, score.total)) : 0;
22|        if (quality >= target && !issues.length) break;
23|        reviewNotes = [
24|          ...(score?.issues ?? []).slice(0, 6).map((i) => `- problema: ${s(i, 160)}`),
25|          ...(score?.fixes ?? []).slice(0, 6).map((f) => `- correção: ${s(f, 160)}`),
26|          ...(issues.length ? [`- checagem: ${issues.slice(0, 4).map((i) => i.detail).join("; ")}`] : []),
27|        ];
28|      }
29|
30|      if (!spec) {
31|        // O motor generativo nunca cai silenciosamente no motor antigo.
```

## Variation-path review prompt

**`raw/pipeline.ts` lines 1650–1675**

```ts
1|      continue;
2|    }
3|    if (attempt >= maxAttempts) break;
4|    const rev = await visionDescribe(
5|      [
6|        "Você é um diretor de arte sênior avaliando um post de social media.",
7|        `Marca: ${s(ws.nome, 120)}. Pedido de ajuste: ${instruction}.`,
8|        "Avalie a arte renderizada: atendeu ao pedido? composição, hierarquia,",
9|        "legibilidade, contraste, aderência à marca. JSON puro:",
10|        '{"total":0-10,"issues":["problema específico"],"fixes":["correção acionável"]}',
11|      ].join("\n"),
12|      [images[0]], 500,
13|    );
14|    if (rev) modeloTrail.push(rev.modelo);
15|    const score = parseJson<{ total?: number; issues?: string[]; fixes?: string[] }>(rev?.content);
16|    quality = typeof score?.total === "number" ? Math.min(10, Math.max(0, score.total)) : 0;
17|    if (quality >= 8 && !issues.length) break;
18|    reviewNotes = [
19|      ...(score?.issues ?? []).slice(0, 6).map((i) => `- problema: ${s(i, 160)}`),
20|      ...(score?.fixes ?? []).slice(0, 6).map((f) => `- correção: ${s(f, 160)}`),
21|      ...(issues.length ? [`- checagem: ${issues.slice(0, 4).map((i) => i.detail).join("; ")}`] : []),
22|    ];
23|  }
24|  if (!spec || !images.length) throw new Error("A edição não saiu — tente novamente.");
25|
26|  await report(admin, jobId, 90, "Salvando a arte");
```

