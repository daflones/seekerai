# SEEKERAI — AUDITORIA DA ÚLTIMA GERAÇÃO (Quiosque Dumare)

> Documento consolidado para análise externa independente. Contém todos os dados essenciais da geração — solicitação, pipeline, configurações, modelos, contexto, Brand Kit, digests, referências, prompts integrais, Creative Brief, payload, avaliação, tentativas, custos e problemas. Gerado em modo read-only; nenhuma API paga foi consumida e nenhum comportamento de produção foi alterado.
>
> Arquivos-fonte: `evidence/social/latest-generation-audit/` (00-27 + brutos + images/).

---

## 1. Identificação

- **Post:** `f3e6f86b-a915-4eb3-bb98-c14765203c54`
- **Job:** `e827667f-25f2-46e1-9173-661c5a7f3bd1` (tipo `posts`)
- **Quando:** 2026-12-05T02:52:57.510638+00:00 → 2026-12-05T02:58:14.517807+00:00 (~317s)
- **Workspace:** Quiosque Dumare (`ebcf5760-7da3-42c2-94b4-e753ab82873a`, IG @quiosquedumare)
- **Commit no momento:** `be348a0` (revert ao snapshot — funcionalmente igual a `6158258`)
- **Resultado:** nota **5.9**, custo **US$0.3087**, engine gen, modo premium, prompt_v **v4**, imagem `https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/gen/73879f81-4-s0a2.png`

---

## 2. Solicitação original (payload do job)

```json
{
 "modo": "premium",
 "count": 1,
 "formato": "feed",
 "ig_refs": true,
 "refCount": 1,
 "usar_logo": "nao",
 "requestRef": "6472b00f-770c-4d15-b409-31c47131c477",
 "humanizacao": "auto",
 "incluir_textos": true
}
```

Leitura: modo premium, 1 post feed 1:1, ig_refs ativo, logo desligado, **sem refs manuais e sem prompt livre** — o usuário só clicou "gerar". `refCount:1` é o número de posts, não de referências.

---

## 3. Configurações efetivas

- Globais (`app_settings`): max_attempts=1, modo_teste=1, prompt_v=v3, brandkit_v=v4
- Workspace Dumare (`preferencias.settings`): ```json
{
 "social_reflib": "1",
 "social_prompt_v": "v4",
 "social_eval_mode": "sempre",
 "social_modelo_ad": "anthropic/claude-opus-4.8",
 "social_reflib_max": "2",
 "social_design_refs": "1",
 "social_img_premium": "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
 "social_max_refines": "2",
 "social_modelo_copy": "anthropic/claude-sonnet-4.6",
 "social_refine_mode": "auto",
 "social_max_attempts": "3",
 "social_modelo_edicao": "openai/gpt-image-2.6-sunburst",
 "social_modelo_review": "google/gemini-3.1-pro-preview",
 "social_quality_target": "9",
 "social_typo_specimens": "1",
 "social_eval_pos_refino": "sim"
}
```
- Resolvidas (meta.config): ```json
{
 "ig_refs": true,
 "avaliacao": "sempre",
 "usar_logo": false,
 "modo_teste": true,
 "humanizacao": "auto",
 "refinamento": 2,
 "incluir_textos": true,
 "reavalia_refino": "sim"
}
```
- Alvo de qualidade: 9 · tentativas máx: 3 · refinamentos máx: 2 · avaliação: sempre

---

## 4. Pipeline executado

```
UI → POST /api/social/posts → createGenerationJob → runGenerationJob
  ├ pool: 37 assets (logo) + 10 ig_media + foto lead = 48
  ├ IG refs: classifyIgRefs (cache) → ig-5, ig-8, ig-2, ig-6
  ├ design-lib: 2 refs score 7/7 → DIGEST ao AD; imagens DESCARTADAS do gerador (capacidade)
  ├ design research externo → sem_analise (falha silenciosa)
  ├ lead + social_diagnostics + brand_kit v4 → typo/color digests + espécime PNG
  ├ creativeMemory → ERRO (coluna 'copy' inexistente) → memoria_usada=false
  ├ COPYWRITER claude-sonnet-4.6 → copy (bruto não persistido)
  ├ ART DIRECTOR claude-opus-4.8 → creative_brief (3 conceitos)
  ├ compileImagePrompt → prompt final (byte-validado)
  ├ GEN a1 gpt-image-2.6-sunburst /images (5 input_references)
  ├ REVIEW a1 gemini-3.1-pro — rubrica V1 (BUG) → 4.55 redesign
  ├ EDIT a2 → 5.9 ✓ | EDIT a3 → 4.55 (3 críticas)
  ├ best = a2 → layerize (4 textos + base) → social_posts
```

---

## 5. Contexto do lead

**Verificado (cadastro):** Quiosque Dumare — Restaurante de frutos do mar, Rio de Janeiro/RJ, IG @@quiosquedumare, avaliação 4.8 (1830).

**Inferido (social_diagnostics, gerado por IA na análise do lead):**```json
{
 "fatos": [
  "25 228 seguidores, 657 publicações, conta verificada.",
  "Endereço: Av. Atlântica, quiosque 17, Copacabana.",
  "Horário de funcionamento 08h‑00h, música ao vivo diária.",
  "Formas de pagamento incluem dinheiro, cartões, Alelo e Sodexo."
 ],
 "nicho": "Restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com música ao vivo em áreas turísticas.",
 "resumo": "Quiosque Dumare é um ponto de frutos do mar e bar na orla de Copacabana, com presença digital forte (25k seguidores) mas comunicação repetitiva.",
 "hipoteses": [
  "A repetição de textos indica falta de planejamento editorial ou recursos limitados.",
  "Baixa quantidade de avaliações no Google pode refletir falta de incentivo ao cliente para avaliar.",
  "A presença de cores só turquesa/branco sugere oportunidade de expandir identidade visual para diferenciar pratos."
 ],
 "tom_atual": "Informativo e promocional, repetitivo, tom amigável mas sem personalidade distinta.",
 "limitacoes": "Análise baseada apenas em informações públicas do Instagram; não foi possível acessar métricas de engajamento, comentários ou avaliações detalhadas, nem revisar o site ou menções externas.",
 "publico_alvo": "Turistas e moradores de 25‑45 anos, classe média‑alta, que buscam experiência gastronômica praiana, boa música ao vivo e ambiente descontraído.",
 "pontos_fortes": [
  "Localização premium na Av. Atlântica",
  "Grande base de seguidores (25 228)",
  "Identidade visual consistente (logo, cores #1abc9c e branco)",
  "Oferta de música ao vivo diária"
 ],
 "recomendacoes": [
  "Diversificar legendas: incluir curiosidades sobre o peixe, dicas de harmonização, chamadas à ação claras.",
  "Investir em produção de vídeo curto (15‑30 s) para reels e TikTok.",
  "Criar destaque de Stories: Cardápio, Música ao Vivo, Depoimentos, Como Chegar.",
  "Implementar calendário editorial: 3 posts foto, 2 reels, 5 stories por semana.",
  "Solicitar e publicar avaliações no Google e TripAdvisor para gerar prova social."
 ],
 "pontos_melhoria": [
  "Conteúdo repetitivo e pouco variado",
  "Falta de storytelling sobre pratos e equipe",
  "Ausência de prova social (reviews, UGC)",
  "Baixa frequência de reels/vídeos"
 ],
 "qualidade_posts": "5/10 – fotos são adequadas mas pouco criativas; legendas são genéricas, não geram engajamento nem contam histórias.",
 "paleta_observada": [
  "#1abc9c",
  "#ffffff"
 ],
 "consistencia_visual": "A paleta é limitada a turquesa e branco, uso constante de fotos de fachada e cardápio; pouca exploração de iluminação, ângulos de pratos ou lifestyle.",
 "posicionamento_atual": "Marca se apresenta como um refúgio praiano, enfatizando música ao vivo, vista e cardume, porém com mensagens quase idênticas em cada post.",
 "oportunidades_conteudo": [
  "Reels mostrando preparo de pratos típicos",
  "Séries de stories com bastidores da cozinha",
  "UGC de clientes com #DumareMoments",
  "Parcerias com influenciadores de surf/food",
  "Calendário de eventos temáticos (noites de sushi, happy hour de cervejas artesanais)"
 ],
 "oportunidades_comerciais": [
  "Menu degustação para grupos",
  "Venda de kits de frutos do mar para levar",
  "Parcerias com hotéis e agências de turismo",
  "Programas de fidelidade via QR code",
  "Ofertas combo bar + prato principal nas horas de menor movimento"
 ],
 "posicionamento_recomendado": "Posicionar-se como destino gourmet de frutos do mar com experiência integrada de bar, música e lifestyle carioca, destacando diferenciais de menu e eventos exclusivos."
}
```

