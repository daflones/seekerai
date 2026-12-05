# Pipeline real da geração (job e827667f, 2026-12-05 02:52→02:58)

Fluxograma das etapas efetivamente executadas. Arquivo/função e modelo por etapa.

```
UI "Gerar 1 arte" (social-studio.tsx)
  └─ POST /api/social/posts {modo:"premium",count:1,formats:[1080×1080],ig_refs:true,usar_logo:"nao"}
      └─ createGenerationJob → social_jobs (valida plano/limites) → runGenerationJob (pipeline.ts)
          ├─ [ASSETS] social_assets do workspace → logo×37 (URL completa)
          ├─ [POOL]  = 37 assets + 10 ig_media + foto do lead (48 total)
          ├─ [IG-REF] classifyIgRefs — 10 ig_media; cache cobriu todas (social_ig_ref_cache)
          │           → selecionadas ig-5, ig-8, ig-2, ig-6 (ig-10 pulada por scoring; 5ª vaga)
          ├─ [DESIGN-LIB] reflibrary: approved refs → digest + selectDesignRefs → scores 7/7
          │           → manifesto marca ambas destino:"descartada" (capacidade esgotada)
          ├─ [DESIGN-RESEARCH] researchDesignRefs → null (sem_analise) — falha silenciosa
          ├─ [LEAD] leads + social_diagnostics (nicho/subnicho/publico/posicionamento)
          ├─ [BRAND-KIT] social_brand_kits v4 → typoDigestForAD + colorDigestForAD
          ├─ [TYPO-SPEC] typographySpec → PNG renderizado (sharp, 30KB) — foi input_references[0]
          ├─ [MEMÓRIA] creativeMemory → ERRO silencioso (coluna `copy` inexistente) → memoria_usada:false
          ├─ [COPY] copywriter anthropic/claude-sonnet-4.6 (system+user em 10/11)
          │           → objetivo/conceito/caption/hashtags/direcao/textos (bruto NÃO persistido)
          ├─ [AD] adSystemV4 + user (13/14) via anthropic/claude-opus-4.8, temp 0.4
          │           → parseCreativeBrief → creative_brief (16) — tentou 3 conceitos, escolheu ad_escolhido
          ├─ [COMPILE] compileImagePrompt → PROMPT-FINAL (17) — byte-validado
          ├─ [GEN a1] POST /api/v1/images openai/gpt-image-2.6-sunburst, 5 input_references
          ├─ [REVIEW a1] google/gemini-3.1-pro — rubrica V1 (BUG), parseReviewV3 → 4.55 (limitada a redesign)
          ├─ [EDIT a2] editArtImage — arte a1 + refs, instrução redesign → 5.9 (nova review)
          ├─ [EDIT a3] editArtImage — arte a2 + refs, instrução detail → 4.55 (3 críticas)
          ├─ [BEST] melhor = a2 (5.9) → arte final 1024×1024
          ├─ [LAYERIZE] spec_editavel (vision) → 4 textos + base jpg (habilita "tornar editável")
          ├─ [POST] social_posts insert — images[final], caption, qualidade=5.9, meta completa
          └─ [JOB] modelo: trail copy sonnet-4.6 / ad opus-4.8 / img sunburst / review gemini-3.1-pro
```

## Etapas possíveis NÃO executadas

- **Refs manuais**: nenhuma enviada (`refs` ausente no input) — pools manual/protegidas vazios.
- **Composite**: desligado (feature revertida no commit be348a0).
- **Refinamentos pós-nota**: `social_max_refines=2` mas o loop de refinamento separado não rodou — as "tentativas" 2-3 foram edições dentro do loop de tentativas (a2/a3), não o estágio `refinamento`.
- **Reavaliação de refino**: `reavalia_refino` configurado, mas sem estágio de refino → n/a.
- **Design refs ao gerador**: selecionadas mas descartadas por capacidade (ver 09).

## Perdas de informação confirmadas

| Onde | Perda |
|---|---|
| `pipeline.ts:1145` | memória criativa inteira (query falha) |
| `researchDesignRefs` | digest de refs externas da web |
| `planReferences` | 2 design-refs ao gerador (descartadas por capacidade) |
| copy/AD/fixes brutos | não persistidos (meta guarda só derivados) |
| `pipeline.ts:1644` | rubrica v1 × parse v3 → nota ×0.75 |

## Fluxo por arquivo

`apps/web/src/app/api/social/posts/route.ts` → `jobs.ts` (createGenerationJob) → `pipeline.ts` (runGenerationJob: pool/refs/leads/brandkit/copy/AD/compile) → `artgen.ts` (orImagesCall, editArtImage, reviewPrompt/reviewPromptV3, parseReviewV3) → `layers.ts`/`typoSpec` (renderização local) → `social_posts`.
