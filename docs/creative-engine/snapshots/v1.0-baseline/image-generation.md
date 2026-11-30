# Generative image pipeline (runGenArt) — prompts, review loop, refinement

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## Prompt assembly, reviewExtra, negative prompt wiring

**`raw/pipeline.ts` lines 705–760**

```ts
1|  const aspect = ASPECT_TXT[formato] ?? ASPECT_TXT.feed;
2|  const ratio = ASPECT_RATIO[formato] ?? "1:1";
3|  const imgQuality = tier === "essencial" ? "medium" as const : "high" as const;
4|  const custoUsd: number[] = [];
5|  const modelos: string[] = [];
6|
7|  // Catálogo de modelos por tier — override via app_settings
8|  // (social_img_essencial|premium|avancado = lista separada por vírgula).
9|  const tierOverride = await getSetting(`social_img_${tier}`, "");
10|  const candidates = tierOverride
11|    ? tierOverride.split(",").map((m) => m.trim()).filter(Boolean)
12|    : undefined;
13|
14|  // Separa referências: protegidas (aparecem sem alteração → composite)
15|  // vs. liberadas/estéticas (entram como entrada do modelo de imagem).
16|  const protectedIdx: number[] = [];
17|  const aiRefUrls: string[] = [];
18|  const refDescs: string[] = [];
19|  refEntries.forEach((e, i) => {
20|    const r = refs[i] ?? {};
21|    const fin = String(r.finalidade ?? "decidir");
22|    const protected_ = r.permiteIA !== true && (e.obrigatoria || FINALIDADES_PROTEGIDAS.has(fin));
23|    if (protected_) protectedIdx.push(i);
24|    else if (r.permiteIA === true || FINALIDADES_ESTETICAS.has(fin)) aiRefUrls.push(e.urls[0]);
25|    refDescs.push(`REF${i + 1}: ${e.uso}`);
26|  });
27|  const composite = protectedIdx.length > 0;
28|
29|  // ── Direção de arte ──
30|  const { ad, modelo: adModelo } = await callArtDirector({
31|    ws, lead, diag, kit, aspect, composite, protectedIdx,
32|    copy, slidesCopy, refDescs,
33|  });
34|  if (adModelo) modeloTrail.push(adModelo);
35|  if (!ad?.briefing) throw new Error("A direção de arte não saiu — tente novamente.");
36|
37|  const textosBlock = slidesCopy
38|    .map((sl, i) => `slide ${i + 1}: ${JSON.stringify(sl)}`)
39|    .join("\n");
40|  const globalNeg = await getSetting("social_negative_prompt", "");
41|  const reviewPromptExtra = await getSetting("social_review_prompt_extra", "");
42|  const reviewModel = (await getSetting("social_modelo_review", "")) || undefined;
43|  const editModel = (await getSetting("social_modelo_edicao", "")) || undefined;
44|  const editCandidates = editModel
45|    ? [editModel, ...(candidates ?? IMG_TIERS[tier === "layers" ? "essencial" : tier])] : candidates;
46|  const reviewExtra = [
47|    `Textos que DEVEM constar: ${JSON.stringify(slidesCopy)}.`,
48|    `Referências obrigatórias (devem aparecer): ${refEntries.map((e, i) => e.obrigatoria ? `REF${i + 1}` : null).filter(Boolean).join(",") || "nenhuma"}.`,
49|    ad.negativos ? `Não pode conter: ${ad.negativos}` : "",
50|    globalNeg ? `Proibido em qualquer arte: ${globalNeg}.` : "",
51|    reviewPromptExtra,
52|  ].filter(Boolean).join(" ");
53|
54|  async function uploadGen(data: string, tag: string): Promise<string | null> {
55|    if (data.startsWith("http")) return data;
56|    return uploadDataUrl(admin, data, `social/${userId}/gen/${renderRef}${tag}.png`);
```

## Per-slide gen loop: prompt → genArtImage → review → editArtImage

**`raw/pipeline.ts` lines 768–870**