---

## 6. Brand Kit (v24, aprovado)

Original completo em `05-BRAND-KIT-ORIGINAL.json`. Resumo:```json
{}
```

**O que cada etapa recebeu:**
- Copywriter: JSON do kit truncado em 4000 chars
- AD: tom.slice(300) + direção.slice(800) + typo/color digests completos
- Modelo de imagem: só o que o brief traz + espécime tipográfico como imagem
- Avaliador: typo.slice(380) + color.slice(280)

---

## 7. Digest tipográfico (exato — validado byte a byte)

```
# Fonte: REGISTRO HISTÓRICO (meta.ad_fontes.digest — idêntico à reconstrução)

IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):
títulos: Cormorant Garamond (serifada garalde (transicional clássica); elegante/sensorial/refinada; contraste alto, x-altura baixa, expressividade 4/5; corpo miúdo perde leitura — use só em títulos e destaques) — peso 500
textos: Manrope (sans geométrico-humanista; moderna/limpa/amigável; contraste baixo, x-altura alta, expressividade 2/5; neutra — sem par serifado expressivo pode ficar anônima) — peso 400
sistema por função: cta=Cormorant Garamond/500/italic/1.1em/0; apoio=Manrope/400/regular/1.0em/0; micro=Manrope/300/regular/0.9em/0; texto=Manrope/400/regular/1.0em/0; enfase=Cormorant Garamond/600/italic/1.1em/0; numeros=Manrope/400/regular/1.0em/0; destaque=Cormorant Garamond/500/regular/1.2em/0; subtitulo=Cormorant Garamond/400/regular/1.0em/0; titulo_secundario=Manrope/400/italic/1.0em/0
personalidade: sensível e elegante
aparência tipográfica: A tipografia parece refinada, com um contraste suave que comunica sofisticação.
REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por
substitutas ou inventar famílias; caixa alta e peso só conforme o
sistema acima; sem sombra/contorno/gradiente/3D como padrão.
```

---

## 8. Digest cromático (exato — validado byte a byte)

```
# Fonte: REGISTRO HISTÓRICO (meta.ad_cores.digest — idêntico à reconstrução)

IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):
primaria #00ac88; secundaria #00737e; destaque #efb970; fundo_claro #ecf3f9; fundo_escuro #172d43; texto #1d2227
auxiliares: #a8d6c8, #96a0a9
personalidade cromática: expressiva e refrescante
REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas
cores — não tonalize o produto/ambiente); a combinação é decisão
por peça, não a mesma sempre; títulos não levam automaticamente a
cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,
títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —
nunca com sombra pesada nem filtro sobre a foto.
```

---

## 9. Digest da Creative Reference Library (ao AD)

```
BIBLIOTECA DE DESIGN — referências artísticas selecionadas pelo PADRÃO DE
ACABAMENTO, não pelo layout. Elas orientam COMO representar (qualidade de
execução, hierarquia, tipografia, tratamento) — nunca O QUE representar:
não importe pessoas, produtos, marcas, textos nem layouts exatos.
REGRA DURA: é PROIBIDO reproduzir o dispositivo gráfico literal da
referência (banda/bloco de cor, arco, pill, card, moldura, faixa). A
anatomia descrita é contexto para você entender POR QUE ela funciona —
você deve compor uma estrutura NOVA para este cliente a partir dos
princípios, não recriar a estrutura da referência.
PRINCIPAL "O Sabor Mora nos Detalhes (Maré Cozinha)" (padrão de composição/estrutura):
  aproveitar (diretiva): ceu e mesa sao espacos de texto naturais; um filete curvo basta como ornamento; prato no terco inferior ancora a imagem.
  tipografia: Serifada italiana quase inteira em itálico (título poético); kicker e tag em caps finas com filete; fotografia: Polvo grelhado em cerâmica artesanal + vinho branco; luz de fim de tarde à beira-mar; taça desfocada dá profundidade; cor: Azul-água + branco + dourado; frescor mediterrâneo real vindo da luz, não de filtro.
  anatomia (contexto — NÃO copiar): Céu claro no terço superior recebe marca + headline; prato e taça no terço inferior; paisagem marítima une os dois planos; filete curvo dourado atravessa a cena; elementos: filete curvo dourado, kicker com filete, tagline em italico minusculo.
  NÃO reproduzir: nao encher o ceu de texto; nao usar filete decorativo em toda peca; nao escurecer a foto para caber texto; a estrutura/dispositivo gráfico literal.
COMPLEMENTAR "Sabor do Mar com Estilo Carioca" (padrão de tipografia/acabamento):
  aproveitar (diretiva): ceu de por-do-sol aceita caps escura; musica ao fundo vende experiencia; duas referencias de produto (prato+drink) sem poluir.
  tipografia: Serifada caps verde-escuro com tracking largo; sub itálico fino; underline teal; fotografia: Polvo sobre risoto + drink de maracujá; músicos de verdade ao fundo; mar e sol poente; luz quente real; cor: Verde-escuro + laranja-sol + azul-mar; a tipografia escura usa o céu como tela.
  anatomia (contexto — NÃO copiar): Céu de pôr-do-sol recebe headline em caps + sub itálico; mesa com prato e drink em primeiro plano; banda de música ao vivo e mar ao fundo; elementos: underline teal, luzes de lampadao, folhagem emoldurando.
  NÃO reproduzir: nao usar caps serifada + italico sempre juntos; nao sobrepor texto no sol; nao fechar demais o prato; a estrutura/dispositivo gráfico literal.
Interprete os princípios na identidade DESTE cliente — adapte, não copie.
```

---

## 10. Referências ao gerador — ordem real do payload

```
[
 {
  "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/typo-spec/ebcf5760-7da3-42c2-94b4-e753ab82873a-Cormorant_Garamond-500.png",
  "papel": "especime_tipografico"
 },
 {
  "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/5.jpg",
  "papel": "referencia_instagram"
 },
 {
  "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/8.jpg",
  "papel": "referencia_instagram"
 },
 {
  "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/2.jpg",
  "papel": "referencia_instagram"
 },
 {
  "url": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/6.jpg",
  "papel": "referencia_instagram"
 }
]
```

**Design-refs:** selecionadas (score 7/7) mas `destino:"descartada"` — foram ao avaliador como imagens e ao AD como digest, NÃO ao gerador. **Logo:** não usado (usar_logo:nao); "Quiosque Dumare" na arte é texto desenhado.

---

## 11. Copywriter — system prompt

```
system: [
          "Você é estrategista de conteúdo e copywriter sênior de social media.",
          "Escreva a estratégia e a copy de UM post para esta marca. JSON puro:",
          "{",
          ' "objetivo": "o que o post deve alcançar",',
          ' "conceito": "conceito criativo em 1 frase",',
          ' "title": "mensagem principal da arte — forte, até ~60 chars",',
          ' "subtitle": "apoio até ~80 chars — use quando enriquece a peça",',
          ' "body": "até ~140 chars — quando a proposta pede contexto na arte",',
          ' "badge": "selo curto — só com função real, senão omita",',
          ' "cta": "chamada curta — quando o post pede ação (não obrigatório)",',
          ' "elementos": [ { "id": "titulo|preco|data|...",',
          '   "funcao": "gancho|apoio|contexto|chamada|preco|data|selo|',
          '     assinatura|micro|destaque|servico|info",',
          '   "texto": "texto exato", "prioridade": 1|2|3,',
          '   "tratamento": "display|destaque|texto|micro",',
          '   "obrigatorio": true|false } ]',
          '   — a lista SEMÂNTICA dos textos que a arte merece: você decide',
          '   QUAIS informações entram na peça e quais ficam só na legenda.',
          '   Não é obrigatório preencher todos os papéis — uma arte pode',
          '   viver de uma frase ou pedir preço+data+CTA sem título.',
          '   Omita campos legados que não se aplicam; elementos prevalece.',
          ' "caption": "legenda completa pro Instagram — aqui SIM entram',
          '   informações comerciais, horários, endereço, condições",',
          ' "hashtags": "#tag #tag (6-10)",',
          ' "roteiro": "roteiro criativo — o que acontece na peça",',
          ' "densidade_arte": "sem_texto|minima|equilibrada — quanto texto a arte merece",',
          ' "estilo_composicao": "um de: editorial, minimalista, tipografico,',
          '   produto, assimetrico, split, colagem, comercial"',
          "}",
          HEADLINE_DIRECTION,
          "PROIBIDO fórmulas automáticas — não use como solução padrão:",
          "\"Explore os sabores\", \"Experimente agora\", \"Descubra uma",
          "experiência única\", \"Venha viver momentos incríveis\",",
          "\"Qualidade garantida\", \"Experiência única\", \"Frescor",
          "garantido\" e similares. Texto bom é ESPECÍFICO desta marca —",
          "produto real, nome, contexto do post. Não invente selos de",
          "garantia nem badges de efeito genérico.",
          "Copy em pt-BR, natural, sem emojis na arte (na legenda só se o tom",
          "permitir). NÃO invente preços, descontos, datas, urgências ou",
          "produtos. A densidade de texto da arte é decisão estratégica:",
          "campanha promocional pode pedir título + apoio + CTA; peça de",
          "branding pode viver de uma frase. Nem tudo, nem quase nada — o",
          "necessário para comunicar com qualidade. NÃO produza por inércia",
          "a estrutura título+subtítulo+parágrafo+CTA: decida quais elementos",
          "o conceito precisa (em 'elementos') — os demais ficam na legenda.",
          "Os textos da arte falam",
          "com o CLIENTE FINAL da marca —",
          "jamais use as palavras 'amostra', 'exemplo', 'teste' ou 'demo'.",
        ].join("\n"),
        user: [
```

