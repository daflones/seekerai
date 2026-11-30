# Copywriter prompts (post copy, carousel narrative, plan caption regen)

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## Post copy prompt + sample-art gen+review

**`raw/pipeline.ts` lines 1000–1064**

```ts
1|  tempoMs: number; costUsd: number | null;
2|  url: string | null;
3|  review: { total: number; scores: Record<string, number>; critical: string[] } | null;
4|  erro?: string;
5|}
6|
7|/** Mesma infra do motor (copy → AD → gen → review) porém gerando UMA arte
8| * por modelo candidato com o mesmo briefing — base do Laboratório de IA
9| * do painel administrativo. Não insere posts nem cobra créditos do usuário. */
10|export async function runArtLab(params: {
11|  admin: Admin; ws: WorkspaceRow; kit: Record<string, unknown> | null;
12|  diag: Record<string, unknown> | null; lead: Record<string, unknown> | null;
13|  formato: string; modelos: string[]; prompt?: string;
14|  refImages?: string[]; textos?: { title?: string; subtitle?: string; body?: string; cta?: string };
15|}): Promise<{ copy: Record<string, unknown>; briefing: AdBriefing | null; resultados: LabResult[] }> {
16|  const { admin, ws, kit, diag, lead, formato, modelos, prompt, refImages, textos } = params;
17|  const aspect = ASPECT_TXT[formato] ?? ASPECT_TXT.feed;
18|  const ratio = ASPECT_RATIO[formato] ?? "1:1";
19|
20|  // Copy única compartilhada por todos os modelos da bateria.
21|  const copyRes = await chatText({
22|    system: [
23|      "Você é copywriter sênior. Escreva a copy de UM post publicitário real",
24|      "para a marca — textos destinados ao cliente final, pt-BR, sem emojis",
25|      "na arte, sem inventar ofertas/preços/urgências e sem usar as palavras",
26|      "'amostra', 'exemplo' ou 'teste'. JSON puro:",
27|      '{"title":"até ~60 chars","subtitle":"até ~80 (opcional)","body":"até ~140 (opcional)","cta":"curto"}',
28|    ].join("\n"),
29|    user: `MARCA: ${s(ws.nome, 160)}${lead?.categoria ? ` — ${s(lead.categoria, 80)}` : ""}` +
30|      (diag ? `\nNICHO: ${s(diag.nicho, 120)} PÚBLICO: ${s(diag.publico_alvo, 200)}` : "") +
31|      (prompt ? `\nBRIEFING: ${s(prompt, 600)}` : ""),
32|    maxTokens: 900, prefer: "groq",
33|  });
34|  const copy = parseJson<Record<string, unknown>>(copyRes?.content) ?? {};
35|  const slidesCopy = [{
36|    title: s(textos?.title ?? copy.title, 90) || s(ws.nome, 60),
37|    subtitle: s(textos?.subtitle ?? copy.subtitle, 110),
38|    body: s(textos?.body ?? copy.body, 220), cta: s(textos?.cta ?? copy.cta, 60),
39|  }];
40|
41|  const refDescs = (refImages ?? []).map((u, i) => `REF${i + 1}: fotografia da marca — usar como referência de produto/estilo`);
42|  const { ad } = await callArtDirector({
43|    ws, lead, diag, kit, aspect, composite: false, protectedIdx: [],
44|    copy, slidesCopy, refDescs,
45|  });
46|
47|  const resultados: LabResult[] = [];
48|  for (const modelo of modelos.slice(0, 6)) {
49|    const t0 = Date.now();
50|    const provedor = modelo.split("/")[0] ?? modelo;
51|    try {
52|      const gen = await genArtImage([
53|        ad?.briefing ?? prompt ?? `Peça publicitária premium para ${s(ws.nome, 80)}.`,
54|        `CANVAS: ${aspect}.`,
55|        `Textos (exatos): ${JSON.stringify(slidesCopy[0])}`,
56|        "Peça publicitária final — nunca mockup, UI ou template. Ortografia perfeita em pt-BR.",
57|      ].join("\n"), (refImages ?? []).slice(0, 6), "premium",
58|        { aspect: ratio, quality: "high", candidates: [modelo] });
59|      const tempoMs = Date.now() - t0;
60|      if (!gen) { resultados.push({ modelo, provedor, tempoMs, costUsd: null, url: null, review: null, erro: "sem imagem" }); continue; }
61|      let url = gen.url;
62|      if (url.startsWith("data:")) {
63|        url = (await uploadDataUrl(admin, url, `social/lab/${ws.id}/${Date.now()}-${modelo.replaceAll("/", "_")}.png`)) ?? url;
64|      }
65|      const rev = await visionDescribe(reviewPrompt(`Textos que DEVEM constar: ${JSON.stringify(slidesCopy)}.`), [url], 700);
```

## Post copy (job path) + carousel narrative prompt

**`raw/pipeline.ts` lines 1145–1200**

