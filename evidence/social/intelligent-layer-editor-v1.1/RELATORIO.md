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

## Rollback
`git checkout 2a338a2` ou tag `snapshot-intelligent-layer-editor` — a branch segue em `feature/intelligent-layer-editor`, sem merge.