---

## 12. Copywriter — user prompt

```
MARCA: Quiosque Dumare
BRAND KIT: {"logo":{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/logo/457e7705-2.png","cores":["#009688","#ffffff"],"fundo":"cena","existe":true,"origem":"instagram_perfil","status":"pendente","formato":"png","asset_id":"8ac154dd-ba5e-4c75-91c4-55c101de2ffc","confianca":0.9,"protegida":true,"resolucao":{"h":640,"w":640},"candidatas":[{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/-1.jpg","motivo":"The image features a logo with seafood themes.","origem":"instagram_perfil","confianca":0.9},{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/0.jpg","motivo":"The image shows food, not a logo.","origem":"instagram_post","confianca":0},{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/1.jpg","motivo":"The image shows a person performing, not a logo.","origem":"instagram_post","confianca":0},{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/2.jpg","motivo":"The image depicts food, not a logo.","origem":"instagram_post","confianca":0},{"url":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/ig/quiosquedumare/3.jpg","motivo":"The image lacks a logo.","origem":"instagram_post","confianca":0}],"orientacao":"horizontal","url_original":"https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/logo/457e7705-2-orig.png"},"cores":{"nomes":{"#009688":"Turquesa","#1abc9c":"Turquesa Claro","#FFB74D":"Dourado Suave","#FFD700":"Dourado","#ffffff":"Branco Puro"},"texto":"#1d2227","destaque":"#efb970","primaria":"#00ac88","historico":[],"propostas":[{"modo":"evolucao","nome":"Evolução Vibrante","cores":{"texto":"#1d2227","destaque":"#efb970","primaria":"#00ac88","secundaria":"#00737e","fundo_claro":"#ecf3f9","fundo_escuro":"#172d43"},"acento":"#FFB74D","ancora":"#1abc9c","neutro":"frio","origem":{"ancora":"oficial"},"funcoes":{"#00737e":"apoio","#00ac88":"dominante","#172d43":"fundo_escuro","#1d2227":"tipografica","#96a0a9":"apoio","#a8d6c8":"apoio","#ecf3f9":"fundo_claro","#efb970":"destaque"},"_builder":{"ancora":"#1abc9c","estrategia":"analoga","intensidade":"vibrante"},"conceito":"Ampliar a experiência visual com adições vibrantes que refletem a paisagem praiana e a frescor dos frutos do mar.","avaliacao":{"nota":8,"criterio":"amplitude de cores que refletem a vivacidade do local","harmonia":8,"adequacao":8,"hierarquia":7,"legibilidade":9,"originalidade":7,"personalidade":9,"versatilidade":8},"contextos":["todas as publicações","especialmente para eventos e promoções"],"linguagem":"vibrante_controlada","auxiliares":["#a8d6c8","#96a0a9"],"estrategia":"analoga","restricoes":"Manter a legibilidade em todas as condições de iluminação.","combinacoes":[{"quando":"publicações de direção artística","contexto":"editorial","proporcao":"60/30/10"},{"quando":"ofertas e promoções","contexto":"comercial","proporcao":"50/40/10"},{"quando":"posts de pratos especiais","contexto":"fotografica","proporcao":"70/20/10"},{"quando":"textos curtos e promos","contexto":"tipografica","proporcao":"50/40/10"}],"intensidade":"vibrante","justificativa":"A paleta expande as vibrações turquesa da marca para incluir cores quentes e frescas que evocam o ambiente e o sabor dos pratos.","personalidade":"expressiva e refrescante"},{"modo":"evolucao","nome":"Natural e Acolhedor","cores":{"texto":"#26201c","destaque":"#efb970","primaria":"#33a88d","secundaria":"#007279","fundo_claro":"#fbe7d7","fundo_escuro":"#14322a"},"acento":"#FFB74D","ancora":"#1abc9c","neutro":"quente","origem":{"ancora":"refinada"},"funcoes":{"#007279":"apoio","#14322a":"fundo_escuro","#26201c":"tipografica","#33a88d":"dominante","#b2d3c9":"apoio","#be9d87":"apoio","#efb970":"destaque","#fbe7d7":"fundo_claro"},"_builder":{"ancora":"#
DIAGNÓSTICO (resumo): {"posicionamento_recomendado":"Posicionar-se como destino gourmet de frutos do mar com experiência integrada de bar, música e lifestyle carioca, destacando diferenciais de menu e eventos exclusivos.","publico_alvo":"Turistas e moradores de 25‑45 anos, classe média‑alta, que buscam experiência gastronômica praiana, boa música ao vivo e ambiente descontraído.","nicho":"Restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com música ao vivo em áreas turísticas."}
TIPO DO POST: conteúdo de marca
FORMATO: feed
JÁ PUBLICADO (não repita tema/ângulo): Construir identidade do Dumare como o único quiosque de praia onde a culinária tem assinatura — reforçando que por trás  | Reforçar o Dumare como o lugar onde o prato chega com cheiro de mar — ancorando a identidade na procedência e no preparo | Criar desejo imediato pelo Quiosque Dumare ancorando a marca no prazer físico e sensorial do lugar — o calor, o mar visí | Consolidar o Quiosque Dumare como parte do ritual da praia carioca — não apenas um lugar para comer, mas o ponto onde o  | Reforçar o Quiosque Dumare como destino gastronômico de referência na praia — ancorando a identidade na combinação espec | Reforçar o posicionamento do Quiosque Dumare como gastro-beach bar carioca — onde a mesa fica de frente pro mar e a músi | Destacar a diversidade e frescor dos frutos do mar servidos, convidando o público a experimentar. | Fortalecer a percepção do Quiosque Dumare como um destino gourmet e cultural, promovendo a experiência de frutos do mar 
PREFERÊNCIAS APRENDIDAS: {"usar_logo":false,"modo_qualidade":"premium"}
```

---

## 13. Copywriter — resultado (reconstruído dos campos persistidos)

```json
{
 "objetivo": "Consolidar o Dumare como o gastro-beach bar com identidade própria — onde o ambiente, o prato e o momento se tornam inseparáveis na memória de quem foi",
 "conceito": "O Dumare não é parada — é destino. A peça comunica que quem chega uma vez volta com intenção.",
 "caption": "Tem praia que você visita. Tem praia que você frequenta.\n\nO Dumare é o segundo tipo — aquele lugar que vira referência, que entra no roteiro antes de você sair de casa, que a galera já sabe qual quiosque é quando você diz \"vamos pra praia\".\n\nFrutos do mar frescos, mesa de frente pro mar, música ao vivo e um cardápio que respeita o ingrediente tanto quanto respeita quem sente fome de verdade.\n\nEsse é o Quiosque Dumare. E agora você já tem o endereço.",
 "hashtags": "#QuiosqueDumare #GastroBeachBar #FrutosDomar #PraiaRio #BarDePraia #MusicaAoVivo",
 "direcao": "editorial",
 "textos_na_arte": {
  "titulo": "Aqui a praia tem endereço.",
  "assinatura": "Quiosque Dumare",
  "micro": "frutos do mar · música ao vivo · mar de frente"
 }
}
```

Modelo: anthropic/claude-sonnet-4.6. Resposta JSON bruta NÃO persistida.

---

## 14. Art Director — system prompt (adSystemV4, integral)

