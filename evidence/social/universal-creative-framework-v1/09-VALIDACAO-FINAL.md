# VALIDAÇÃO FINAL UCF V1 — correções + esclarecimentos (§1–§10)

Zero chamadas pagas, zero imagens geradas, commits anteriores preservados.

## §1 — Fixture C regenerado (condições exatas do benchmark)

As divergências eram **só na fixture** (parâmetros errados do script de
geração): eu passava `aspect:"square"` fixo e refs inventadas. No fluxo
real, `ASPECT_TXT`/`ASPECT_RATIO` já eram fonte única — prompt, técnico,
snapshot e payload derivam da mesma chave `formato`. Para blindar, os
mapas foram extraídos para `formats.ts` (compartilhado por produção,
lab, preview e fixture) e a fixture agora importa de lá.

Novo `03-PROMPT-UNIVERSAL-FIXTURE-C.txt` usa as condições do benchmark:
`portrait` (1080×1350, 4:5), 4 refs IG na ordem ig-5/ig-8/ig-2/ig-1,
logo OFF (guarda anti-invenção, não "arquivo"), quality high, uma
geração. Invariantes verificadas por `expect()` no próprio teste.
Payload simulado em `08-PAYLOAD-SIMULADO.json`.

## §2 — user prompt coerente

`05-USER-PROMPT-PLANNER.txt` regenerado: pedido "Crie uma publicação
que valorize a experiência gastronômica do Quiosque Dumare à
beira-mar.", Brand Kit Dumare V24, sem direção artística manual
injetada (a direção do kit vai como contexto, não do usuário).

## §3 — truncamentos corrigidos

`ucfContext` usava `JSON.stringify(...).slice(0,N)` — JSON cortado no
meio da palavra. Nova `kitFieldText()` em pipeline.ts: extrai
campo→valor do objeto, junta arrays com ", ", corta em fronteira
natural (ponto/último delimitador) e omite campos inteiros quando não
cabem — nunca informação parcial. tom_voz/direcao_arte chegam completos
e legíveis (ver 05-USER-PROMPT).

## §4 — describeHex melhorado + repertório cromático

Classificação por croma (distância do neutro), luminosidade e matiz:
tons quase-neutros ganham tinta ("branco frio levemente azulado",
"grafite escuro", "cinza claro levemente azulado"), cromáticos ganham
qualidade por luz/saturação ("dourado solar suave", "azul profundo",
"turquesa vibrante", "azul-petróleo fechado"). Nada hardcoded para o
Dumare; sem descrição confiável → "" e o builder preserva HEX + função.
Recuperada a linha: "A paleta é repertório — não é necessário utilizar
todas as cores."

## §5 — falsos positivos tipográficos corrigidos

`includes()` → match por limite de palavra (`\bfont\b`). Nomes
ambíguos (inter, outfit, sora, jost, lora, lato, urbanist) exigem
contexto tipográfico na mesma sentença. Instrução NEGATIVA
("sem usar fonte X", "nunca Comic Sans") não é proposta. Múltiplos
conflitos na mesma direção removem todas as sentenças ofensoras.
Regressões cobertas: "interação"/"explorar"/"empresarial"/"relato"
preservados; "Use a fonte Inter nos títulos" removido.

## §6 — conflitos cromáticos

HEX estranho + nome de cor não aprovada na mesma sentença
("laranja intenso #FF5500 como fundo") → `ucf_identity_conflict`,
geração interrompida — remover só o código deixaria a instrução.
HEX estranho sem nome de cor → remoção cirúrgica. Cor natural de cena
("pôr-do-sol laranja") sem HEX estranho → legítima. Cor com nome da
paleta ("detalhe turquesa #FF5500") → só remove o código.

## §7 — impacto do bug `social_brandkits` (confirmado no git)

- `social_brandkits` (tabela inexistente) estava em `route.ts` desde o
  commit `3811a62` (baseline do Social Studio) até `4cb36fb`. Corrigido
  em `0fcf8e1`.
- **Afetados**: SOMENTE os endpoints do laboratório admin —
  `acao:"lab"` (todos os modos: pipeline/direct/benchmark/intent/ucf),
  `ucf_preview`, `ucf_gerar`. Em todos, `kit=null`.
