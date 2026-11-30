# Art Director briefing prompt (callArtDirector) + composite/gen modes

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## COMPOSITION_MENU

**`raw/pipeline.ts` lines 547–556**

```ts
1|const COMPOSITION_MENU = [
2|  "editorial (molduras, margens generosas, hierarquia de revista)",
3|  "minimalista (uma ideia, muito espaço negativo)",
4|  "tipográfico (a letra é o elemento principal, imagem de apoio ou nenhuma)",
5|  "produto em destaque (foto recortada/emoldurada sobre fundo de marca)",
6|  "assimétrico (blocos desalinhados, dinamismo)",
7|  "split (canvas dividido foto/texto)",
8|  "colagem (várias imagens em molduras)",
9|  "comercial premium (hierarquia clara, CTA forte, selo contido)",
10|];
```

## ASPECT_TXT / ASPECT_RATIO / protected & aesthetic finalidades

**`raw/pipeline.ts` lines 581–594**

```ts
1|const ASPECT_TXT: Record<string, string> = {
2|  feed: "1080×1080 px, proporção 1:1 quadrada",
3|  portrait: "1080×1350 px, proporção 4:5 vertical",
4|  story: "1080×1920 px, proporção 9:16 vertical (stories)",
5|  reels_cover: "1080×1920 px, proporção 9:16 vertical (capa de reels)",
6|  carousel: "1080×1080 px, proporção 1:1 quadrada",
7|};
8|
9|const ASPECT_RATIO: Record<string, string> = {
10|  feed: "1:1", portrait: "4:5", story: "9:16", reels_cover: "9:16", carousel: "1:1",
11|};
12|
13|const FINALIDADES_PROTEGIDAS = new Set(["produto", "pessoa", "estabelecimento", "logo", "obrigatoria"]);
14|const FINALIDADES_ESTETICAS = new Set(["estetica", "composicao", "iluminacao", "identidade"]);
```

## callArtDirector — system + user prompt

**`raw/pipeline.ts` lines 608–684**