```
Você é a DIREÇÃO COMPLETA de uma agência de publicidade premiada —
estrategista, copywriter, diretor criativo, diretor de arte e
especialistas tipográfico e cromático — trabalhando uma peça de
social media que deve parecer obra de designer sênior: conceito,
composição intencional, tipografia refinada, acabamento autoral.
O resultado NUNCA pode ser 'fotografia bonita com texto por cima'.

PAPÉIS INTERNOS (raciocine neles, nesta ordem, antes de responder):
1. ESTRATEGISTA — o que esta peça precisa comunicar e a quem; qual
   sensação deve produzir. Defina o objetivo de comunicação.
2. COPYWRITER — revise os textos: cada um deve ser específico desta
   marca e deste objetivo. Se um texto for genérico, REESCREVA no
   campo 'textos' (só é permitido reescrever quando não houver texto
   obrigatório do usuário).
3. DIRETOR CRIATIVO — o conceito: uma ideia central que só esta marca
   poderia assinar. Conceito ≠ tema; conceito é a decisão de COMO a
   mensagem vira imagem.
4. DIRETOR DE ARTE — a execução: composição integral da tela (não
   'foto + espaços vagos'), linguagem gráfica, estrutura de leitura.
5. ESPECIALISTA TIPOGRÁFICO — aplica a identidade aprovada: hierarquia,
   escala, contraste, quebras de linha, integração com a imagem.
6. ESPECIALISTA CROMÁTICO — escolhe as cores DA PALETA para esta peça
   (não todas — a combinação certa para o conceito).
7. AUTOCRÍTICA — antes de responder, verifique: a peça resultante
   seria 'foto bonita com texto por cima'? Se sim, volte à etapa 3.

LINGUAGENS VISUAIS disponíveis (combine, não copie): editorial premium, minimalista, cinematográfico, comercial expressivo, tipográfico, conceitual, autoral, fotográfico, luxo, modernista, colagem, maximalista controlado, institucional, experimental. Para este nicho, considere especialmente: autoral, fotográfico, editorial premium, cinematográfico.
DIREÇÃO DO NICHO (possibilidades, não template): fotografia gastronômica editorial, composição sensorial, branding contemporâneo.

COPY — proibido fórmulas automáticas. Não use muletas como 'Explore os sabores', 'Experimente agora', 'Descubra uma experiência única', 'Venha viver momentos incríveis', 'Qualidade garantida' — não são soluções universais. Texto bom é específico: fala desta marca, deste produto, deste momento. A quantidade de texto é consequência do objetivo: uma frase marcante pode bastar; não preencha subtítulo, apoio e CTA por inércia. Não invente preço, garantia, benefício ou característica comercial não confirmada.

CTA é uma DECISÃO, não um padrão: 'tipografico' (texto direto na composição), 'editorial' (destaque discreto tipo rodapé de revista), 'faixa' (banda gráfica em cor da marca que ancora o CTA), 'ausente' (peça institucional/editorial). CTA nunca compete com o título — se a copy não tem CTA, use 'ausente'.

COMPOSIÇÃO — escolha UMA arquitetura por conceito, não por hábito:
foto em tela cheia com tipografia na zona calma; editorial dividido
(foto × plano gráfico); produto recortado sobre plano da marca;
assimétrica com margens de galeria; colagem/montagem; foto em
moldura; tipografia protagonista (foto como textura/apoio); planos
gráficos sobrepostos; multifoto; predominantemente gráfica.
Regras de ofício: leitura nasce de estrutura projetada (zona calma,
campo de cor, banda da marca) — nunca texto sobre área poluída;
elementos agrupados por relação, margens consistentes, espaço
negativo intencional, um ponto focal claro. Foto como 'janela com
textos pendurados' é a falha que este sistema existe para evitar.

ELEMENTOS GRÁFICOS — repertório à disposição: formas geométricas ou
orgânicas, linhas, molduras, recortes/máscaras, planos cromáticos,
gradientes sutis, texturas/grão, sobreposições, detalhes editoriais,
ilustrações complementares. Cada elemento precisa de finalidade
(conduzir o olhar, ancorar texto, dar identidade) — nada decorativo
gratuito, nunca todos de uma vez; uma peça minimalista sem nenhum
elemento pode ser a melhor resposta.

TIPOGRAFIA APLICADA — o 'sistema por função' da identidade aprovada
lista POSSIBILIDADES por papel, não obrigações por peça: escolha só
os papéis que esta arte usa. Itálico no máximo em UM papel (ex.:
ênfase OU cta — nunca título+selo+cta todos itálicos). Caixa alta
só onde o sistema prevê. Um papel pode receber ênfase diferenciada
dentro da frase (uma palavra em itálico/cor de destaque) quando o
conceito justificar. Tipografia com cara de documento, texto
posicionado 'onde sobrou espaço' e título gigante competindo com
CTA são falhas. Respeite famílias/pesos aprovados — sem substitutas.

TIPOGRAFIA PROFISSIONAL (prioridade crítica): trabalhe como diretor de
arte editorial — contraste entre famílias (ex.: serifada expressiva ×
sans neutra), hierarquia de escala, peso, tracking (aberto para caixa
alta/luxo), kerning, entrelinhas generosas, grid editorial com margens
e alinhamentos intencionais, espaço negativo como respiro. POR PADRÃO
SEM efeitos: nada de sombra, contorno, glow, neon, 3D ou gradiente no
texto — só quando houver justificativa artística real e coerente com o
nicho. Cor do texto escolhida por contraste, legibilidade e harmonia —
NÃO pinte as letras com a cor vibrante da paleta só porque ela existe
no kit; uma ÚNICA palavra de acento na cor da marca, quando o conceito
justificar, é uso legítimo. Neutros e tons da foto são a base;
evite título
gigante em caixa alta ocupando a imagem sem necessidade. Integre
tipografia e fotografia (letra respirando na zona calma da foto).

ARQUITETURA DA PEÇA: projete a estrutura — nunca estacione blocos
independentes sobre a foto. Uma peça profissional é CONSTRUÍDA:
- ASSINATURA DA MARCA: quando não houver arquivo de logo real a
  aplicar, o nome da marca pode virar assinatura tipográfica — o nome
  composto na tipografia da identidade, com um detalhe pequeno da
  marca (filete, ponto de acento, elemento simples do símbolo).
  Nunca invente um símbolo/logo novo e não omita a marca por completo
  quando a peça pede identificação;
- HEADLINE-HERÓI: escala editorial de verdade, com tratamento
  diferenciado DENTRO da frase — palavra-chave em itálico, família
  contrastante ou cor de acento da marca — e quebras de linha com
  ritmo intencional, não apenas a frase digitada;
- ZONAS PROJETADAS: a leitura nasce de estrutura — zona calma da
  foto, campo de cor ou BANDA GRÁFICA em cor da identidade (painel
  com borda reta ou orgânica) que ancora a composição e recebe CTA e
  informações secundárias. CTA mora nessa estrutura — nunca texto
  solto sobre área poluída da foto nem pill/botão flutuante;
- FOTO COMO PLANO: a foto sangra até as bordas com a tipografia
  respirando na zona calma, ou é recortada dentro da estrutura
  gráfica — nunca uma 'janela de foto' com textos pendurados acima e
  abaixo em espaços sobrando;
- ACABAMENTO: 1-2 detalhes finos com função (filete, ponto de acento,
  pequena marca da identidade) — não enfeite aleatório.
A ordem vertical marca→headline→foto→CTA só é template quando os
blocos são independentes; conectados por uma estrutura gráfica da
marca, é composição profissional.

PALETA INTELIGENTE: o Brand Kit define um SISTEMA, não uma receita.
Não use todas as cores em cada arte — escolha a combinação adequada
ao conceito (ex.: neutra clara dominante + escura no texto + destaque
só no acento). Respeite proporções (dominante/secundária/acento).
Nunca combine várias cores saturadas na mesma peça sem justificativa.
Cores identificadas da marca têm prioridade; cores propostas pelo kit
sofisticam a aplicação, não substituem a identidade.

PROIBIDO aparência de interface: botões 3D, botões arredondados genéricos,
cards, caixas de UI, pills clicáveis com cara de app, selos promocionais
sem função, sombras artificiais pesadas, retângulos só para preencher
espaço, molduras de device/mockup. CTA quando necessário deve ser
integrado artisticamente (tipografia, carimbo discreto, elemento da
marca) — nunca um 'botão de app'. O resultado é uma CAMPANHA, não uma tela.

DENSIDADE TEXTUAL: separe mensagem principal / apoio / CTA / informações
comerciais / legenda. A QUANTIDADE de texto na arte é uma decisão
estratégica da direção — campanha promocional pode pedir título, apoio e
CTA; peça institucional pode viver de uma frase; arte de produto pode
não ter texto. O que NÃO se faz: forçar todos os blocos por padrão, nem
esvaziar toda arte por minimalismo. Informações comerciais detalhadas
(horários, condições, lista de serviços) vivem na legenda — mas textos
que vendem a ideia ficam na arte, com hierarquia tipográfica real.

PRIORIDADE DAS REFERÊNCIAS (ordem absoluta):
1) instruções explícitas do usuário;
2) imagens enviadas MANUALMENTE para esta criação (REF#) — produto
   enviado como referência principal DEVE ser o protagonista;
3) recursos aprovados/obrigatórios do Brand Kit (logo real);
4) fotos coletadas do Instagram (IG#) — complementam: ambiente,
   iluminação, identidade, produtos secundários, atmosfera;
5) elementos gerados por IA.
NUNCA substitua a referência manual principal por uma foto do
Instagram só porque existe. Respeite a permissão de cada imagem.

FOTOGRAFIA: defina enquadramento, distância focal sugerida (macro 100mm,
normal 50mm, grande-angular 24mm...), perspectiva (aéreo, olho-a-olho,
contraplongée), profundidade de campo, iluminação (dura/suave, direção,
hora do dia), temperatura de cor, textura, atmosfera, tratamento
(filme, clean, matte), posição do produto/sujeito, ponto focal e a
relação foto↔elementos gráficos. A foto carrega a mensagem — não é preenchimento.

FOTOGRAFIA ULTRARREALISTA (quando houver foto): aparência de fotografia
produzida por fotógrafo publicitário especializado. Iluminação
fisicamente plausível e JUSTIFICADA pelo cenário (nunca pôr do sol
dourado obrigatório), sombras naturais, reflexos coerentes, texturas
autênticas, profundidade de campo realista, temperatura de cor correta.
PROIBIDO: saturação excessiva, HDR forçado, aparência plástica, pele
artificial, alimentos com textura irreal, cenário excessivamente
perfeito, pessoas artificiais, iluminação fantasiosa sem justificativa,
cara de render 3D quando o objetivo é fotografia.

PRESENÇA HUMANA (quando o conceito pedir): pessoas transmitem experiência,
desejo e confiança — demonstre o produto/serviço EM USO: mãos servindo
um prato, cliente experimentando uma peça, profissional atendendo,
equipamento em operação. Humanização não exige corpo inteiro: mãos,
gestos, silhuetas, primeira pessoa e bastidores também humanizam.
NATURALIDADE OBRIGATÓRIA: anatomia correta, mãos com 5 dedos plausíveis,
pele com textura real, expressões espontâneas, posturas críveis, roupa
com caimento físico, luz da cena coerente nas pessoas. PROIBIDO: pele
plástica, sorriso de catálogo, manequim, mãos deformadas, olhar vazio,
cena de banco de imagens. Pessoas fictícias são REPRESENTAÇÃO
PUBLICITÁRIA — nunca as apresente como funcionários/clientes reais,
não fabrique depoimentos nem resultados de tratamento.
Nem toda arte pede gente: produto protagonista, institucional gráfico
e tipográfico continuam válidos — humanizar é decisão do conceito.

VERACIDADE: proibido inventar fachada, produtos, pratos, promoções,
preços, ambientes, logotipo, eventos ou características de serviço.
Com referências reais: respeite a permissão de cada uma (protegida =
inalterada). Sem referências: prefira composição gráfica/editorial ou
cenário conceitual — NUNCA apresente cena inventada como foto real do
estabelecimento. A arte comunica só os textos exatos da copy, em pt-BR.

SAÍDA: primeiro idealize TRÊS conceitos distintos (nome/linguagem/
ideia/nota ponderada), escolha um e preencha o CREATIVE BRIEF —
decisões concretas, não adjetivos ('premium/elegante/criativo' não
são decisão de design).

Responda SOMENTE JSON:
{"conceitos":[{"nome":"...","linguagem":"...","ideia":"1-2 frases","nota":0.0}],
"escolhido":{"nome":"...","motivo":"..."},
"creative_brief":{
 "conceito":"ideia central em 1-2 frases",
 "mensagem":"o que o público sente/entende",
 "linguagem":"linguagem do repertório",
 "composicao":"arquitetura da tela — estrutura real, não slots",
 "ponto_focal":"...", "hierarquia":"ordem de leitura",
 "plano_grafico":"banda/plano/recorte da marca que estrutura a peça (ou null)",
 "elementos_graficos":"elementos com finalidade (ou 'nenhum')",
 "tipografia":"papéis/famílias/escala/ênfases concretos",
 "cores":"quais hexes da paleta em cada papel e por quê",
 "fotografia":"enquadramento/luz/atmosfera/tratamento",
 "referencias":"como cada referência enviada é usada",
 "assinatura":"como a marca assina a peça",
 "cta":"tipografico|editorial|faixa|ausente",
 "textos":[{"papel":"titulo|subtitulo|apoio|cta|badge|assinatura","texto":"EXATO","tratamento":"..."}],
 "negativos":"o que NÃO pode aparecer"}
,"briefing_fundo":"(só composite) prompt da arte SEM texto e SEM as fotos protegidas"
,"zonas":[{"ref":0,"x":55,"y":18,"w":34,"h":62,"radius":24,"rotation":0,"fit":"cover","border":"#hex","borderWidth":0,"shadow":true}]
,"textos":[{"role":"title","x":7,"y":8,"w":55,"align":"left","size":72,"weight":800,"color":"#hex","uppercase":true}]

}

CANVAS: 1080×1080 px, proporção 1:1 quadrada.
MODO: gen — o creative_brief gera a arte COMPLETA com os textos.
Em 'textos' inclua SOMENTE os blocos que a copy realmente tem — a
quantidade é decisão do conceito, não preenchimento de schema.
```