```ts
1|  for (let si = 0; si < slideCount; si++) {
2|    const slCopy = slidesCopy[si] ?? {};
3|    const slTexts = slideCount > 1
4|      ? `Textos DESTE slide (slide ${si + 1}/${slideCount}, exatos): ${JSON.stringify(slCopy)}`
5|      : `Textos (exatos): ${JSON.stringify(slCopy)}`;
6|
7|    let artUrl: string | null = null;
8|    let bestUrl: string | null = null;
9|    let bestScore = -1;
10|    let fixes: string[] = [];
11|    const genDiag: string[] = [];
12|    const genUnavailable = () => {
13|      const credit = genDiag.find((d) => /credits|balance|insufficient/i.test(d));
14|      if (credit) {
15|        return new Error(`Saldo insuficiente no provedor de imagem — recarregue os créditos do OpenRouter. (${s(credit, 150)})`);
16|      }
17|      const why = genDiag[0] ? ` (${s(genDiag[0], 150)})` : "";
18|      return new Error(`Geração de imagem indisponível no momento — tente novamente.${why}`);
19|    };
20|
21|    for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
22|      if (composite) {
23|        // MODO B — arte de fundo SEM texto e SEM foto protegida.
24|        const bgPrompt = [
25|          ad.briefing_fundo || ad.briefing,
26|          `CANVAS: ${aspect}.`,
27|          "NÃO inclua nenhum texto, letra, tipografia, número ou logotipo.",
28|          `Zona limpa obrigatória para a foto: ${JSON.stringify(ad.zonas ?? [{ x: 55, y: 18, w: 34, h: 62 }])} —`,
29|          "mantenha essa área visualmente calma (fundo suave, sem elementos).",
30|          ad.negativos ? `Não pode conter: ${ad.negativos}.` : "",
31|          globalNeg ? `Proibido: ${globalNeg}.` : "",
32|          fixes.length ? `CORREÇÕES da versão anterior: ${fixes.join("; ")}` : "",
33|        ].filter(Boolean).join("\n");
34|        const gen = await genArtImage(bgPrompt, aiRefUrls.slice(0, 4), tier,
35|          { aspect: ratio, quality: imgQuality, candidates }, genDiag);
36|        if (!gen) {
37|          if (attempt >= maxAttempts) throw genUnavailable();
38|          continue;
39|        }
40|        if (gen.costUsd != null) custoUsd.push(gen.costUsd);
41|        modelos.push(gen.modelo);
42|        const up = await uploadGen(gen.url, `-s${si}bg${attempt}`);
43|        if (!up) continue;
44|        artUrl = up;
45|      } else {
46|        // MODO A — arte publicitária completa gerada pelo modelo.
47|        // "avancado" gera candidatas alternativas nas 2 primeiras
48|        // tentativas e depois refina a melhor avaliada.
49|        const genFresh = attempt === 1 || (tier === "avancado" && attempt === 2);
50|        const prompt = [
51|          ad.briefing,
52|          `CANVAS: ${aspect}.`,
53|          slTexts,
54|          slideCount > 1 ? `Este é o slide ${si + 1} de um carrossel coeso — mantenha a mesma linguagem visual.` : "",
55|          "Requisitos finais: peça publicitária final (nunca mockup/UI/template);",
56|          "tipografia integrada à composição com hierarquia clara; ortografia",
57|          "perfeita em pt-BR; margens seguras (nada encostado na borda).",
58|          ad.negativos ? `Não pode conter: ${ad.negativos}.` : "",
59|          globalNeg ? `Proibido: ${globalNeg}.` : "",
60|          genFresh && attempt > 1
61|            ? "Variação obrigatória: proponha uma composição visual ALTERNATIVA para o mesmo conceito — layout, enquadramento ou direção fotográfica diferentes."
62|            : "",
63|          fixes.length && !genFresh ? `CORREÇÕES OBRIGATÓRIAS desta versão: ${fixes.join("; ")}` : "",
64|        ].filter(Boolean).join("\n");
65|        const gen = !genFresh && artUrl
66|          ? await editArtImage(bestUrl ?? artUrl, fixes.join("; "), aiRefUrls.slice(0, 4), tier,
67|            { aspect: ratio, quality: imgQuality, candidates: editCandidates }, genDiag)
68|          : await genArtImage(prompt, aiRefUrls.slice(0, 4), tier,
69|            { aspect: ratio, quality: imgQuality, candidates }, genDiag);
70|        if (!gen) {
71|          if (attempt >= maxAttempts && !artUrl) {
72|            throw genUnavailable();
73|          }
74|          break;
75|        }
76|        if (gen.costUsd != null) custoUsd.push(gen.costUsd);
77|        modelos.push(gen.modelo);
78|        const up = await uploadGen(gen.url, `-s${si}a${attempt}`);
79|        if (up) artUrl = up;
80|      }
81|
82|      if (!artUrl) continue;
83|      // Revisão multimodal na imagem efetivamente gerada.
84|      const rev = await visionDescribe(reviewPrompt(reviewExtra), [artUrl], 700, reviewModel);
85|      if (rev) modeloTrail.push(rev.modelo);
86|      const parsed = parseReview(rev?.content ?? null);
87|      if (!parsed) { if (!bestUrl) bestUrl = artUrl; bestScore = Math.max(bestScore, 0); break; }
88|      const reprovado = parsed.critical.length > 0;
89|      if (parsed.total > bestScore) {
90|        bestScore = parsed.total;
91|        bestUrl = artUrl;
92|        if (!composite) images[si] = artUrl;
93|      }
94|      fixes = [...parsed.critical.map((c) => `FALHA CRÍTICA: ${s(c, 140)}`),
95|        ...parsed.fixes.map((f) => s(f, 140))].slice(0, 8);
96|      bestReviewNotes = fixes;
97|      if (!reprovado && parsed.total >= target) break;
98|    }
99|
100|    if (!artUrl) throw genUnavailable();
101|    artUrl = bestUrl ?? artUrl;
102|    if (!composite) images[si] = artUrl;
103|    quality = Math.max(quality, bestScore);
```