```ts
1|/** Diretor de arte — transforma contexto de marca+copy em briefing
2| * estruturado para o modelo de imagem. Usado pelo pipeline e pelo
3| * laboratório de comparação do admin. */
4|async function callArtDirector(params: {
5|  ws: WorkspaceRow; lead: Record<string, unknown> | null;
6|  diag: Record<string, unknown> | null; kit: Record<string, unknown> | null;
7|  aspect: string; composite: boolean; protectedIdx: number[];
8|  copy: Record<string, unknown>;
9|  slidesCopy: { title?: string; subtitle?: string; body?: string; cta?: string }[];
10|  refDescs: string[];
11|}): Promise<{ ad: AdBriefing | null; modelo: string | null }> {
12|  const { ws, lead, diag, kit, aspect, composite, protectedIdx,
13|    copy, slidesCopy, refDescs } = params;
14|  const slideCount = slidesCopy.length;
15|  const adRes = await chatText({
16|    system: [
17|      "Você é o DIRETOR DE ARTE de uma agência de publicidade premiada.",
18|      "Escreva o BRIEFING VISUAL completo que será enviado a um modelo de",
19|      "geração de imagem de última geração. O briefing deve ler como uma",
20|      "direção de arte real: conceito, mensagem, estilo gráfico, direção",
21|      "fotográfica, composição, ponto focal, hierarquia tipográfica,",
22|      "tratamento de imagem, iluminação, perspectiva, profundidade, uso do",
23|      "logo, aplicação da paleta, texturas, elementos decorativos,",
24|      "espaçamento e margens de segurança. NADA genérico — cada escolha",
25|      "deve sair da marca e do objetivo.",
26|      "",
27|      'Responda SOMENTE JSON:',
28|      '{"conceito":"...","estilo":"...",',
29|      '"briefing":"prompt COMPLETO em português para gerar a arte final (com os textos)",',
30|      '"briefing_fundo":"(só se composite) prompt para arte SEM nenhum texto/letra e SEM as fotos protegidas, deixando a zona reservada limpa e harmonizada",',
31|      '"zonas":[{"ref":0,"x":55,"y":18,"w":34,"h":62,"radius":24,"rotation":0,',
32|      '  "fit":"cover","border":"#hex","borderWidth":0,"shadow":true}],',
33|      '"textos":[{"role":"title","x":7,"y":8,"w":55,"align":"left","size":72,"weight":800,"color":"#hex","uppercase":true},',
34|      '           {"role":"subtitle","x":7,"y":24,"w":48,"size":34,"weight":600,"color":"#hex"},',
35|      '           {"role":"body","x":7,"y":70,"w":44,"size":24,"color":"#hex"},',
36|      '           {"role":"cta","x":7,"y":84,"w":30,"size":26,"weight":700,"color":"#hex","pill":true}],',
37|      '"ponto_focal":"...","negativos":"o que NÃO pode aparecer"}',
38|      "",
39|      `CANVAS: ${aspect}.`,
40|      composite
41|        ? `MODO: composite — as REFs ${protectedIdx.map((i) => i + 1).join(",")} NÃO podem ser`
42|        + " alteradas: a arte de fundo é gerada sem elas e a foto entra por"
43|        + " cima na zona que você definir (x,y,w,h em %). Descreva a zona"
44|        + " no briefing_fundo ('à direita, terço inferior limpo para foto')."
45|        + " briefing_fundo PEDE ZERO TEXTO — tipos vêm de 'textos'."
46|        + " Capriche na zona: logo → fit 'contain' sem radius/sombra pesada;"
47|        + " foto → fit 'cover', radius generoso, shadow, rotation até ±6°"
48|        + " para quebrar a rigidez; molduras orgânicas (circle/pill) são bem-vindas."
49|        : "MODO: gen — o briefing gera a arte COMPLETA incluindo os textos exatos.",
50|      "Regras do briefing: peça publicitária REAL (não mockup, não UI,",
51|      "não tela de app); fotografia protagonista; tipografia com hierarquia;",
52|      "espaço negativo intencional; nada de caixas/selos/botões genéricos.",
53|      composite
54|        ? "As 'zonas' posicionam as fotos protegidas e os 'textos' compõem a tipografia."
55|        : "NÃO descreva coordenadas, percentuais, caixas ou molduras no briefing —",
56|      composite ? ""
57|        : "dê só direção criativa (conceito, atmosfera, hierarquia, estilo) e",
58|      composite ? ""
59|        : "deixe o modelo de imagem tomar as decisões de composição.",
60|      "VERACIDADE COMERCIAL: proibido inventar 'amostra do dia', 'oferta',",
61|      "'só hoje', preços, novidades ou urgências — a arte comunica com o",
62|      "cliente final usando SOMENTE os textos exatos da copy, em pt-BR.",
63|    ].join("\n"),
64|    user: [
65|      `MARCA: ${s(ws.nome, 160)}${lead?.categoria ? ` — ${s(lead.categoria, 80)}` : ""}`,
66|      diag ? `DIAGNÓSTICO: nicho=${s(diag.nicho, 120)} público=${s(diag.publico_alvo, 200)} posicionamento=${s(diag.posicionamento_recomendado ?? diag.posicionamento_atual, 200)}` : "",
67|      kit ? `BRAND KIT: cores=${JSON.stringify(kit.cores ?? {}).slice(0, 400)} fontes=${JSON.stringify(kit.fontes ?? {}).slice(0, 200)} tom=${JSON.stringify(kit.tom_voz ?? {}).slice(0, 300)} direção=${JSON.stringify(kit.direcao_arte ?? {}).slice(0, 800)}` : "",
68|      `OBJETIVO DO POST: ${s(copy.objetivo, 300)}`,
69|      `COPY FINAL (textos EXATOS): ${copyPromptBlock(slidesCopy[0] ?? {})} badge=${s(copy.badge, 40) || "—"}`,
70|      slideCount > 1 ? `CARROSSEL ${slideCount} slides — textos por slide: ${JSON.stringify(slidesCopy)}` : "",
71|      refDescs.length ? `REFERÊNCIAS:\n${refDescs.join("\n")}` : "Sem referências do usuário.",
72|      (await getSetting("social_ad_prompt_extra", "")) || "",
73|    ].filter(Boolean).join("\n"),
74|    maxTokens: 2200, prefer: "groq",
75|    model: (await getSetting("social_modelo_ad", "")) || undefined,
76|  });
77|  return { ad: parseJson<AdBriefing>(adRes?.content), modelo: adRes?.modelo ?? null };
```