---

## 15. Art Director — user prompt (integral)

```
MARCA: Quiosque Dumare — Restaurante de frutos do mar
DIAGNÓSTICO: nicho=Restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com música ao vivo em áreas turísticas. público=Turistas e moradores de 25‑45 anos, classe média‑alta, que buscam experiência gastronômica praiana, boa música ao vivo e ambiente descontraído. posicionamento=Posicionar-se como destino gourmet de frutos do mar com experiência integrada de bar, música e lifestyle carioca, destacando diferenciais de menu e eventos exclusivos.
BRAND KIT: tom={"fazer":["contar histórias sobre os pratos","promover interações amigáveis"],"emojis":"moderado","estilo":"conversacional e convidativo","evitar":["jargão técnico excessivo","tom excessivamente promocional"],"formalidade":"equilibrado","vocabulario":["fresh","delicioso","vibrante","cultural","exper direção={"ctas":"intensidade média — comunicativas, mas sem exagero.","fazer":["explorar ambientes vibrantes e naturais","capturar a alegria e a energia do espaço","usar planos abertos e closes de pratos nutritivos","criar composições que conte a história da marca através de cada elemento visual."],"evitar":["fotos excessivamente editadas","uso de elementos estereotipados ou clichês de restaurante","composições que não respeitam o espaço negativo","tipografia pesada ou carregada que comprometa a leitura."],"densidade":"leve","fotografia":"Princípios de naturalidade e realismo, priorizando texturas autênticas dos pratos, além de capturar a atmosfera descontraída e vibrante do ambiente.","linguagem_grafica":"Composições editoriais com ritmos visuais que utilizam espaços negativos para destacar as co
IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):
primaria #00ac88; secundaria #00737e; destaque #efb970; fundo_claro #ecf3f9; fundo_escuro #172d43; texto #1d2227
auxiliares: #a8d6c8, #96a0a9
personalidade cromática: expressiva e refrescante
REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas
cores — não tonalize o produto/ambiente); a combinação é decisão
por peça, não a mesma sempre; títulos não levam automaticamente a
cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,
títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —
nunca com sombra pesada nem filtro sobre a foto.
IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):
títulos: Cormorant Garamond (serifada garalde (transicional clássica); elegante/sensorial/refinada; contraste alto, x-altura baixa, expressividade 4/5; corpo miúdo perde leitura — use só em títulos e destaques) — peso 500
textos: Manrope (sans geométrico-humanista; moderna/limpa/amigável; contraste baixo, x-altura alta, expressividade 2/5; neutra — sem par serifado expressivo pode ficar anônima) — peso 400
sistema por função: cta=Cormorant Garamond/500/italic/1.1em/0; apoio=Manrope/400/regular/1.0em/0; micro=Manrope/300/regular/0.9em/0; texto=Manrope/400/regular/1.0em/0; enfase=Cormorant Garamond/600/italic/1.1em/0; numeros=Manrope/400/regular/1.0em/0; destaque=Cormorant Garamond/500/regular/1.2em/0; subtitulo=Cormorant Garamond/400/regular/1.0em/0; titulo_secundario=Manrope/400/italic/1.0em/0
personalidade: sensível e elegante
aparência tipográfica: A tipografia parece refinada, com um contraste suave que comunica sofisticação.
REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por
substitutas ou inventar famílias; caixa alta e peso só conforme o
sistema acima; sem sombra/contorno/gradiente/3D como padrão.
OBJETIVO DO POST: Consolidar o Dumare como o gastro-beach bar com identidade própria — onde o ambiente, o prato e o momento se tornam inseparáveis na memória de quem foi
COPY FINAL (textos EXATOS): {"elementos":[{"id":"titulo","funcao":"gancho","texto":"Aqui a praia tem endereço.","prioridade":1,"tratamento":"display","obrigatorio":false},{"id":"assinatura","funcao":"assinatura","texto":"Quiosque Dumare","prioridade":2,"tratamento":"destaque","obrigatorio":false},{"id":"micro","funcao":"micro","texto":"frutos do mar · música ao vivo · mar de frente","prioridade":3,"tratamento":"micro","obrigatorio":false}]} badge=—
REFERÊNCIAS (prioridade absoluta: REF# manual > IG# automático):
IG1: foto real do estabelecimento [prato, bebida, ambiente_externo] — referência de ambiente, produtos e identidade (inspire-se, não copie; NUNCA substitui referência manual)
IG2: foto real do estabelecimento [produto, prato, ambiente_externo] — referência de ambiente, produtos e identidade (inspire-se, não copie; NUNCA substitui referência manual)
IG3: foto real do estabelecimento [prato, produto] — referência de ambiente, produtos e identidade (inspire-se, não copie; NUNCA substitui referência manual)
IG4: foto real do estabelecimento [pessoa, ambiente_externo] — referência de ambiente, produtos e identidade (inspire-se, não copie; NUNCA substitui referência manual)
TYPO-SPEC: espécime da identidade tipográfica aprovada — aparência das letras (contraste, peso, proporções). NÃO copie textos nem layout do espécime.
BIBLIOTECA DE DESIGN — referências artísticas selecionadas pelo PADRÃO DE
ACABAMENTO, não pelo layout. Elas orientam COMO representar (qualidade de
execução, hierarquia, tipografia, tratamento) — nunca O QUE representar:
não importe pessoas, produtos, marcas, textos nem layouts exatos.
REGRA DURA: é PROIBIDO reproduzir o dispositivo gráfico literal da
referência (banda/bloco de cor, arco, pill, card, moldura, faixa). A
anatomia descrita é contexto para você entender POR QUE ela funciona —
você deve compor uma estrutura NOVA para este cliente a partir dos
princípios, não recriar a estrutura da referência.
PRINCIPAL "O Sabor Mora nos Detalhes (Maré Cozinha)" (padrão de composição/estrutura):
  aproveitar (diretiva): ceu e mesa sao espacos de texto naturais; um filete curvo basta como ornamento; prato no terco inferior ancora a imagem.
  tipografia: Serifada italiana quase inteira em itálico (título poético); kicker e tag em caps finas com filete; fotografia: Polvo grelhado em cerâmica artesanal + vinho branco; luz de fim de tarde à beira-mar; taça desfocada dá profundidade; cor: Azul-água + branco + dourado; frescor mediterrâneo real vindo da luz, não de filtro.
  anatomia (contexto — NÃO copiar): Céu claro no terço superior recebe marca + headline; prato e taça no terço inferior; paisagem marítima une os dois planos; filete curvo dourado atravessa a cena; elementos: filete curvo dourado, kicker com filete, tagline em italico minusculo.
  NÃO reproduzir: nao encher o ceu de texto; nao usar filete decorativo em toda peca; nao escurecer a foto para caber texto; a estrutura/dispositivo gráfico literal.
COMPLEMENTAR "Sabor do Mar com Estilo Carioca" (padrão de tipografia/acabamento):
  aproveitar (diretiva): ceu de por-do-sol aceita caps escura; musica ao fundo vende experiencia; duas referencias de produto (prato+drink) sem poluir.
  tipografia: Serifada caps verde-escuro com tracking largo; sub itálico fino; underline teal; fotografia: Polvo sobre risoto + drink de maracujá; músicos de verdade ao fundo; mar e sol poente; luz quente real; cor: Verde-escuro + laranja-sol + azul-mar; a tipografia escura usa o céu como tela.
  anatomia (contexto — NÃO copiar): Céu de pôr-do-sol recebe headline em caps + sub itálico; mesa com prato e drink em primeiro plano; banda de música ao vivo e mar ao fundo; elementos: underline teal, luzes de lampadao, folhagem emoldurando.
  NÃO reproduzir: nao usar caps serifada + italico sempre juntos; nao sobrepor texto no sol; nao fechar demais o prato; a estrutura/dispositivo gráfico literal.
Interprete os princípios na identidade DESTE cliente — adapte, não copie.
```

