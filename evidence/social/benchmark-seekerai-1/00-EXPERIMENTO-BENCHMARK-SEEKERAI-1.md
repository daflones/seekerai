# Benchmark SeekerAI 1 — Experimento preservado

**Status:** aprovado visualmente pelo usuário · **Nome do experimento:** Benchmark SeekerAI 1
**Quando:** 2026-12-05 ~14:18 UTC · **Workspace:** Quiosque Dumare (`ebcf5760-7da3-42c2-94b4-e753ab82873a`)
**Como foi executado:** Laboratório admin → modo `benchmark` → `acao:"lab"` → `runArtLab` (pipeline.ts ~1978)

## Resultado

| Campo | Valor |
|---|---|
| Imagem | `social/lab/ebcf5760…/1796480315251-openai_gpt-image-2.6-sunburst.png` — 1232×1536, 2.57MB |
| Modelo solicitado | `openai/gpt-image-2.6-sunburst` (único selecionado) |
| Modelo efetivo | `openai/gpt-image-2.6-sunburst` (confirmado pelo nome do arquivo — nenhum fallback) |
| Modo | `benchmark` — prompt natural verbatim, sem copywriter/AD/brief |
| Formato | Retrato 4:5 (`ASPECT_TXT.portrait` → `aspect_ratio:"4:5"`, quality `high`) |
| Tentativas | **1** — uma única chamada de geração, sem edições |
| Commit | `be348a0` + mudanças experimentais locais NÃO commitadas (lab modo benchmark) |

## Etapas executadas vs ignoradas

**EXECUTADAS:** validação sessão admin → estimativa de custo → load ws/kit/diag/lead/assets → filtro de assets (só 3 logos → zero) → `igMedia` + `selectIgReferences` (top 4 IG) → `genArtImage` 1× → upload storage → review visual (`reviewPrompt` rubrica V1 + contexto do pedido) → resposta ao painel.

**IGNORADAS (removidas do fluxo):** copywriter, diretor de arte, Creative Brief, compilador de prompts, digests tipográfico/cromático (texto), design research externo, digest da Reference Library, memória criativa, loop de tentativas/redesign, edições, layerize, composição de logo, inserção de post, reserva de créditos.

## Dados NÃO persistidos (limitação)

`social_lab_runs` ficou vazio — `settingPut` não gravou o run (falha silenciosa do `configure_app_setting`). Por isso `tempoMs`, `costUsd` e `review` exibidos na UI **não foram preservados no banco**. Estimativa: ~US$0.13 (sunburst) + ~US$0.001 (review) ≈ **US$0.13**; tempo típico sunburst 4:5 high ≈ 30–60s — valores marcados como ESTIMATIVA, não registro.

## Classificação das evidências

- **Confirmado por registro:** arquivo PNG no storage (nome = modelo, data), workspace, tamanho/resolução.
- **Reconstrução validada por código:** prompt enviado (= prompt do usuário + sufixo técnico determinístico), payload (estrutura idêntica à de `runArtLab`), refs (scoring determinístico de `selectIgReferences`).
- **Indisponível:** tempo exato, custo exato, nota do avaliador, `prompt_enviado`/`payload` persistidos (o código novo que os grava existia, mas a persistência do run falhou).
