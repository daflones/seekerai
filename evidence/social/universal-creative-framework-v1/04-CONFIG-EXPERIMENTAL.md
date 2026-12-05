# CONFIGURAÇÃO DO AMBIENTE EXPERIMENTAL — UCF V1

Workspace autorizado: **Quiosque Dumare** (`ebcf5760-7da3-42c2-94b4-e753ab82873a`)
Aplicado via merge em `preferencias.settings` (workspace-scoped — demais
usuários seguem na V4 padrão).

## Settings efetivas (2026-12-05)

```
social_engine          = "ucf"          ← novo motor na produção também
social_ucf_typo_spec   = "0"            ← sem espécime tipográfico
social_ucf_profs       = "0"            ← sem refs profissionais
social_ucf_eval        = "0"            ← sem avaliação automática
social_max_attempts    = "1"            ← uma única geração
social_max_refines     = "0"            ← sem refinamento
social_modelo_ad       = "anthropic/claude-opus-4.8"   ← planner (inalterado)
social_img_premium     = "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image"
social_modelo_review   = "google/gemini-3.1-pro-preview"
social_eval_mode       = "nunca"
social_modo_teste      = "0"
social_diag_logs       = "1"
```

Brand Kit: **V24 aprovado** (inalterado) — Cormorant Garamond + Manrope,
paleta #00AC88 #00737E #EFB970 #172D43 #ECF3F9 #1D2227.

## Primeiro experimento previsto (§21D)

Formato 4:5 · refs ig-5/8/2/1 (mesmo seletor por score) · sunburst
high · 1 geração · eval OFF · refino OFF · planner opus-4.8
(inalterado conforme §21 — não trocar o modelo de planejamento).

## Como testar

1. **Preview sem gastar imagem** (`/admin/social-ia` → lab → modo
   "UCF V1 — automático" ou "UCF V1 — criativo fixo"):
   botão "Preview do prompt" → estimativa → confirmar → exibe prompt
   universal, técnico, validações, resposta do planner, refs e payload
   previsto. `ucf_fixture` custa $0 (sem planner).
2. **Geração UCF** — lab modo "UCF V1 — automático" → Estimar →
   Confirmar e gerar.
3. **Produção** — posts do Dumare já usam engine=ucf (1 slide, modo gen;
   carrossel/layers/refs protegidas → V4 automático).

## Restauração

```
social_engine = "v4"     → volta à V4 em runtime (sem redeploy)
social_engine = "intent" → volta à Creative Intent Engine V1
```
Código: `git revert` do commit UCF — todos os motores anteriores intactos.