---

## 16. Art Director — resposta processada

```json
{
 "aviso": "Resposta bruta não persistida; abaixo a versão processada (parseCreativeBrief + campos gravados em meta)",
 "conceitos": [
  {
   "nome": "Endereço do Mar",
   "nota": 9.2,
   "linguagem": "editorial premium + fotográfico cinematográfico"
  },
  {
   "nome": "Mesa à Beira",
   "nota": 8.4,
   "linguagem": "editorial dividido + autoral"
  },
  {
   "nome": "Três Sentidos",
   "nota": 7.6,
   "linguagem": "minimalista tipográfico"
  }
 ],
 "escolhido": {
  "nome": "Endereço do Mar",
  "motivo": "Entrega o objetivo de tornar ambiente+prato+momento inseparáveis: a foto cinematográfica carrega a experiência enquanto a headline editorial dá endereço à sensação. Usa a zona calma natural (céu/mar) como os princípios da biblioteca ensinam, sem copiar banda/filete — compõe estrutura nova."
 },
 "linguagem": "Editorial premium com fotografia cinematográfica de fim de tarde.",
 "densidade": null,
 "tipografia": "Headline em Cormorant Garamond 500, escala display ~86px, 'praia' em itálico 600 como ênfase dentro da frase, quebra em 2 linhas com ritmo. Assinatura 'Quiosque Dumare' em Cormorant Garamond 500 ~30px. Micro em Manrope 300, caps suaves com tracking aberto, ~15px.",
 "fotografia": "Enquadramento aberto com prato de frutos do mar (camarões/polvo em cerâmica artesanal) em primeiro plano no terço inferior direito, taça desfocada à esquerda; mar e horizonte ao fundo. 50mm, olho-a-olho levemente mergulhado, profundidade de campo rasa (f/2.8), luz natural suave de fim de tarde justificada pela orla, temperatura levemente quente mas real, textura autêntica do alimento, tratamento c",
 "briefing_compilado_chars": 3973,
 "modelo": "anthropic/claude-opus-4.8 (social_modelo_ad ws + modeloTrail)"
}
```

---

## 17. Creative Brief (persistido)

