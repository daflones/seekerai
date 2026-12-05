# UCF-V1-VALIDACAO-DUMARE — Checkpoint de consolidação

**Data:** 2026-12-05 · **Workspace:** Quiosque Dumare (`ebcf5760-7da3-42c2-94b4-e753ab82873a`) · **Conta:** `a3becd5a-4477-4f95-af4d-17a4cf32698a`

Cinco gerações UCF executadas no Social Studio normal ("Criar arte"), todas visualmente aprovadas pelo usuário. Este checkpoint preserva cada geração com seus artefatos completos e confirma, nos registros persistidos, que as condições declaradas de cada teste correspondem à execução real.

## Confirmação das condições (registros reais × condição declarada)

| # | Post | Condição declarada | Evidência nos registros | Confere |
|---|---|---|---|---|
| 01 | `07f7b6f2` | Ref manual **sem** modificação, IG off | `input.refs[0].permiteIA=false` → manifest `permite_ia:false, destino:modelo` (canal `protegidasAoModelo`); `ig_refs:false`; manifest sem fonte `instagram` | ✓ |
| 02 | `1c2436ee` | Ref manual **com** modificação, IG off | `permiteIA=true` → manifest `permite_ia:true`; `ig_refs:false`; sem `instagram` | ✓ |
| 03 | `6a0bcfbd` | Só Instagram | Sem `refs` no input; `ig_refs:true` → manifest: 2 IG ao modelo (idx 1-2) + 2 IG descartadas por cap; sem `manual` | ✓ |
| 04 | `a9abd53a` | Sem Instagram | Sem `refs` no input; `ig_refs:false` → manifest: só especime + 2 design_lib | ✓ |
| 05 | `4354214b` | Ref amadora **com** modificação, IG on | `permiteIA=true` (imagem `2f1a58d7`, diferente da usada nos testes 01-02) → manual idx 0 + 1 IG ao modelo + 3 IG descartadas | ✓ |

## Linha comum de execução

- Engine `ucf` (allowlist `social_ucf_accounts` = conta do usuário), modo `premium`, formato `portrait` 4:5, `incluir_textos:true`, `humanizacao:auto`, `usar_logo:"kit"`.
- Modelo de imagem efetivo: `openai/gpt-image-2.6-sunburst` (primeiro da fila `social_img_premium`).
- Custos: US$ 0,0892–0,1094 por arte (1 tentativa cada — `social_max_attempts:1`, `social_eval_mode:"nunca"` no workspace).
- Espécime tipográfico + Creative Reference Library (2 refs) presentes em todos os testes.

## Conteúdo por teste (`TESTE-0X-*/`)

`POST-RAW.json`, `JOB-RAW.json`, `ARTE-FINAL.png` (resolução original), `REF-MANUAL-INPUT.png` (quando aplicável), `REF-IG-N.jpg` + `REFS-IG-INFERIDAS.json` (urls inferidas por cats × `ig_cache`), `PLANNER-SYSTEM.txt`, `PLANNER-USER.txt`, `PLANNER-RESPOSTA-BRUTA.txt`, `PLANNER-PARSED.json`, `PROMPT-FINAL.txt`, `PROMPT-TECNICO.txt`, `PROMPT-UNIVERSAL.txt`, `REFS-MANIFEST.json`, `REFS-ENVIADAS.json`, `REFS-INPUT.json`, `VALIDACOES.json`, `META-TECNICO.json`.

## Compartilhados

`WORKSPACE-CONFIG.json` (preferências/settings do Dumare), `BRANDKIT-USADO.json` (kit v24, status `aprovado`), `APP-SETTINGS.json` (globais `social_*`), `IG-CACHE-REFS.json` (classificação do acervo IG), `IG-MEDIA-SNAPSHOT.json`.

## Limitações registradas (não reconstruídas como originais)

- **URLs das refs `design_lib` não são persistidas** — o manifesto guarda papel/motivo, não id/url. As imagens artísticas efetivas não são identificáveis pelo registro do post.
- **URLs do IG são inferidas** por igualdade de `cats` no `ig_cache` — marcadas em `REFS-IG-INFERIDAS.json` (`url_inferida`, `candidatas`), não são registro original.
- **HTTP body literal** das chamadas ao provedor de imagem não é persistido; `PROMPT-FINAL.txt` é o prompt exato registrado em `meta.prompt_enviado`.
- `ucf_validacoes` = `[]` em todos os testes (sem avisos do validador).
- Job `ed1f003a` (teste 03) registra `refCount:1` no input sem campo `refs` — o manifesto confirma que nenhuma ref manual chegou ao modelo; `refCount` é contador da UI, não envio efetivo.

## Estado de aprovação (declarado pelo usuário)

- Qualidade estética das cinco gerações: **aprovada**.
- Preservação exata da fotografia protegida (teste 01) e fidelidade de produtos: **pendentes de comparação** com as referências originais — não declaradas aprovadas.

## Restauração

Tag git: `ucf-v1-validacao-dumare` → estado do código responsável por estas gerações. Benchmarks e tags anteriores preservados (`ucf-v1-benchmark-01`, `ucf-v1.1-pre-refs`, `ucf-v1.2-producao`, `ucf-v1.3-pre-global`, `benchmark-ucf-referencia-manual-01/`).
