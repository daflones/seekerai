# 09 — Referências visuais efetivamente utilizadas

Pool construído por `poolForJob` + `classifyIgRefs` + `reflibrary` + `planReferences`. Capacidade ao modelo: 5 input_references (espécime + 4).

## Ordem real no payload ao gerador (CONFIRMADO — meta.refs_enviadas)

| # | Imagem | papel | origem | função |
|---|---|---|---|---|
| 0 | `typo-spec/…-Cormorant_Garamond-500.png` | especime_tipografico | Brand Kit v4 | padrão tipográfico — fonte, peso, tracking a imitar |
| 1 | `ig/quiosquedumare/5.jpg` | referencia_instagram | IG do negócio | prato/bebida/ambiente real |
| 2 | `ig/quiosquedumare/8.jpg` | referencia_instagram | IG do negócio | produto/prato/ambiente |
| 3 | `ig/quiosquedumare/2.jpg` | referencia_instagram | IG do negócio | prato/produto |
| 4 | `ig/quiosquedumare/6.jpg` | referencia_instagram | IG do negócio | pessoa/ambiente (humanização) |

Arquivos locais em `images/`: `typo-spec.png`, `ig-5.jpg`, `ig-8.jpg`, `ig-2.jpg`, `ig-6.jpg`.

## Como as 4 fotos do IG foram escolhidas (CONFIRMADO — cache)

`social_ig_ref_cache` continha classificações (score + categorias) das 10 `ig_media`. O seletor ordenou por score/função e pegou 4 de 5 vagas após o espécime: ig-5 (alta, comida+bebida+mesa), ig-8 (alta, prato+produto), ig-2 (prato), ig-6 (pessoa/ambiente → humanizacao). ig-10 e demais ficaram de fora por capacidade/score. Nenhuma nova classificação paga rodou nessa geração.

## Referências manuais — NENHUMA

`input.refs` ausente no job → pool manual/protegido vazio. `refCount:1` no input é o **número de posts** (`posts/route.ts:142`), não de referências.

## Design refs (Creative Reference Library) — SELECIONADAS MAS DESCARTADAS DO GERADOR (CONFIRMADO)

| Ref | score | digest ao AD | imagem ao AD | imagem ao gerador | imagem ao avaliador |
|---|---|---|---|---|---|
| "O Sabor Mora nos Detalhes (Maré Cozinha)" | 7 | sim | não | **não (destino:descartada)** | sim |
| "Sabor do Mar ao Pôr do Sol" | 7 | sim | não | **não (destino:descartada)** | sim |

`meta.refs_manifest` marca ambas `destino:"descartada"` — `planReferences` esgotou as 5 vagas com espécime + 4 IG antes de chegar às design-lib (prioridade menor que IG quando há fotos reais do negócio). Elas influenciaram via **digest textual** (`digest-design-lib.txt`: princípios, composição descrita, "NÃO copiar anatomia") no prompt do AD, e chegaram como **imagens reais ao avaliador** (refs no review payload) — criando a situação em que o avaliador vê padrão de acabamento que o gerador nunca viu.

Metadados completos: `design-refs-rows.json`. Imagens: `images/design-ref-1-o-sabor-mora.png` (1122×1402), `images/design-ref-2-sabor-do-mar.png` (1254×1254).

## Identidade visual / logo

`usar_logo:"nao"` + `includeLogo:false` → nenhum dos 37 assets de logo foi ao gerador nem como camada composta. A assinatura "Quiosque Dumare" na arte é **texto desenhado pelo modelo** (visível na arte + layerize lt*), não o arquivo de logo.

## Tratamento das imagens

- IG refs: JPEGs do storage, enviadas por URL pública sem redimensionamento prévio do nosso lado.
- Espécime: PNG 30KB gerado por sharp a partir do typo digest (Cormorant Garamond 500).
- Sem compressão/crop aplicado — refs vão por URL ao provedor.
