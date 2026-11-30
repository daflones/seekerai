# Layered ArtSpec director prompts (Modo A / templates engine)

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## ArtSpec director prompt + user assembly

**`raw/pipeline.ts` lines 1210–1310**

```ts
1|      } else {
2|        slidesCopy.push({
3|          title: s(copy.title, 90), subtitle: s(copy.subtitle, 110),
4|          body: s(copy.body, 220), cta: s(copy.cta, 60),
5|        });
6|      }
7|
8|      // 5 — Art Director → ArtSpec por camadas.
9|      await report(admin, jobId, base + 14, postCount > 1 ? `Post ${pi + 1}: direção de arte` : "Direção de arte");
10|      const cores = (kit?.cores ?? {}) as Record<string, unknown>;
11|      const palette = {
12|        bg: s(cores.fundo_escuro) || "#171226",
13|        fg: s(cores.texto) || "#f6f1ff",
14|        accent: s(cores.destaque ?? cores.primaria) || "#ffc36b",
15|        muted: s(cores.secundaria) || undefined,
16|        surface: s(cores.complementar) || undefined,
17|      };
18|      const fontTitle = s((kit?.fontes as Record<string, unknown> | undefined)?.titulo, 40) || "Montserrat";
19|      const fontBody = s((kit?.fontes as Record<string, unknown> | undefined)?.texto, 40) || "Inter";
20|
21|      const imageList = pool.slice(0, 12).map((p, i) =>
22|        `IMG${i + 1}: ${p.url} — ${p.uso} — pode_alterar_ia: ${p.permite_ia ? "sim" : "não"}`).join("\n");
23|
24|      let spec: ArtSpec | null = null;
25|      let quality = 0;
26|      let reviewNotes: string[] = [];
27|      let genMeta: Record<string, unknown> | null = null;
28|      const maxAttempts = await getSetting("social_max_attempts", 3);
29|      const target = await getSetting("social_quality_target", 8.5);
30|      const renderRef = crypto.randomUUID().slice(0, 10);
31|      let images: string[] = [];
32|
33|      // Motor de geração: modelos de imagem (essencial/premium/avancado)
34|      // são o padrão; "layers" é o modo econômico de templates (explícito).
35|      const modo: ArtMode = (["essencial", "premium", "avancado", "layers"].includes(String(input.modo))
36|        ? input.modo
37|        : (s(prefs.modo_qualidade, 20) as ArtMode)) || "premium";
38|
39|      if (modo !== "layers") {
40|        const gen = await runGenArt({
41|          admin, ws, kit, diag, lead, formato, W, H, slideCount,
42|          slidesCopy, copy, palette, fontTitle, fontBody,
43|          refEntries, refs: (input.refs ?? []).slice(0, maxRefs),
44|          tier: modo, target, maxAttempts,
45|          userId: ws.user_id, renderRef, modeloTrail,
46|        });
47|        spec = gen.spec; images = gen.images; quality = gen.quality;
48|        genMeta = gen.meta; reviewNotes = gen.reviewNotes;
49|      } else for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
50|        const artRes = await chatText({
51|          system: [
52|            "Você é um DIRETOR DE ARTE sênior de publicidade digital. Monte a",
53|            "composição do post como um JSON de camadas editáveis — NÃO como",
54|            "foto de fundo + texto por cima (isso é proibido como solução única).",
55|            "",
56|            `CANVAS: ${W}x${H}px. Coordenadas em % (x,y,w,h).`,
57|            `ESTILO ESCOLHIDO: ${s(copy.estilo_composicao) || "livre"} — variações:`,
58|            ...COMPOSITION_MENU.map((m) => `- ${m}`),
59|            "",
60|            'SAÍDA JSON: {"slides":[{"bg":"#hex|linear-gradient(180deg,#a,#b)",',
61|            ' "layers":[LAYER,...]}]}',
62|            "LAYER:",
63|            ' {"id":"t1","type":"text","x":7,"y":8,"w":60,"role":"title","text":"...",',
64|            '  "font":"Montserrat","size":64,"weight":800,"color":"#hex","align":"left",',
65|            '  "uppercase":true,"letterSpacing":2,"lineHeight":1.1,"rotation":0,"opacity":1}',
66|            ' {"id":"i1","type":"image","x":0,"y":0,"w":100,"h":55,"src":"URL IMGn",',
67|            '  "fit":"cover","radius":24,"shadow":"0 18 40 #00000066"}',
68|            ' {"id":"s1","type":"shape","x":6,"y":70,"w":30,"h":1,"shape":"rect|pill|circle|line",',
69|            '  "fill":"#hex|linear-gradient(...)","radius":12,"opacity":0.9}',
70|            "",
71|            "REGRAS DE DIREÇÃO:",
72|            "- roles de texto: brand|kicker|title|subtitle|body|badge|cta|foot.",
73|            "- Hierarquia clara: um ponto focal, respiro (≥6% de margem).",
74|            `- story/reels: NADA de texto acima de y<14 ou abaixo de y>${isCarousel ? 96 : 82}.`,
75|            "- Fotos NUNCA só de fundo: recorte, emoldure, sobreponha, divida —",
76|            "  use fit cover e radius/sombra para criar planos.",
77|            "- Formas criam estrutura: barras, molduras, círculos, selos pill.",
78|            "- badge/cta ganham fundo próprio (shape pill + texto).",
79|            "- Máx. ~14 camadas/slide. Sem emojis. Textos EXATOS da copy.",
80|            `- Fontes disponíveis: títulos em "${fontTitle}", textos em "${fontBody}".`,
81|            `- Paleta da marca: ${JSON.stringify(palette)} — pode derivar variações.`,
82|            `- Cada um dos ${isCarousel ? slideCount : 1} slide(s) recebe as camadas`,
83|            "  correspondentes à copy de cada slide (ordem igual).",
84|            reviewNotes.length ? `CRÍTICA DA TENTATIVA ANTERIOR — corrija:\n${reviewNotes.join("\n")}` : "",
85|          ].filter(Boolean).join("\n"),
86|          user: [
87|            `MARCA: ${s(ws.nome, 160)}`,
88|            `COPY POR SLIDE: ${JSON.stringify(slidesCopy)}`,
89|            `BADGE/CTA extras: badge=${s(copy.badge, 40) || "—"} cta=${s(copy.cta, 60) || "—"} brand="${s(ws.nome, 80)}"`,
90|            imageList ? `IMAGENS AUTORIZADAS (use SÓ estas URLs em src):\n${imageList}` : "SEM IMAGENS — componha só com tipografia e formas.",
91|            kit ? `DIREÇÃO DE ARTE DO BRAND KIT: ${JSON.stringify(kit.direcao_arte ?? {}).slice(0, 1200)}` : "",
92|          ].filter(Boolean).join("\n"),
93|          maxTokens: 4000,
94|        });
95|        if (artRes) modeloTrail.push(artRes.modelo);
96|        spec = sanitizeSpec(parseJson(artRes?.content));
97|        if (!spec) {
98|          reviewNotes = ["A saída anterior não era um JSON de camadas válido — gere o contrato exato."];
99|          continue;
100|        }
101|        spec.palette = { ...palette, ...spec.palette };
```