## Composite (Modo B) path + spec wrap + meta

**`raw/pipeline.ts` lines 880–945**

```ts
1|        const byRef = typeof z.ref === "number" && protectedIdx.includes(z.ref - 1)
2|          ? z.ref - 1 : protectedIdx[zi];
3|        const entry = byRef != null ? refEntries[byRef] : undefined;
4|        if (!entry) return;
5|        const isLogo = /logo/i.test(entry.uso);
6|        layers.push({
7|          id: `p${zi}`, type: "image", src: entry.urls[0],
8|          x: z.x ?? 55, y: z.y ?? 18, w: z.w ?? 34, h: z.h ?? 62,
9|          fit: z.fit === "contain" || isLogo ? "contain" : "cover",
10|          radius: isLogo ? 0 : z.radius ?? 20,
11|          rotation: isLogo ? undefined : (z.rotation ? Math.max(-8, Math.min(8, z.rotation)) : undefined),
12|          borderColor: z.border, borderWidth: z.borderWidth ?? (z.border ? 6 : 0),
13|          shadow: z.shadow === false || isLogo ? undefined : "0 18 40 #00000066",
14|        });
15|      });
16|      // Se a AD não definiu zonas, coloca a 1ª foto protegida à direita.
17|      if (!ad.zonas?.length && protectedIdx.length) {
18|        layers.push({
19|          id: "p0", type: "image", src: refEntries[protectedIdx[0]].urls[0],
20|          x: 55, y: 18, w: 34, h: 62, fit: "cover", radius: 20,
21|          shadow: "0 18 40 #00000066",
22|        });
23|      }
24|      const roleText: Record<string, string> = {
25|        title: slCopy.title ?? "", subtitle: slCopy.subtitle ?? "",
26|        body: slCopy.body ?? "", cta: slCopy.cta ?? "",
27|        kicker: s(copy.badge, 40), brand: s(ws.nome, 60),
28|      };
29|      for (const t of (ad.textos ?? [])) {
30|        const txt = roleText[String(t.role ?? "")] ?? "";
31|        if (!txt.trim()) continue;
32|        layers.push({
33|          id: `t${t.role ?? layers.length}`, type: "text", role: (t.role ?? "body") as ArtLayer["role"],
34|          text: txt, x: t.x ?? 7, y: t.y ?? 10, w: t.w ?? 50,
35|          size: t.size ?? 40, weight: t.weight ?? 700,
36|          color: t.color ?? palette.fg, align: (t.align as ArtLayer["align"]) ?? "left",
37|          uppercase: t.uppercase, font: t.role === "title" ? fontTitle : fontBody,
38|        });
39|        if (t.pill) layers[layers.length - 1].shadow = "0 6 18 #00000055";
40|      }
41|      slideLayers.push(layers);
42|      // Render da composição → revisa o PNG montado.
43|      const spec: ArtSpec = { v: 1, slides: [{ layers }], palette };
44|      const rr = await renderSlidePng(admin, spec, si, W, H, userId, `${renderRef}cs${si}`);
45|      if (rr) images[si] = rr.url;
46|    }
47|  }
48|
49|  if (composite) {
50|    const spec: ArtSpec = { v: 1, slides: slideLayers.map((layers) => ({ layers })), palette };
51|    // O AD pode posicionar textos colidindo — checkArt registra nos issues
52|    // do post (a nota visual da revisão já penaliza; isso deixa rastreável).
53|    const compIssues = checkArt(spec, formato);
54|    if (compIssues.length) {
55|      bestReviewNotes = [...bestReviewNotes, ...compIssues.slice(0, 6).map((i) => `layout: ${i.detail}`)];
56|    }
57|    return {
58|      spec, images, quality,
59|      reviewNotes: bestReviewNotes,
60|      meta: {
61|        engine: "composite", modelo: [...new Set(modelos)].join(","),
62|        custo_usd: custoUsd.length ? +custoUsd.reduce((a, b) => a + b, 0).toFixed(4) : null,
63|        avaliacao: quality || null, modo: tier,
64|      },
65|    };
66|  }
```

