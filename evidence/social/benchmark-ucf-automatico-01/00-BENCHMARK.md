# BENCHMARK-UCF-AUTOMATICO-01 — "A Mesa Compartilhada" (APROVADO)

Primeiro teste real do UCF V1 aprovado visualmente pelo usuário.
Gerado via **"Gerar com este prompt"** (`ucf_gerar`) — reutilização
exata do snapshot do Preview, sem segunda chamada ao planner.
Este é o caminho de referência: Preview aprovado → geração do snapshot.

## IDs e rastreio

| Item | Valor |
|---|---|
| Preview (snapshot) | `ucf-mxaolum0` — 2026-12-05T17:23:40Z |
| Consumo | `consumido: true` → `1796492773880-ucf-preview.png` |
| Imagem | `social/lab/ebcf5760-…/1796492773880-ucf-preview.png` (2,8 MB) |
| Workspace | Quiosque Dumare `ebcf5760-7da3-42c2-94b4-e753ab82873a` |
| Planner | `anthropic/claude-opus-4.8` — **1 chamada** (no preview) |
| Imagem | `openai/gpt-image-2.6-sunburst` (selecionada na UI) · high · 4:5 |
| Conceito | "A Mesa Compartilhada" — ritual coletivo da refeição à beira-mar |
| Textos | "O melhor do mar se divide" / "Frutos do mar fresquíssimos, música ao vivo e a brisa de Copacabana" / "Quiosque Dumare · Posto 3" |
| Pedido | "Crie uma publicação que valorize a experiência gastronômica do Quiosque Dumare à beira-mar." |
| Referências | 4 IG pinadas na ordem: ig-5, ig-8, ig-2, ig-1 (`site-assets/ig/quiosquedumare/`) |
| Logo | OFF (guarda anti-invenção no bloco técnico) |
| Brand Kit | V24 `aprovado` (`brand_kits`, workspace Dumare) |
| Custo imagem | ~US$ 0,089 (estimativa sunburst high) + planner ~US$ 0,045 |
| Tempo imagem | ~40–45s (parâmetro do run comparativo; não gravado no consumo) |

## Configurações efetivas do workspace (snapshot do teste)

```
social_engine=ucf · social_modelo_ad=anthropic/claude-opus-4.8
social_img_premium=openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image
social_ucf_eval=0 · social_ucf_profs=0 · social_ucf_typo_spec=0
social_max_attempts=1 · social_max_refines=0
```

## Endereço usado

`Posto 3 - Av. Atlântica - Copacabana` — `leads.endereco` (dado
VERIFICADO do cadastro, rotulado `negocio_verificado`). Não é invenção
do planner — vem do lead.

## Arquivos

- `IMAGEM-ORIGINAL.png` — arte aprovada (1232×1536, 4:5)
- `SNAPSHOT-PREVIEW.json` — snapshot íntegro consumido (contexto,
  creative, prompt final, refs+ordem, permissões, modelos, params)
- `PLANNER-CONTEXTO.json` — contexto exato enviado ao planner
- `PLANNER-CREATIVE.json` — decisões criativas validadas (9 campos)
- `PROMPT-FINAL.txt` — prompt universal + bloco técnico enviado verbatim
- `BRANDKIT-V24.json` — Brand Kit V24 aprovado usado (sem edição)
- `comparativo/` — **Maré de Sabor** (lab run 17:28, plano criativo
  diferente, composição menos satisfatória como referência comparativa)

## Comparativo — por que este venceu

- "A Mesa Compartilhada": plano médio-aberto de mesa real com mãos,
  tipografia no céu/mar desfocado (espaço negativo superior),
  assinatura "Quiosque Dumare · Posto 3" — identidade completa.
- "Maré de Sabor": close gastronômico + bloco azul-petróleo no terço
  inferior, sem assinatura — legível, porém mais "template de bloco".
- NENHUMA das duas vira template obrigatório — são referências de
  comparação, não prescrição.

## Reutilização

Tag git `ucf-v1-benchmark-01` marca a implementação exata usada neste
teste (commits `4cb36fb` → `0fcf8e1` → `fead718`). Para restaurar:
`git checkout ucf-v1-benchmark-01`.
