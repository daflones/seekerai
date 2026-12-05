# BENCHMARK-UCF-REFERENCIA-MANUAL-01 — "Para dividir. Ou não."

Status: **APROVADO VISUALMENTE** (avaliação ~9/10 pelo usuário)
Data: 2026-12-05 19:49 UTC · primeira arte UCF gerada pela interface real
do Social Studio (não pelo laboratório).

## Identificação

| Campo | Valor |
|---|---|
| Post | `07f7b6f2-7a93-4012-a175-c35f800d6415` |
| Workspace | Quiosque Dumare (`ebcf5760-7da3-42c2-94b4-e753ab82873a`) |
| Owner | `a3becd5a-4477-4f95-af4d-17a4cf32698a` (conta autorizada) |
| Engine | `ucf` (meta.engine, 1ª geração UCF em produção) |
| Modelo imagem | `openai/gpt-image-2.6-sunburst` |
| Planner | `anthropic/claude-opus-4.8` (social_modelo_ad) |
| Formato | portrait 4:5 (1080×1350 → 1232×1536 real) |
| Custo | US$ 0,0979 |
| Tempos | planner 24,4 s · imagem 38,9 s |
| Tentativas | 1 (social_max_attempts=1, avaliação OFF) |
| Git | ver seção "Restauração" |

## Arte final

Headline: **"Para dividir. Ou não."**
Apoio: "Iscas crocantes, do jeito que a praia pede"

## Entrada original do usuário (job)

```json
{ "modo": "premium", "count": 1, "formato": "portrait",
  "prompt": "Crie uma publicação profissional valorizando o prato da imagem enviada.",
  "ig_refs": false, "usar_logo": "kit", "humanizacao": "auto",
  "incluir_textos": true,
  "refs": [{ "url": "studio-refs/.../b8e9a7aa-....png",
             "permiteIA": false, "finalidade": "decidir", "obrigatoria": false }] }
```

**Importante:** a referência manual foi enviada com
`permiteIA: false` — esta arte aprovada foi produzida pelo caminho de
PRESERVAÇÃO (instrução ao modelo), não pelo de transformação autorizada.
Ver `03-PRESERVACAO-REFS-PROTEGIDAS.md`.

## Referências efetivamente enviadas ao gerador (ordem)

| # | Fonte | Papel | Permite IA |
|---|---|---|---|
| 1 | manual (upload usuário) | assunto | **não** — preservação instruída |
| 2 | typo-spec (Cormorant Garamond 500) | espécime tipográfico | — |
| 3 | design-lib `Imagem do ChatGPT...19_56_35-3.png` | referencia_design_principal | — |
| 4 | design-lib `mar-a-mesa-ao-por-do-sol-1-.png` | referencia_design_complementar | — |

Instagram: **zero refs** (input `ig_refs:false` — respeitado; nem
descarte no manifesto). Logo: não aplicada (preferencias.usar_logo=false).

## Arquivos preservados

- `ARTE-FINAL.png` (2,8 MB · 1232×1536)
- `REF-MANUAL-ORIGINAL.png` (1,1 MB · 858×869 — upload do usuário)
- `REF-TYPO-SPEC.png`, `REF-DESIGN-2.png`, `REF-DESIGN-3.png`
- `POST-RAW.json`, `JOB.json`, `WORKSPACE-CONFIG.json`, `BRANDKIT-USADO.json`
- `PLANNER-SYSTEM.txt`, `PLANNER-USER.txt`, `PLANNER-RESPOSTA-BRUTA.txt`,
  `PLANNER-PARSED.json`, `VALIDACOES.json` (vazia — plano passou limpo)
- `PROMPT-FINAL.txt` (verbatim ao gerador), `PROMPT-TECNICO.txt`
- `REFS-MANIFEST.json`, `REFS-ENVIADAS.json`, `REFS-INPUT.json`
- `PAYLOAD-SANITIZADO.json` — reconstrução do corpo da requisição a
  partir dos campos persistidos (o HTTP body literal não é gravado;
  campos são determinísticos: prompt + input_references + params)

## Não persistido (registrado explicitamente)

- O **HTTP body literal** da chamada OpenRouter — reconstruído em
  PAYLOAD-SANITIZADO a partir de prompt_enviado + refs_enviadas + params.
- O **stream de raciocínio** do planner além de ucf_resposta (a resposta
  bruta integral está preservada).
- "Mesa de Baía" e "Frescor de Primeira Hora": títulos **não localizados**
  em social_posts (120 posts), social_lab_runs nem evidence/ — tratados
  como nomes informais; comparação feita com os registros existentes
  (Maré de Sabor, Hora Dourada ×2, benchmarks anteriores).

## Restauração

Implementação que gerou esta arte: commit `d3b026a`
(+ commits anteriores `76c55f3`, `fead718`). Tag de restauração desta
versão: `ucf-v1.2-producao`.

## Observação

Uma segunda arte UCF foi gerada às 19:56 (`1c2436ee`, conceito
"A Dourada", mesma ref manual, mesmo custo ~US$0,098) — evidência de que
a memória criativa está alimentando a anti-repetição (conceito novo,
não variação). Não é o benchmark aprovado.
