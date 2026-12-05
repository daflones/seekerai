# Creative Intent Test 01 — Consolidado de evidências

**Run:** 2026-12-05T15:40:03Z · lab modo intent · Quiosque Dumare · portrait 4:5
**Resultado:** REPROVADO pelo usuário (tipografia manuscrita, laranja saturado,
identidade distante do Brand Kit V24, logo inventada).

## Cadeia de evidência (1 arquivo por etapa)

| Etapa | Arquivo | Origem |
|---|---|---|
| System prompt do planner | INTENT-SYSTEM.txt | código (verbatim) |
| User prompt ao planner | INTENT-USER-PROMPT.txt | **RECONSTRUÍDO** — lab não persiste |
| Contexto/Brand Kit | BRAND-CONTEXT.json + TYPO/COLOR-DIGEST.txt | DB + funções reais |
| Resposta do planner | PLANNER-RESPONSE.json | **CONFIRMADO** (social_lab_runs) |
| Prompt produzido | IMAGE-PROMPT-AUTOMATIC.txt | CONFIRMADO |
| Bloco técnico | TECH-BLOCK.txt | CONFIRMADO |
| Prompt final enviado | FINAL-IMAGE-PROMPT.txt | CONFIRMADO |
| Payload | PAYLOAD-SANITIZADO.json | CONFIRMADO |
| Referências | REFERENCES.md + images/ref1-4.jpg | CONFIRMADO |
| Arte final | images/arte-final.png | CONFIRMADO |
| Meta do run | RUN-META.json | CONFIRMADO |
| Comparação | COMPARACAO-PROMPT-MANUAL-AUTOMATICO.md | análise |
| Diagnóstico | DIAGNOSTICO.md | análise |
| Memória/feedback | MEMORIA-E-FEEDBACK.txt | ausência confirmada no lab |

## Resposta em 1 parágrafo

O planner (opus-4.8) recebeu Cormorant/Manrope e os 6 HEX rotulados como
"obrigatórios" — e descartou-os, escrevendo "título manuscrito" e
"âmbares do entardecer". A identidade chegou ao planner mas NÃO ao
gerador: no fluxo intent ela só existe se o planner a reescreve. O
INTENT_SYSTEM não distingue IDENTIDADE (não-negociável) de EXECUÇÃO
(livre) — essa é a falha estrutural. Modelo, refs, formato e custo eram
idênticos ao benchmark aprovado.

## Confirmação
ZERO APIs pagas consumidas nesta investigação — somente leitura de
registros (social_lab_runs, brand_kits, ig_cache), execução local das
funções puras e análise. Nenhum código/prompt/config foi alterado.