- **NÃO afetado**: produção (`runPostsJob → loadContext`) sempre usou
  `brand_kits` com preferência aprovada — pipeline.ts linha ~297.
- **Teste 01**: foi lab modo `intent` → o planner provavelmente NÃO
  recebeu os digests tipográfico/cromático (o INTENT-USER-PROMPT da
  auditoria era reconstrução teórica; o user prompt real não era
  persistido — gap documentado). Isso explica a "tipografia
  manuscrita" e as cores inventadas: a identidade aprovada
  provavelmente nunca chegou ao planner. Não atribuo 100% sem o
  registro do prompt real — mas o código garante kit=null nesse
  caminho.
- **Preview agora**: usa `brand_kits` (aprovado → fallback mais
  recente). Fallback não aprovado NÃO é rotulado como identidade
  aprovada — `kit_status`/`aviso_kit` na resposta e rótulo "versão em
  revisão" no prompt.

## §8 — "Gerar com este prompt" (mocks + guards)

Implementado e testado (helpers puros em ucf-engine.ts +
`ucf-engine.test.ts`):
- `findUcfSnapshot(previews, id, wsId)` — escopo de workspace; snapshot
  de outro cliente nunca reutiliza.
- `markUcfSnapshotConsumed` + guarda `consumido` na rota — duplo clique
  não dispara segunda geração paga (409 + URL já gerada).
- `ucfSnapshotDrift` — revalida identidade (tipografia+paleta do kit
  atual), referências **na mesma ordem** e coerência interna
  (aspect_ratio × ratio do snapshot). Drift → erro pedindo novo preview.
- `runUcfGenerate` usa `snap.prompt_enviado` VERBATIM — planner não é
  reexecutado; textos, formato, refs, permissões, qualidade "high" e
  modelo vêm do snapshot + `modelo` escolhido na UI.
- Avaliações/refinos: `ucf_gerar` não chama avaliador nem refinador —
  vai direto ao `genArtImage`.
- `genArtImage` com `candidates:[modelo]` NÃO faz fallback silencioso:
  se o modelo escolhido falhar, retorna erro (não troca de modelo).

## §9 — configuração do teste automático (Dumare)

Efetivo em `social_workspaces.preferencias.settings`:
- `social_engine: "ucf"` · `social_modelo_ad: "anthropic/claude-opus-4.8"` (planner)
- `social_img_premium: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image"` — no lab, `candidates:[modelo]` = SÓ o modelo selecionado na UI (sem fallback para gemini). Selecione **somente** sunburst.
- `social_ucf_eval:"0"`, `social_ucf_profs:"0"`, `social_ucf_typo_spec:"0"`, `social_max_attempts:"1"`, `social_max_refines:"0"`.
- NOVO campo na UI do lab: "Referências fixadas" (URLs, uma por linha,
  ordem exata) — para os ig-5/ig-8/ig-2/ig-1 do benchmark.
- Formato: "Retrato 4:5" na UI (= `portrait`).
- Kit V24 aprovado carrega automaticamente.
- Copy/direção fixas do benchmark NÃO são usadas — modo `ucf` chama o
  planner real (a fixture vive só no modo `ucf_fixture`).

Fallback/indisponibilidade: se o IG estiver indisponível e nenhuma ref
fixada for passada, `ucfLabRefSelection` retorna refs vazias — o
preview mostra `referencias:[]` e o payload `input_references:[]`.
Verifique o card do preview ANTES de gerar.

## §10 — restrições

Commits `4cb36fb` + `0fcf8e1` preservados. Brand Kit, modelos,
avaliador, demais usuários intactos. Zero chamadas pagas nesta rodada.

## Arquivos modificados

- `ucf-engine.ts` — describeHex, font detection (limite+contexto+
  negação), conflito cromático, kit_aprovado, paleta-repertório,
  helpers de snapshot.
- `formats.ts` (novo) — ASPECT_TXT/ASPECT_RATIO fonte única.
- `pipeline.ts` — kitFieldText (§3), kitAprovado end-to-end, formato
  único, pinIgUrls, runUcfGenerate com drift helper.
- `route.ts` — ref_urls (lab+preview), kit_status/aviso_kit, consumo
  único do snapshot.
- `admin-social-ia.tsx` — campo refs fixadas + aviso de kit.
- `ucf-engine.test.ts` + `gen-fixture-c.test.ts` — 188 testes verdes.
