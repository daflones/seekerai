# BENCHMARK-VERA-ROBALO-01 — Primeiras artes UCF do Vera Robalo

**Data:** 2026-12-05 · **Workspace:** Vera Robalo Barbearia (`fca2f18c-6567-48a9-85c6-3059a8232d13`) · **Conta:** `a3becd5a-4477-4f95-af4d-17a4cf32698a`

Primeiras duas gerações UCF de produção do Vera Robalo, executadas no Social Studio normal ("Criar arte") após a correção do `jobError` (stack persistido). Ambas `status: gerado`, `engine: ucf`, `ucf_v: 1`, `ucf_validacoes: []` — **nenhuma recorrência do `Maximum call stack size exceeded`** (o crash anterior de 20:13 não se repetiu nas duas tentativas reais).

## As duas gerações

| # | Post | Job | Condição | Refs ao modelo | Custo |
|---|---|---|---|---|---|
| 01 | `22496aee` | `c0c2d796` (21:15) | **100% automática** — só Instagram | 4 refs IG (`referencia_instagram` idx 1-4) | US$ 0,0994 |
| 02 | `0ce405d3` | `1d5fe1dc` (21:24) | Ref manual **autorizada** + Instagram | 1 manual (`permite_ia:true`, papel `assunto`, `provider_idx:0`) + 4 refs IG | US$ 0,1114 |

- Modelo de imagem: `openai/gpt-image-2.6-sunburst`.
- **Planner: `openai/gpt-oss-120b`** (Groq — workspace sem `social_modelo_ad`; prova de que o pipeline mínimo gera qualidade aprovada).
- Tempos: planner 1,8s / 2,3s · imagem 48,6s / 48,8s.
- Formato `portrait`, `incluir_textos`, logo conforme kit/preferências.
- `refs_preservadas: []` nas duas (preservação por instrução — ver limitação §7 do release).

## Achado importante para universalização

**O Vera Robalo não possui Brand Kit persistido** (`social_brandkits` vazio — ver `BRANDKIT-USADO.json`). O UCF construiu direção de arte ("Ritual de Elegância Italiana", "Ritual d'arte") a partir de: nome do negócio + handle IG + diagnóstico do lead + 4 fotos reais classificadas do Instagram. Evidência real de funcionamento em lead com identidade incompleta.

## Conteúdo

Por arte (`ARTE-0X-*/`): `POST-RAW.json`, `JOB-RAW.json`, `ARTE-FINAL.png`, `REF-MANUAL-INPUT.png` (só arte 02), `REF-IG-N.jpg` + `REFS-IG-INFERIDAS.json` (inferência por `cats` no `ig_cache`), `PLANNER-SYSTEM.txt`, `PLANNER-USER.txt`, `PLANNER-RESPOSTA-BRUTA.txt`, `PLANNER-PARSED.json`, `PROMPT-FINAL.txt`, `PROMPT-TECNICO.txt`, `PROMPT-UNIVERSAL.txt`, `REFS-MANIFEST.json`, `REFS-ENVIADAS.json`, `REFS-PRESERVADAS.json`, `VALIDACOES.json`, `META-TECNICO.json`.

Compartilhados: `WORKSPACE-CONFIG.json`, `APP-SETTINGS.json`, `IG-CACHE-REFS.json`, `BRANDKIT-USADO.json` (nulo).

## Limitações registradas

- URLs das refs IG são **inferidas** por igualdade de `cats` — marcadas em `REFS-IG-INFERIDAS.json`.
- HTTP body literal do provedor não é persistido; `PROMPT-FINAL.txt` = `meta.prompt_enviado` exato.
- Arte 02: ref manual com `permite_ia:true` — transformação autorizada (não é o caso de preservação protegida).