## Variation ArtSpec director prompt

**`raw/pipeline.ts` lines 1570–1640**

```ts
1|    bg: s(cores.fundo_escuro) || "#171226",
2|    fg: s(cores.texto) || "#f6f1ff",
3|    accent: s(cores.destaque ?? cores.primaria) || "#ffc36b",
4|    muted: s(cores.secundaria) || undefined,
5|    surface: s(cores.complementar) || undefined,
6|  };
7|  const fontTitle = s((kit?.fontes as Record<string, unknown> | undefined)?.titulo, 40) || "Montserrat";
8|  const fontBody = s((kit?.fontes as Record<string, unknown> | undefined)?.texto, 40) || "Inter";
9|
10|  let spec: ArtSpec | null = null;
11|  let images: string[] = [];
12|  let quality = 0;
13|  let reviewNotes: string[] = [];
14|  const maxAttempts = 2;
15|  const renderRef = crypto.randomUUID().slice(0, 10);
16|
17|  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
18|    await report(admin, jobId, 20 + attempt * 25,
19|      isVariation ? "Criando a variação" : "Aplicando a edição");
20|    const artRes = await chatText({
21|      system: [
22|        "Você é um DIRETOR DE ARTE sênior de publicidade digital. Você recebe",
23|        "um ArtSpec existente (JSON de camadas editáveis) e um pedido de ajuste.",
24|        "Devolva o ArtSpec COMPLETO já ajustado — mesmo contrato de camadas.",
25|        "",
26|        `CANVAS: ${W}x${H}px. Coordenadas em % (x,y,w,h).`,
27|        'SAÍDA JSON: {"slides":[{"bg":"#hex|linear-gradient(180deg,#a,#b)",',
28|        ' "layers":[LAYER,...]}]}',
29|        "LAYER:",
30|        ' {"id":"t1","type":"text","x":7,"y":8,"w":60,"role":"title","text":"...",',
31|        '  "font":"Montserrat","size":64,"weight":800,"color":"#hex","align":"left",',
32|        '  "uppercase":true,"letterSpacing":2,"lineHeight":1.1,"rotation":0,"opacity":1}',
33|        ' {"id":"i1","type":"image","x":0,"y":0,"w":100,"h":55,"src":"URL IMGn",',
34|        '  "fit":"cover","radius":24,"shadow":"0 18 40 #00000066"}',
35|        ' {"id":"s1","type":"shape","x":6,"y":70,"w":30,"h":1,"shape":"rect|pill|circle|line",',
36|        '  "fill":"#hex|linear-gradient(...)","radius":12,"opacity":0.9}',
37|        "",
38|        "REGRAS:",
39|        "- Mantenha os TEXTOS exatamente como estão (a copy não muda), salvo se",
40|        "  o pedido pedir mudança de texto. Só camadas com \"aiEdit\":true podem",
41|        "  ter o texto alterado pela IA.",
42|        "- roles de texto: brand|kicker|title|subtitle|body|badge|cta|foot.",
43|        "- Fotos NUNCA só de fundo; use molduras, recortes, sobreposições.",
44|        "- Máx. ~14 camadas/slide. Sem emojis.",
45|        `- Fontes: títulos em "${fontTitle}", textos em "${fontBody}".`,
46|        `- Paleta da marca: ${JSON.stringify(palette)}.`,
47|        reviewNotes.length ? `CRÍTICA DA TENTATIVA ANTERIOR — corrija:\n${reviewNotes.join("\n")}` : "",
48|      ].filter(Boolean).join("\n"),
49|      user: [
50|        `MARCA: ${s(ws.nome, 160)}`,
51|        `PEDIDO DE AJUSTE: ${instruction}`,
52|        `ESPEC ATUAL:\n${JSON.stringify(oldSpec).slice(0, 9000)}`,
53|        `COPY POR SLIDE (referência dos textos): ${JSON.stringify(slidesCopy).slice(0, 2500)}`,
54|        imageList ? `IMAGENS AUTORIZADAS (use SÓ estas URLs em src):\n${imageList}` : "SEM IMAGENS — componha só com tipografia e formas.",
55|      ].filter(Boolean).join("\n"),
56|      maxTokens: 4000,
57|    });
58|    if (artRes) modeloTrail.push(artRes.modelo);
59|    spec = sanitizeSpec(parseJson(artRes?.content));
60|    if (!spec) {
61|      reviewNotes = ["A saída anterior não era um JSON de camadas válido — gere o contrato exato."];
62|      continue;
63|    }
64|    spec.palette = { ...palette, ...spec.palette };
65|    for (const sl of spec.slides) {
66|      sl.layers = sl.layers.filter((l) => l.type !== "image" || !l.src || allowed.has(l.src));
67|    }
68|    const issues = checkArt(spec, formato);
69|    const missingRefs = missingMandatory(spec, refEntries);
70|    if (issues.length || missingRefs.length) {
71|      reviewNotes = [...issues.slice(0, 8).map((i) => `- ${i.detail}`), ...missingRefs];
```