## Result/meta assembly

**`raw/pipeline.ts` lines 950–995**

```ts
1|  const ideogramKey = await getSecret("IDEOGRAM_API_KEY");
2|  for (let si = 0; si < images.length; si++) {
3|    const url = images[si];
4|    const layers: ArtLayer[] = [];
5|    if (ideogramKey && url) {
6|      const data = await photoToDataUrl(url);
7|      const m = data?.match(/^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i);
8|      if (m) {
9|        const lz = await layerizeArt(Buffer.from(m[2], "base64"), m[1]);
10|        if (lz?.baseImageUrl || lz?.texts.length) {
11|          layerized = true;
12|          let baseUrl = lz.baseImageUrl ?? url;
13|          if (baseUrl.startsWith("data:")) {
14|            baseUrl = (await uploadDataUrl(admin, baseUrl, `social/${userId}/gen/${renderRef}s${si}-base.png`)) ?? url;
15|          }
16|          layers.push({ id: "art0", type: "image", src: baseUrl, x: 0, y: 0, w: 100, h: 100, fit: "cover" });
17|          for (const [ti, lt] of lz.texts.entries()) {
18|            layers.push({
19|              id: `lt${ti}`, type: "text", role: "body", text: lt.text,
20|              x: lt.x, y: lt.y, w: Math.min(95, lt.w),
21|              size: lt.size ? Math.max(10, lt.size * (W / 1080)) : 32,
22|              weight: lt.weight ?? 600, color: lt.color ?? palette.fg,
23|              align: (lt.align as ArtLayer["align"]) ?? "left",
24|            });
25|          }
26|        }
27|      }
28|    }
29|    if (!layers.length) {
30|      layers.push({ id: "art0", type: "image", src: url, x: 0, y: 0, w: 100, h: 100, fit: "cover", locked: true, name: "Arte gerada" });
31|    }
32|    spec.slides.push({ layers });
33|  }
34|
35|  return {
36|    spec, images, quality,
37|    reviewNotes: bestReviewNotes,
38|    meta: {
39|      engine: "gen", layerized,
40|      modelo: [...new Set(modelos)].join(","),
41|      custo_usd: custoUsd.length ? +custoUsd.reduce((a, b) => a + b, 0).toFixed(4) : null,
42|      avaliacao: quality || null, modo: tier,
43|    },
44|  };
45|}
46|
```

