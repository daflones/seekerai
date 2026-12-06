# Intelligent Layer Engine + Design Copilot V1 — Relatório de implementação

Branch: `feature/intelligent-layer-editor` · Checkpoint: tag `pre-layer-editor` (ddfc23b)
Referência arquitetural: ReDesign (github.com/jintae-00/ReDesign @ `5023ec3`), clonado em `%TEMP%\redesign`.

## O que o ReDesign faz — e como foi adaptado (sem GPU, sem novas chaves)

| ReDesign (Python/LangGraph) | Adaptação SeekerAI (TypeScript) |
|---|---|
| `router_vlm` — VLM decide ação por camada | `analyzer.ts` — 1 chamada `visionDescribe` devolve árvore de elementos (bbox %, tipo, papel, editabilidade, tipografia) |
| `registry.py` — tool registry (OCR, GDINO, SAM2, LaMa, vtracer) | `commands.ts` — 15 comandos tipados zod-validados aplicados como transação pura |
| `stack_manager` — árvore pai/filho front-to-back | `ArtElement[]` ordenados fundo→frente + `spec_editavel` como documento de camadas |
| `finalize_text`/`finalize_obj` + inpaint (LaMa/ObjectClear) | rota `/editor/extract` — texto→camada nativa, raster→recorte sharp, fundo reconstruído por `editArtImage` (frame pontual) |
| verification nodes (hallucination/integrity/coverage) | `verifyAnalysis` (dedup/ids, sobreposição suspeita) + `compareArtwork` (diff de pixels sharp, não-pago) |
| router VLM por camada → ação | `copilot.ts` — roteamento: pedidos locais → comandos; pedidos que exigem pixels → `generativo` despachado ao refine com confirmação |

Decisões de escopo honestas: **sem** modelos locais de segmentação (GDINO/SAM/LaMa) — a extração raster usa recorte retangular sharp (a bbox do analyzer) e a recuperação de fundo é generativa. Máscaras de forma livre ficam para o Layer Engine service (`engine_full`) quando disponível.

## Componentes entregues

### `apps/web/src/lib/social/editor/` (novo módulo)
- `capabilities.ts` — `resolveDocCaps(post)`: native/raster/partial/protected + flags. Fonte única; `layerize/route.ts` refatorado para usá-la.
- `schema.ts` — `ArtElement` (zod), `ArtAnalysis`, `CopilotCommand` (discriminated union de 15 ops), `CopilotReply`.
- `prompts.ts` — prompt do analyzer (árvore de elementos) + system/user prompts do copiloto (digest compacto de camadas).
- `analyzer.ts` — `analyzeArtwork()` via `visionDescribe` (modelo admin `social_modelo_analise` → cadeia padrão), `verifyAnalysis()` determinística, `cachedAnalysis()` por `art_url`.
- `commands.ts` — `applyCommands(spec, cmds)` puro/imutável; re-sanitiza via `sanitizeSpec` (cores inválidas descartadas).
- `copilot.ts` — `runCopilot()`: `chatText` com `prefer:"groq"` (quase grátis; modelo admin `social_modelo_copiloto` vence).
- `storage.ts` — upload de assets (`social/{uid}/editor/`, MIME por magic bytes) + fetch de bytes.
- `versioning.ts` — `pushVersion`/`pushEdit` na mesma convenção de `meta.versoes`/`meta.edicoes`.
- `verification.ts` — `compareArtwork(a,b)` score 0..1 por diff de pixels (sharp, determinístico).

### Rotas novas (todas com allowedOrigin + sessão + rate limit + ownership)
- `POST /api/social/editor/analyze` — 1 `social_text`; cache em `meta.analise` por URL (rerun grátis; `force:true` reanálise).
- `POST /api/social/editor/copilot` — **sem cobrança** (edições locais gratuitas; groq primeiro). Não persiste spec — devolve comandos que o cliente aplica; o PUT normal salva/versiona.
- `POST /api/social/editor/extract` — 1 `social_post`. Elemento→camada (texto nativo ou recorte sharp) + remoção generativa na base (`editArtImage` frame pontual) + `spec_editavel` atualizado + versão + `meta.extracoes` (idempotente). Falha de recuperação = degradação graciosa (camada sobrepõe pixels originais).
- `POST /api/social/editor/layer-edit` — 1 `social_post`. `editArtImage` no `src` da camada raster isolada → novo src + versão.

### UI (`social-editor.tsx` + `social-studio.tsx`)
- Toolbar: botão **Identificar elementos** → overlay de bboxes nomeadas sobre o canvas (`pe-elbox`), clique seleciona; cartão com tipo/editabilidade/confiança + ações **Extrair como camada** (custo indicado no hint) e **Editar com IA**.
- Nova aba do inspetor: **Copiloto** — chat com histórico (12 msgs), comandos aplicados como transação undoável (`onChange` → past/future existentes), pedidos generativos preenchem a barra "Peça uma edição" (confirmação de cobrança no fluxo normal — nada é gerado sem clique).
- Aba Conteúdo de camada de imagem: campo **Editar camada com IA** (hint de 1 crédito) → `/editor/layer-edit`.
- i18n: 17 chaves ×6 idiomas em `messages.ts`; CSS: `.pe-elbox/.pe-elcard/.pe-comsg` em `auth-ui.css`.

### Admin
- `social-ia`: whitelist + campos `social_modelo_analise` e `social_modelo_copiloto` (vazio = cadeias padrão).

## Proposta de custos (regras comerciais inalteradas — ações existentes)
- Análise: 1 `social_text` só na 1ª vez por arte (cache); reruns grátis.
- Copiloto: gratuito (locais; Groq primeiro → custo ≈ 0 para a SeekerAI).
- Extração de elemento: 1 `social_post` (custo real da chamada de imagem).
- Edição de camada: 1 `social_post`. Nenhuma ação paga dispara sem clique explícito.

## Verificação
- `tsc --noEmit`: limpo · vitest: 14/14 novos (`editor-engine.test.ts`) + suíte existente · ESLint: 0 erros (warnings pré-existentes) · `next build`: ver BUILD.log.
- Testes visuais manuais pendentes (usuário).

## Limitações conhecidas
- Sem máscaras de forma livre: recortes são retangulares (bbox); formas orgânicas dependem do `engine_full` (Qwen-Image-Layered no Layer Engine service).
- `compareArtwork` implementado mas ainda não integrado a nenhuma rota (pronto para validação de fidelidade pós-extração).
- Copiloto não recebe o id da camada selecionada (v1) — referências por nome/id listado funcionam.
