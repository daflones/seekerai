# Brand Kit prompts (Brand Strategist)

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## Vision prompts: logo/profile pic + recent post designs

**`raw/pipeline.ts` lines 461–477**

```ts
1|    if (perfil?.foto) {
2|      const logoDesc = await visionDescribe(
3|        "This is a business Instagram profile picture (likely its logo). Describe the logo precisely: " +
4|        "symbol vs wordmark, style, colors (exact hex), background. Line: COLORS: #rrggbb, #rrggbb",
5|        [perfil.foto], 200,
6|      );
7|      if (logoDesc) visual += `LOGO/FOTO DE PERFIL: ${logoDesc.content}\n`;
8|    }
9|    const pics = (media?.images ?? []).slice(0, 3);
10|    if (pics.length) {
11|      const descs = await Promise.all(pics.map((u) => visionDescribe(
12|        "Describe this brand's Instagram post design: layout, typography style, color palette " +
13|        "(exact hex), mood. One paragraph. End: COLORS: #rrggbb, #rrggbb, #rrggbb",
14|        [u], 220,
15|      )));
16|      visual += descs.map((d, i) => d ? `POST ${i + 1}: ${d.content}` : "").filter(Boolean).join("\n");
17|    }
```

## User message + system prompt + chatText call

**`raw/pipeline.ts` lines 480–526**

```ts
1|    const user = [
2|      `ESTABELECIMENTO: ${s(ws.nome, 160)} — ${s(lead?.categoria ?? diag.nicho, 120)}`,
3|      `DIAGNÓSTICO APROVADO (análise anterior — baseie-se nela):\n${JSON.stringify(diag).slice(0, 6000)}`,
4|      visual ? `OBSERVAÇÃO VISUAL DIRETA (o que a marca publica hoje):\n${visual}` : "",
5|      extra ? `ORIENTAÇÃO DO USUÁRIO: ${extra}` : "",
6|      "Crie o Brand Kit fundamentado NESTE negócio — se já houver identidade",
7|      "consistente (paleta_observada), refine-a em vez de substituir.",
8|    ].filter(Boolean).join("\n");
9|
10|    const system = [
11|      "Você é um estrategista de marca e diretor de arte premiado (Brand Strategist).",
12|      "Monte um Brand Kit completo e ESPECÍFICO para este negócio local. Saída:",
13|      "um único JSON válido, sem markdown:",
14|      "{",
15|      ' "conceito": "conceito criativo em 1 frase",',
16|      ' "personalidade": ["3-5 traços"], "posicionamento": "1 frase",',
17|      ' "publico_alvo": "perfil", "percepcao_desejada": "o que deve transmitir",',
18|      ' "sensacoes": ["2-4"], "keywords": ["4-8 palavras-chave da identidade"],',
19|      ' "cores": {',
20|      '   "primaria": "#hex", "secundaria": "#hex", "complementar": "#hex",',
21|      '   "destaque": "#hex", "fundo_claro": "#hex", "fundo_escuro": "#hex",',
22|      '   "texto": "#hex", "neutras": ["#hex","#hex"],',
23|      '   "uso": "quando usar cada cor — 1-2 frases"',
24|      " },",
25|      ' "fontes": {',
26|      '   "titulo": "UMA destas: Montserrat, Poppins, Inter, Oswald, Anton,',
27|      '     Bebas Neue, Playfair Display, Lora, Merriweather, DM Sans, Sora,',
28|      '     Outfit, Nunito, Raleway, Roboto Condensed, Archivo",',
29|      '   "texto": "outra da mesma lista", "hierarquia": "orientação curta"',
30|      " },",
31|      ' "logo": { "existe": true|false, "orientacao": "uso em fundos claros/escuros" },',
32|      ' "direcao_arte": {',
33|      '   "fotografia": "estilo fotográfico recomendado",',
34|      '   "composicoes": ["2-4 estilos de composição que combinam com a marca"],',
35|      '   "elementos": "formas, texturas, gradientes, molduras recomendados",',
36|      '   "densidade": "leve|media|cheia", "ctas": "estilo dos botões/selos"',
37|      " },",
38|      ' "tom_voz": {',
39|      '   "personalidade": "como a marca fala", "formalidade": "informal|equilibrado|formal",',
40|      '   "emojis": "nunca|moderado|livre", "exemplos": ["2 frases no tom da marca"],',
41|      '   "evitar": ["termos/estilos proibidos"]',
42|      " }",
43|      "}",
44|      "Português pt-BR. Cores sempre #rrggbb. Sem clichês de agência.",
45|    ].join("\n");
46|
47|    const res = await chatText({ system, user, maxTokens: 2800, prefer: "groq" });
```