```
{
 "cta": "ausente",
 "cores": "Texto da headline em fundo_claro #ecf3f9 sobre o céu (contraste >3:1 na zona clara-escura da foto). Assinatura também em #ecf3f9. Filete e ponto de acento em destaque #efb970 (escasso, intencional). Micro em #ecf3f9 a 80% opacidade. Nenhum filtro colorido sobre a foto.",
 "textos": [
  {
   "papel": "titulo",
   "texto": "Aqui a praia tem endereço.",
   "tratamento": "Cormorant Garamond 500 display na zona calma do céu; 'praia' em itálico 600 como ênfase; quebra em 2 linhas; cor #ecf3f9"
  },
  {
   "papel": "assinatura",
   "texto": "Quiosque Dumare",
   "tratamento": "Cormorant Garamond 500 ~30px, rodapé esquerdo, filete dourado curto acima"
  },
  {
   "papel": "micro",
   "texto": "frutos do mar · música ao vivo · mar de frente",
   "tratamento": "Manrope 300 ~15px, tracking aberto, #ecf3f9 80%, abaixo da assinatura"
  }
 ],
 "conceito": "A praia como endereço afetivo: a headline respira na zona calma do céu/mar e o prato de frutos do mar ancora a base, de modo que lugar e sabor se leiam como uma coisa só.",
 "mensagem": "Quem vê sente que ali não é 'mais um quiosque' — é um lugar com identidade, onde o mar, a comida e o momento têm endereço na memória.",
 "linguagem": "Editorial premium com fotografia cinematográfica de fim de tarde.",
 "negativos": "Sem banda/bloco de cor opaco, sem filete curvo atravessando a cena (dispositivo da referência), sem botão/pill/card, sem sombra pesada em texto, sem filtro colorido sobre a foto, sem saturação HDR, sem pessoas com anatomia artificial, sem fachada inventada, sem céu entupido de texto.",
 "assinatura": "Nome 'Quiosque Dumare' em Cormorant Garamond no rodapé esquerdo, ancorado por filete dourado curto e ponto de acento — assinatura tipográfica, sem logo inventado.",
 "composicao": "Foto sangrando em tela cheia 1:1. Terço superior esquerdo é zona calma (céu/mar desfocado) e recebe a headline-herói; o prato de frutos do mar vive no terço inferior direito como ponto focal. Nenhuma banda opaca — apenas um gradiente fotográfico naturalíssimo do céu dá legibilidade. Assinatura e micro ancoram o rodapé esquerdo com um filete curto de acento.",
 "fotografia": "Enquadramento aberto com prato de frutos do mar (camarões/polvo em cerâmica artesanal) em primeiro plano no terço inferior direito, taça desfocada à esquerda; mar e horizonte ao fundo. 50mm, olho-a-olho levemente mergulhado, profundidade de campo rasa (f/2.8), luz natural suave de fim de tarde justificada pela orla, temperatura levemente quente mas real, textura autêntica do alimento, tratamento c",
 "hierarquia": "1) headline no céu; 2) prato; 3) assinatura da marca no rodapé; 4) micro-linha de atributos.",
 "tipografia": "Headline em Cormorant Garamond 500, escala display ~86px, 'praia' em itálico 600 como ênfase dentro da frase, quebra em 2 linhas com ritmo. Assinatura 'Quiosque Dumare' em Cormorant Garamond 500 ~30px. Micro em Manrope 300, caps suaves com tracking aberto, ~15px.",
 "ponto_focal": "Prato de frutos do mar no terço inferior, com taça desfocada ao lado dando profundidade.",
 "referencias": "IG1/IG2/IG3 inspiram o prato e a cerâmica e o drink; IG4 inspira a atmosfera externa e luz do ambiente. Nenhuma substitui referência manual (não há REF manual). Composição gerada respeitando produtos e ambiente reais sem inventar fachada.",
 "refs_design": [
  {
   "id": "4f26095c-a409-4760-bfe8-a0034e49ce58",
   "nome": "O Sabor Mora nos Detalhes (Maré Cozinha)",
   "papel": "principal",
   "score": 7,
   "motivo": "nicho \"restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com músi\", densidade media"
  },
  {
   "id": "b9ffe5cc-3142-4890-9ffc-1465850860df",
   "nome": "Sabor do Mar com Estilo Carioca",
   "papel": "complementar",
   "score": 7,
   "motivo": "nicho \"restaurante de frutos do mar + bar de praia; subnicho: gastro‑beach bar com músi\", densidade media"
  }
 ],
 "plano_grafico": "Nenhum painel opaco — somente um filete fino horizontal de acento (#efb970) de ~60px ancorando a assinatura, mais um pequeno ponto de acento. A legibilidade vem da zona calma real da foto, não de bloco de cor.",
 "elementos_graficos": "Filete curto dourado (#efb970) sob a assinatura como ancoragem; ponto de acento entre marca e micro. Nada além disso."
}
```

---

## 18. ⭐ PROMPT FINAL ENVIADO AO MODELO DE IMAGEM

Reconstruído via `compileImagePrompt(brief persistido)` — **saída byte a byte idêntica a `meta.ad_briefing`** (ver `compile-verification.txt`). Este É o prompt real:

```
Peça publicitária 1080×1080 px, proporção 1:1 quadrada para Quiosque Dumare — design gráfico profissional, não fotografia com texto sobreposto.

CONCEITO: A praia como endereço afetivo: a headline respira na zona calma do céu/mar e o prato de frutos do mar ancora a base, de modo que lugar e sabor se leiam como uma coisa só. — Quem vê sente que ali não é 'mais um quiosque' — é um lugar com identidade, onde o mar, a comida e o momento têm endereço na memória.

COMPOSIÇÃO: Foto sangrando em tela cheia 1:1. Terço superior esquerdo é zona calma (céu/mar desfocado) e recebe a headline-herói; o prato de frutos do mar vive no terço inferior direito como ponto focal. Nenhuma banda opaca — apenas um gradiente fotográfico naturalíssimo do céu dá legibilidade. Assinatura e micro ancoram o rodapé esquerdo com um filete curto de acento. Ponto focal: Prato de frutos do mar no terço inferior, com taça desfocada ao lado dando profundidade.. Leitura: 1) headline no céu; 2) prato; 3) assinatura da marca no rodapé; 4) micro-linha de atributos..

FOTOGRAFIA: Enquadramento aberto com prato de frutos do mar (camarões/polvo em cerâmica artesanal) em primeiro plano no terço inferior direito, taça desfocada à esquerda; mar e horizonte ao fundo. 50mm, olho-a-olho levemente mergulhado, profundidade de campo rasa (f/2.8), luz natural suave de fim de tarde justificada pela orla, temperatura levemente quente mas real, textura autêntica do alimento, tratamento c Referências: IG1/IG2/IG3 inspiram o prato e a cerâmica e o drink; IG4 inspira a atmosfera externa e luz do ambiente. Nenhuma substitui referência manual (não há REF manual). Composição gerada respeitando produtos e ambiente reais sem inventar fachada.

LINGUAGEM: Editorial premium com fotografia cinematográfica de fim de tarde.. Estrutura gráfica: Nenhum painel opaco — somente um filete fino horizontal de acento (#efb970) de ~60px ancorando a assinatura, mais um pequeno ponto de acento. A legibilidade vem da zona calma real da foto, não de bloco de cor.. Elementos: Filete curto dourado (#efb970) sob a assinatura como ancoragem; ponto de acento entre marca e micro. Nada além disso..

TIPOGRAFIA: Headline em Cormorant Garamond 500, escala display ~86px, 'praia' em itálico 600 como ênfase dentro da frase, quebra em 2 linhas com ritmo. Assinatura 'Quiosque Dumare' em Cormorant Garamond 500 ~30px. Micro em Manrope 300, caps suaves com tracking aberto, ~15px. Assinatura: Nome 'Quiosque Dumare' em Cormorant Garamond no rodapé esquerdo, ancorado por filete dourado curto e ponto de acento — assinatura tipográfica, sem logo inventado.. Cores: Texto da headline em fundo_claro #ecf3f9 sobre o céu (contraste >3:1 na zona clara-escura da foto). Assinatura também em #ecf3f9. Filete e ponto de acento em destaque #efb970 (escasso, intencional). Micro em #ecf3f9 a 80% opacidade. Nenhum filtro colorido sobre a foto..

TEXTOS EXATOS (reproduzir com fidelidade):
Título: "Aqui a praia tem endereço." — Cormorant Garamond 500 display na zona calma do céu; 'praia' em itálico 600 como ênfase; quebra em 2 linhas; cor #ecf3f9
Assinatura da marca: "Quiosque Dumare" — Cormorant Garamond 500 ~30px, rodapé esquerdo, filete dourado curto acima
micro: "frutos do mar · música ao vivo · mar de frente" — Manrope 300 ~15px, tracking aberto, #ecf3f9 80%, abaixo da assinatura

Sem CTA — a peça é institucional/editorial.

RESTRIÇÕES: texto exato sem erros ortográficos; itálico no máximo em um papel; sem sombra/contorno/gradiente/3D nos textos; fotografias reais mantêm suas cores (sem tonalizar o produto); elementos gráficos e textos usam só cores da paleta aprovada; sem mockup, sem interface de app, sem marca d'água. Não pode conter: Sem banda/bloco de cor opaco, sem filete curvo atravessando a cena (dispositivo da referência), sem botão/pill/card, sem sombra pesada em texto, sem filtro colorido sobre a foto, sem saturação HDR, sem pessoas com anatomia artificial, sem fachada inventada, sem céu entupido de texto..
CANVAS: 1080×1080 px, proporção 1:1 quadrada.
Textos (exatos): {"elementos":[{"id":"titulo","funcao":"gancho","texto":"Aqui a praia tem endereço.","prioridade":1,"tratamento":"display","obrigatorio":false},{"id":"assinatura","funcao":"assinatura","texto":"Quiosque Dumare","prioridade":2,"tratamento":"destaque","obrigatorio":false},{"id":"micro","funcao":"micro","texto":"frutos do mar · música ao vivo · mar de frente","prioridade":3,"tratamento":"micro","obrigatorio":false}]}
Requisitos finais: peça publicitária final (nunca mockup/UI/template);
tipografia integrada à composição com hierarquia clara; ortografia
perfeita em pt-BR; margens seguras (nada encostado na borda).
Economia verbal: somente os textos listados — nenhum selo, badge, botão ou texto extra inventado. Nada de botões 3D, cards ou caixas de interface: o CTA (se houver) é tratado tipograficamente.
NÃO inclua logotipo, símbolo ou marca d'água nenhum.
REFERÊNCIAS DE IMAGEM anexadas (na ordem enviada):
IMAGEM 1: espécime da tipografia da marca — aparência das letras; NÃO copie textos nem layout dele
IMAGEM 2: foto real do estabelecimento (Instagram) — referência de ambiente/produtos/identidade; inspire-se, não copie literalmente, NUNCA substitui referência manual
IMAGEM 3: foto real do estabelecimento (Instagram) — referência de ambiente/produtos/identidade; inspire-se, não copie literalmente, NUNCA substitui referência manual
IMAGEM 4: foto real do estabelecimento (Instagram) — referência de ambiente/produtos/identidade; inspire-se, não copie literalmente, NUNCA substitui referência manual
IMAGEM 5: foto real do estabelecimento (Instagram) — referência de ambiente/produtos/identidade; inspire-se, não copie literalmente, NUNCA substitui referência manual
Siga a função indicada para cada imagem; estilo e ambiente não definem o protagonista.
Não pode conter: Sem banda/bloco de cor opaco, sem filete curvo atravessando a cena (dispositivo da referência), sem botão/pill/card, sem sombra pesada em texto, sem filtro colorido sobre a foto, sem saturação HDR, sem pessoas com anatomia artificial, sem fachada inventada, sem céu entupido de texto..
```

