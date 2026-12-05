# UNIVERSAL CREATIVE FRAMEWORK V1 — UCF V1

Motor universal de construção de prompts artísticos, derivado do prompt
manual aprovado no Benchmark SeekerAI 1. Implementado 2026-12-05.

## Separação de responsabilidades (§4)

```
┌─────────────────────────────────────────────────────────────┐
│ IDENTIDADE E CONTEXTO OFICIAL  →  inseridos pelo CÓDIGO        │
│  marca, categoria, negócio verificado, posicionamento,         │
│  personalidade, tom de voz, fontes+aparência, paleta HEX,      │
│  formato, refs+permissões, textos/logo autorizados             │
├─────────────────────────────────────────────────────────────┤
│ INTELIGÊNCIA CRIATIVA  →  planner (1 chamada de texto)         │
│  objetivo_comunicativo, conceito_criativo, sensacao_desejada,  │
│  direcao_artistica, direcao_visual, textos_da_arte,            │
│  orientacao_das_referencias, legenda, hashtags                 │
└─────────────────────────────────────────────────────────────┘
              │                          │
              ▼                          ▼
      ucfTypoIdentity()          parseUcfResponse()
      ucfPaletteIdentity()       validateUcfPlan()  ← §18
              │                          │
              └──────────┬───────────────┘
                         ▼
        buildUniversalCreativePrompt()   ← §5/§17, condicional
              + ucfTechBlock()           ← §16 (logo/texto guards)
                         ▼
                  prompt_enviado → modelo de imagem (1 geração)
```

A identidade NÃO depende mais do planner decidir ecoá-la — as famílias
tipográficas e os HEX entram direto no prompt final via builder.
Conflitos criativos com a identidade são bloqueados/corrigidos por
`validateUcfPlan` ANTES de qualquer geração paga.

## Arquivos

- `apps/web/src/lib/social/ucf-engine.ts` — motor completo
  (UCF_PLANNER_SYSTEM, ucfPlannerUserPrompt, parseUcfResponse,
  ucfTypoIdentity, ucfPaletteIdentity, buildUniversalCreativePrompt,
  ucfTechBlock, validateUcfPlan, ucfRefLine, ucfBenchmarkCreative).
- `apps/web/src/lib/social/pipeline.ts`
  - `ucfContext()` — preparação de contexto COMPARTILHADA (§19):
    verificado × inferido rotulados, personalidade como conjunto,
    tom de voz completo, produtos, público, memória criativa.
  - `ucfPlanAndBuild()` — planner+parse+validação+builder+técnico,
    usado por runGenArt (produção), runArtLab e runUcfPreview.
  - `runGenArt` engine "ucf" — ramo próprio, retorna antes da V4.
  - `runArtLab` modos "ucf" e "ucf_fixture" (testes D e C do §21).
  - `runUcfPreview()` — Preview Creative Prompt (§20): monta tudo
    sem gerar imagem; fixture = zero chamada paga.
  - `runPostsJob` — `social_engine="ucf"` ativa por workspace;
    carrossel/layers/refs protegidas caem para a V4.
- `apps/web/src/lib/social/refs.ts` — fixes §14A/§14B.
- `apps/web/src/app/api/admin/social-ia/route.ts` — schema aceita
  "ucf"/"ucf_fixture" + ação "ucf_preview".
- `apps/web/src/components/admin-social-ia.tsx` — opções UCF no
  seletor + botão "Preview do prompt".

## Flags por workspace (defaults seguros)

| Setting | Default | Efeito |
|---|---|---|
| `social_engine` | `v4` | `ucf` ativa o novo caminho |
| `social_ucf_typo_spec` | `0` | espécime tipográfico no UCF |
| `social_ucf_profs` | `0` | refs profissionais no UCF |
| `social_ucf_eval` | `0` | avaliação automática pós-geração |

## Custos (estimativa)

- Planner: 1 chamada de texto (~2k in / ~2.5k out) ≈ $0.02–0.05
  (modelo via `social_modelo_ad`; custo real não retornado por
  `chatText` — limitação registrada §23).
- Geração: 1× modelo de imagem ≈ $0.083 (sunburst high).
- Preview: estimativa exibida ANTES de executar; fixture = $0.
- Total por arte: ~$0.10–0.13 (vs ~$0.31 da V4 auditada).

## Rollback

- Runtime: `social_engine="v4"` no workspace (ou "intent").
- Código: `git revert <commit-ucf>` — V1–V4 e CIE V1 intocados.

## Limitações conhecidas

- `validateUcfPlan` pega conflitos estruturais (tipografia estranha,
  HEX fora da paleta, textos×comTextos) — NÃO garante coerência
  semântica nem qualidade artística (reconhecido no §18).
- Custo do planner não é medido (chatText não devolve usage).
- Refs protegidas (sem permissão) caem para V4 — UCF não compõe.
- Preview ainda não encaminha o prompt visualizado direto à geração
  (capacidade futura prevista no §20).