```ts
1|      const copyRes = await chatText({
2|        system: [
3|          "Você é estrategista de conteúdo e copywriter sênior de social media.",
4|          "Escreva a estratégia e a copy de UM post para esta marca. JSON puro:",
5|          "{",
6|          ' "objetivo": "o que o post deve alcançar",',
7|          ' "conceito": "conceito criativo em 1 frase",',
8|          ' "title": "frase principal — forte, até ~60 chars",',
9|          ' "subtitle": "apoio curto até ~80 chars (pode omitir)",',
10|          ' "body": "1-2 frases até ~140 chars (pode omitir)",',
11|          ' "badge": "selo curto opcional", "cta": "chamada curta",',
12|          ' "caption": "legenda completa pro Instagram",',
13|          ' "hashtags": "#tag #tag (6-10)",',
14|          ' "roteiro": "roteiro criativo — o que acontece na peça",',
15|          ' "estilo_composicao": "um de: editorial, minimalista, tipografico,',
16|          '   produto, assimetrico, split, colagem, comercial"',
17|          "}",
18|          "Copy em pt-BR, natural, sem emojis na arte (na legenda só se o tom",
19|          "permitir). NÃO invente preços, descontos, datas, urgências ou",
20|          "produtos. Os textos da arte falam com o CLIENTE FINAL da marca —",
21|          "jamais use as palavras 'amostra', 'exemplo', 'teste' ou 'demo'.",
22|        ].join("\n"),
23|        user: [
24|          `MARCA: ${s(ws.nome, 160)}`,
25|          kit ? `BRAND KIT: ${JSON.stringify(kit).slice(0, 4000)}` : "",
26|          diag ? `DIAGNÓSTICO (resumo): ${JSON.stringify({ posicionamento_recomendado: diag.posicionamento_recomendado, publico_alvo: diag.publico_alvo, nicho: diag.nicho }).slice(0, 1500)}` : "",
27|          `TIPO DO POST: ${tipoPost}`,
28|          `FORMATO: ${formato}${isCarousel ? ` — carrossel de ${slideCount} slides` : ""}`,
29|          input.prompt ? `BRIEFING DO USUÁRIO: ${s(input.prompt, 800)}` : "",
30|          recentes.length ? `JÁ PUBLICADO (não repita tema/ângulo): ${recentes.join(" | ")}` : "",
31|          Object.keys(prefs).length ? `PREFERÊNCIAS APRENDIDAS: ${JSON.stringify(prefs).slice(0, 800)}` : "",
32|        ].filter(Boolean).join("\n"),
33|        maxTokens: 2200,
34|        model: (await getSetting("social_modelo_copy", "")) || undefined,
35|      });
36|      const copy = parseJson<Record<string, unknown>>(copyRes?.content);
37|      if (copyRes) modeloTrail.push(copyRes.modelo);
38|      if (!copy?.title && !copy?.body) throw new Error("A copy não saiu — tente novamente.");
39|
40|      // Para carrossel: copy por slide.
41|      const slidesCopy: { title?: string; subtitle?: string; body?: string; cta?: string }[] = [];
42|      if (isCarousel) {
43|        await report(admin, jobId, base + 8, `Post ${pi + 1}: narrativa do carrossel`);
44|        const carRes = await chatText({
45|          system: [
46|            `Distribua a narrativa do post abaixo em ${slideCount} slides de carrossel:`,
47|            "capa (gancho) → desenvolvimento → benefício/informação → CTA final.",
48|            'JSON: {"slides":[{"title":"...","subtitle":"...","body":"...","cta":"..."}]}',
49|            "Cada slide tem POUCO texto — o título carrega a atenção.",
50|          ].join("\n"),
51|          user: `COPY APROVADA: ${copyPromptBlock(copy as never)}`,
52|          maxTokens: 1600,
53|        });
54|        const car = parseJson<{ slides?: unknown[] }>(carRes?.content);
55|        if (carRes) modeloTrail.push(carRes.modelo);
56|        for (const it of Array.isArray(car?.slides) ? car.slides : []) {
```

## regenPlanItemCaption prompt

**`raw/pipeline.ts` lines 1855–1887**

```ts
1|    .eq("id", itemId).eq("user_id", userId).maybeSingle();
2|  if (!item) return { ok: false, error: "Item não encontrado." };
3|  const ctx = await loadContext(admin, String(item.workspace_id), userId);
4|  if (!ctx) return { ok: false, error: "Espaço de trabalho não encontrado." };
5|  const { workspace: ws, kit } = ctx;
6|  const res = await chatText({
7|    system: [
8|      "Você é um copywriter sênior de social media para o nicho da marca.",
9|      "Reescreva a LEGENDA do post abaixo (a anterior não agradou) — nova",
10|      "abordagem, gancho diferente, CTA claro. JSON puro:",
11|      '{"caption":"legenda completa com emojis moderados","hashtags":"#tag #tag (8-14)"}',
12|      "Sem inventar promoções/datas comerciais — só o que o tema suporta.",
13|    ].join("\n"),
14|    user: [
15|      `MARCA: ${s(ws.nome, 160)}`,
16|      kit ? `BRAND KIT: ${JSON.stringify(kit).slice(0, 2500)}` : "",
17|      `TEMA: ${s(item.tema, 300)}`,
18|      item.objetivo ? `OBJETIVO: ${s(item.objetivo, 200)}` : "",
19|      item.copy ? `TEXTOS DA ARTE: ${JSON.stringify(item.copy).slice(0, 500)}` : "",
20|      `LEGENDA ANTERIOR (rejeitada): ${s(item.caption, 600)}`,
21|    ].filter(Boolean).join("\n"),
22|    maxTokens: 900,
23|  });
24|  const it = parseJson<{ caption?: string; hashtags?: string }>(res?.content);
25|  if (!it?.caption) return { ok: false, error: "A nova legenda não saiu — tente novamente." };
26|  const { error } = await admin.from("social_plan_items").update({
27|    caption: s(it.caption, 4000),
28|    hashtags: s(it.hashtags, 1000) || null,
29|  }).eq("id", itemId).eq("user_id", userId);
30|  return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true };
31|}
32|
33|export { generateImage as generateAssetImage };
```

