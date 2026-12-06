# Intelligent Layer Engine V1.1 — Relatório

Branch: `feature/intelligent-layer-editor` · Base preservada: `2a338a2` + tag `snapshot-intelligent-layer-editor`.
Escopo: correções estruturais dos bugs encontrados no teste real ("Quiosque Dumare") — sem reescrita, sem merge em main.

## O que mudou

### 1. Recuperação tipográfica real (não só conteúdo)
- `editor/schema.ts`: `ArtElement` ganhou `grupo`, `ordem_z`, `rotacao`, `estilo` (normal/itálico/obliquo), `espacamento` (tracking px @1080), `entrelinhas` (razão), `contorno`, `sombra`, `fonte_sugerida`, `fontes_alternativas`.
- `editor/prompts.ts` (`analyzerPrompt`): exige tipografia completa por texto — glifos reais (cor), peso, estilo, tracking, entrelinha, sombra/contorno, família do catálogo + alternativas. Estilos mistos → elementos separados do mesmo `grupo`. Recebe `BrandCtx` (kit + copy UCF + catálogo) como pista — a imagem manda.
- `editor/analyzer.ts` (`mapFontToCatalog`): casa `fonte_sugerida`/alternativas com `ART_FONTS` por substring normalizado (fontstyle_reconstruct).
- `layers.ts` `ArtLayer`: `font`, `italic`, `lineHeight`, `letterSpacing`, `textShadow`, `rotation`, `group`, `elementId` (+ sanitize).
- `fonts.ts`: baixa variantes **itálicas** (`ital,wght@0,…;1,…`); `LoadedFont.style`.
- `render.tsx`/`social-slide-dom.tsx`: `fontStyle` + `textShadow` no PNG e no preview DOM.
- Rota `extract`: camada texto carrega TODA a tipografia estimada; contorno (não renderizável) vira aviso honesto em vez de falsidade.

### 2. Copiloto honesto (§30)
- `copilotSystemPrompt`: separa CAMADAS REAIS (ids válidos) × ELEMENTOS DETECTADOS (ainda no raster — nunca camada). Proíbe inventar ids e afirmar conclusão de algo que é só proposta.
- `copilot.ts` (`runCopilot`): executa `applyCommands` de verdade; `ok`, `aplicados`, `ignorados` na resposta. Falha total (ids inventados) → mensagem honesta + roteia `extracao` (elemento detectado selecionado) ou `generativo`. Nunca afirma sucesso sem aplicação.
- `copilotReplySchema`: novo campo `extracao {elementoId, motivo}`.
- Seleção rica (`selecao {layerId, elementId, nomes}`) + `BrandCtx` chegam ao prompt.

### 3. Extração individual e agrupada + consecutiva
- `POST /api/social/editor/extract` aceita `elementoIds[]` (máx. 8): **uma** chamada generativa remove todas as regiões (grupo sai num crédito).
- Extrações consecutivas: o inpaint parte do fundo já recuperado em `spec_editavel` (a 2ª extração nasce do resultado da 1ª); o recorte usa sempre os pixels originais.
- Honestidade: já-extraídos são pulados (idempotência); fundo → 409; sem camada real → 422 + refund; recuperação divergente (verificação) → mantém fundo anterior com aviso.
- `meta.extracoes` (máx. 40) rastreia el_id → layer_id, `recuperado`.

### 4. Verificação integrada
- `verifyAnalysis` (dedup ids + sobreposições suspeitas) já existia.
- Novo: `compareArtwork` (diff médio de pixels, 256², sharp) rejeita fundo recuperado com `score < 0.5` — a arte nunca é destruída por uma remoção que fugiu.

### 5. Original sempre preservado
- `pushVersion`: v0 ("original") nunca sai do histórico — o limite de 10 protege só as recentes (§35). `post.images` e `post.spec` continuam intocados: resultado vive em `meta.spec_editavel`.

### UI / i18n
- `social-editor.tsx`: botão "Extrair grupo" (quando o elemento tem `grupo` com >1 membro), `sendCo` envia slide + seleção real ao copiloto, mensagens do copiloto podem carregar botões de ação (`CopilotAct`).
- `social-studio.tsx`: `extrairElemento(ids[])`, `copilotAct` (extrair → rota; gen → preenche barra de edição), avisos da extração viram mensagem do copiloto, propostas `extracao`/`generativo` viram botões.
- `messages.ts`: `elExtractGroup`, `coPropExtract`, `coActExtract`, `coActGen` × 6 idiomas.
- Novo `editor/context.ts` (`loadBrandCtx`): kit aprovado (fontes/paleta) + copy UCF + catálogo → analyze e copilot.

## Verificação
- `tsc --noEmit -p apps/web`: limpo.
- `vitest editor-engine.test.ts`: 16/16 (novos: mapFontToCatalog, pushVersion v0).
- ESLint nos arquivos tocados: 0 erros (5 warnings `<img>` pré-existentes fora do diff).
- Build Next: ver saída ao lado.

## Não coberto nesta etapa
- `contorno` (stroke de texto) detectado mas não renderizável — reportado como aviso.
- Teste real em dev server fica com o usuário (chamadas pagas fora do dev).

## Correção de regressão — identificação V1.1 (teste Dumare)

### Causa raiz (auditoria forense em `meta.analise`, sem chamada paga)
- `1c2436ee` (ts …906, **pós-V1.1**): `meta.analise` persistiu **2 elementos** — só "plato de comida" + fundo. Análises anteriores (`0fbcf60c`, `4354214b`) tinham 4–5 elementos **com textos e fontes**, mesmo modelo (`openai/gpt-4o-mini`).
- Os elementos sumiram **na geração**, não na validação: o schema já era tolerante por elemento e toda tipografia é opcional. O prompt V1.1 tornou a tipografia "obrigatória" por texto + "não invente certeza" → o modelo preferiu omitir os textos a produzir propriedades incertas, regredindo para descrição do objeto.
- Limitação declarada: resposta bruta, finish_reason e tokens não eram persistidos nem expostos por `visionDescribe` — agora são (ver abaixo).