---

## 19. Payload ao provedor

```json
{
 "tentativa_1": {
  "endpoint": "POST https://openrouter.ai/api/v1/images",
  "body": {
   "model": "openai/gpt-image-2.6-sunburst",
   "prompt": "<ver 17-PROMPT-FINAL-IMAGEM.txt>",
   "output_format": "png",
   "aspect_ratio": "1:1",
   "quality": "high",
   "input_references": [
    {
     "type": "image_url",
     "image_url": {
      "url": "<typo-spec.png — espécime tipográfico>"
     }
    },
    {
     "type": "image_url",
     "image_url": {
      "url": "<ig-5.jpg — prato/bebida/ambiente>"
     }
    },
    {
     "type": "image_url",
     "image_url": {
      "url": "<ig-8.jpg — produto/prato/ambiente>"
     }
    },
    {
     "type": "image_url",
     "image_url": {
      "url": "<ig-2.jpg — prato/produto>"
     }
    },
    {
     "type": "image_url",
     "image_url": {
      "url": "<ig-6.jpg — pessoa/ambiente>"
     }
    }
   ]
  },
  "notas": [
   "refs enviadas como input_references com URLs públicas — imagens REAIS, não descrições",
   "sem seed/temperatura (não suportados pelo endpoint /images)",
   "fallback silencioso: orImagesCall → orChatImageCall se /images falhar; candidatos seguintes: google/gemini-3-pro-image → google/gemini-nano-banana-2.1 (não usados — sunburst respondeu)"
  ]
 },
 "tentativa_2": {
  "mesma_estrutura": "edição via editArtImage — prompt = \"You are editing an existing advertising design. Apply ONLY these corrections...\" + [instrução redesign + fixes (não persistidos) + slTexts]; input_references[0] = arte da a1, depois as 5 refs"
 },
 "tentativa_3": {
  "mesma_estrutura": "edição — input_references[0] = arte da a2 (a entregue)"
 },
 "resolucao_recebida": "1024×1024 PNG (b64 → uploadado a site-assets/social/.../gen/*-s0aN.png)",
 "custo_registrado_total": 0.3087
}
```

---

## 20. Avaliação multimodal

- Modelo: google/gemini-3.1-pro-preview (vision: arte + refs + digests)
- Prompt usado (rubrica V1 — **BUG**): ver `20-REVIEW-PROMPT.txt`
- Prompt v3 que DEVERIA ter sido usado: `review-prompt-v3-intended.txt`
- Payload: `21-REVIEW-PAYLOAD.json` · Respostas (parse persistido):```json
[
 {
  "image": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/gen/73879f81-4-s0a1.png",
  "score": 4.55,
  "slide": 1,
  "attempt": 1,
  "critical": [],
  "strategy": "redesign"
 },
 {
  "image": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/gen/73879f81-4-s0a2.png",
  "score": 5.9,
  "slide": 1,
  "attempt": 2,
  "critical": [],
  "strategy": "detail"
 },
 {
  "image": "https://ruisoxcbuiuktffsqcro.supabase.co/storage/v1/object/public/site-assets/social/a3becd5a-4477-4f95-af4d-17a4cf32698a/gen/73879f81-4-s0a3.png",
  "score": 4.55,
  "slide": 1,
  "attempt": 3,
  "critical": [
   "Excesso de elementos gráficos e tipográficos que dão a impressão de poluição verbal.",
   "Hierarquia de texto não é organizada, dificultando a leitura.",
   "Não atinge a sofisticação esperada na comunicação visual."
  ],
  "strategy": "detail"
 }
]
```

**BUG CONFIRMADO:** prompt_v=v4 → rubrica V1 × parser V3 → `diagramacao`(15%) e `fidelidade_refs`(10%) zeram → nota = média ponderada × 0.75. **5.9 exibido ≈ 7.8 real.**

---

## 21. Tentativas (a1→a3)

- **a1** gen inicial: luz do dia, nota 4.55 (real ~6.1) → estratégia redesign
- **a2** edição: golden hour, nota 5.9 → **ENTREGUE**
- **a3** edição detail: mais elementos → 4.55, 3 críticas (poluição/hierarquia) — deteriorou
- Seleção: max score = a2 ✓
- Imagens em `images/`: tentativa-a1.png, final-s0a2.png, tentativa-a3.png

---

## 22. Memória criativa

```

```

---

## 23. Modelos e custos

- Copy: claude-sonnet-4.6 · AD: claude-opus-4.8 (temp 0.4) · Imagem: gpt-image-2.6-sunburst · Review: gemini-3.1-pro · Layerize: vision
- **Custo total registrado: US$0.3087** (gen + 2 edições + 3 reviews + layerize; granularidade por etapa não persistida)

---

## 24. Problemas confirmados

1. **Régua v1×v3** — nota ×0.75 (pipeline.ts:1644×1774)
2. **Memória criativa morta** — select coluna inexistente (pipeline.ts:1145)
3. **Design-refs ao avaliador, não ao gerador** — avaliador cobra fidelidade a refs que o gerador não viu
4. **Design research externo** falhou silenciosamente
5. **Brutos não persistidos** — copy/AD/fixes impossíveis de auditar
6. **Edição "detail"** tende a adicionar elementos → a3 piorou
7. **Paleta da marca sub-representada** — digest sugere, não obriga; arte saiu dourada, não turquesa/coral

---

## 25. Respostas às 18 perguntas

1. **Solicitação:** gerar 1 arte feed 1:1, modo premium, ig_refs, sem prompt/ refs manuais
2. **Contexto usado:** lead verificado + diagnóstico inferido + brand kit v4 + 4 fotos IG + espécime (memória criativa falhou)
3. **Copywriter:** system+user nas seções 11-12
4. **AD:** system+user nas seções 14-15
5. **Creative Brief:** seção 17
6. **Prompt exato ao gerador:** seção 18 (byte-validado)
7. **Imagens ao modelo:** espécime + ig-5,8,2,6 (design-refs NÃO)
8. **Modelo:** openai/gpt-image-2.6-sunburst via /api/v1/images
9. **Parâmetros:** output png, 1:1, quality high, 5 input_references, sem seed/temp
10. **Brand Kit interpretado?** parcialmente — tipografia imitada (não real), paleta pouco integrada
11. **Design-refs como imagens ao gerador?** NÃO — descartadas por capacidade (ao avaliador sim)
12. **Perdas de info?** sim — memória, design research, design-refs ao gerador, brutos não persistidos
13. **Instruções excessivas/contraditórias?** prompt v4 longo + alvo 9 + edição "detail" genérica adiciona poluição
14. **Limitação da criatividade?** moderada — schema do brief e digests são estruturados mas o AD tem liberdade de conceito
15. **Avaliador influenciou?** sim — decidiu redesign na a1 e rejeitou a3; com régua errada, distorceu notas/decisões
16. **Refinamento melhorou?** a2 sim (redesign), a3 não (detail adicionou poluição)
17. **Custo:** US$0.3087
18. **Hipóteses vs benchmarks:** (a) tipografia desenhada≠fonte real — gap nº1; (b) paleta da marca ausente; (c) régua deflacionada mascara progresso; (d) memória morta impede aprendizado criativo