### Correção
- **`analyzerPrompt` reescrito em 2 etapas numa chamada**: Etapa A — inventário completo (topo/centro/base, frente/fundo, overlays, grupos tipográficos, filetes/ornamentos, fotos, fundo; "decomposição de design ≠ reconhecimento de objetos"); Etapa B — enriquecimento por tipo (tipografia completa só para textos, *best effort*). **Regra de ouro: propriedade incerta nunca elimina o elemento — omite-se a propriedade.** "Peça profissional quase sempre tem 4+ elementos; texto visível ⇒ elementos texto."
- `maxTokens` 3200 → 4096 (evita JSON truncado com inventário + tipografia).
- **`verifyAnalysis` com cobertura**: copy UCF esperada sem texto detectado → aviso de omissão; ≤1 elemento não-fundo → "cobertura baixa"; área coberta <6% → aviso. UCF é alerta, nunca inventa elemento.
- **Cache versionado**: `ANALYZER_V = 2` gravado em `meta.analise.an_v`; caches antigos (sem `an_v`) não são servidos como análise nova — reanálise só ocorre no clique do usuário, nunca automática.
- **Diagnóstico admin em `meta.analise.diag`**: recebidos/validados/descartados, por tipo (textos/gráficos/fotos), modelo, `an_v`; `raw` = resposta bruta truncada a 3.000 chars. Tokens/finish_reason indisponíveis — `ChatResult` não expõe usage.
- **Frontend**: lista discreta de todos os elementos (`.pe-ellist`/`.pe-elchip`) com contagem total e seleção independente de sobreposição; não se confunde com camadas editáveis.

### Testes de regressão (mockados, sem chamadas pagas) — 24/24
Texto sem tipografia sobrevive; fonte desconhecida + peso "999" → clamp (não descarte); estilos mistos no mesmo grupo; resposta parcialmente válida; omissão tipográfica → aviso; objeto único → cobertura baixa; cache v1 → stale; dedup/sobreposição (existentes).

### Limitações restantes
- `gpt-4o-mini` pode subdecompor peças muito densas — o aviso de "análise possivelmente incompleta" é a trilha honesta; rerun é manual (1 crédito).
- Finish reason/tokens: sem exposição no provider atual.
- Contorno tipográfico detectado permanece não-renderizável (aviso).

## V1.2 — Simplificação da decomposição e prioridade tipográfica

### Causa do bug "texto extraído como imagem"
`"Agora a brasa também é nossa"` virou camada imagem porque a rota encaminhava para recorte sharp qualquer elemento com `editabilidade !== "tipado"` ou `texto` ausente — classificação imperfeita do modelo bastava para o texto cair no recorte retangular (com fundo junto).

### Correções
- **`editor/routing.ts` (novo, puro/testável)** — `extractionRoute(el)` decide pela natureza, não pela editabilidade: texto → `text` (conteúdo ausente → `generative`, nunca recorte); forma → `shape` nativa (line/pill/circle/rect por geometria+papel); logo → asset oficial do workspace; efeito → `refuse` (é propriedade); foto/pessoa/produto/fundo → `generative` (edição com IA existente — sem falsos "recortes").
- **Rota `extract` reescrita**: sem mais crop sharp para texto; só camadas nativas; `todosTextos` (§8) — "Transformar textos em camadas" converte TODOS os textos numa única chamada generativa (1 crédito); lote `elementoIds` preservado; extrações consecutivas mantidas.
- **Verificação por região §9** (`regionCheck`): o interior dos bboxes precisa ter mudado (≥4 MAD) e a arte não pode divergir catastroficamente (>45 fora). Falha de recuperação → NADA criado + refund + sugestão de IA (fim da camada sobre texto original).
- **Prompt especializado** (§5): engine de reconstrução gráfica, não detecção de objetos; fotografia = UM elemento composto para edição generativa; "TEXTO SEMPRE 'tipado'"; regra de ouro preservada; Brand Kit + UCF + catálogo intactos.
- **Copiloto §11**: Caminho A (camada real → comandos), B (texto rasterizado → extracao OU generativo), C (foto/produto/pessoa/cenário → generativo direto, nunca extracao).
- **UI §12**: botão "Transformar textos em camadas (N)" na toolbar; overlay só de elementos gráficos (texto/forma/logo/efeito — fotos não poluem o canvas); card por rota — foto/produto só tem "Editar com IA" que semeia a barra de refine; custo "1 crédito" nos hints.

### Testes — 32/32 (mockados)
Texto raster/tipado → `text`; texto sem conteúdo → `generative` (nunca recorte); foto→`generative`; forma fina→`line`, selo→`pill`; efeito→`refuse`; logo→`logo_asset`; `batchTextIds`; `regionCheck` com PNGs sintéticos (região alterada→removido, idêntica→falha).

### Limitações restantes
- `catastrophic` (outside MAD >45) é conservador — modelos regeneram pixels fora da região; acima de 25 vira aviso "revise visualmente".
- Logo depende de `social_assets tipo=logo` existir; sem asset → aviso + IA.
- Contorno tipográfico segue não-renderizável (aviso).

## Rollback
`git checkout 2a338a2` ou tag `snapshot-intelligent-layer-editor` — a branch segue em `feature/intelligent-layer-editor`, sem merge.
