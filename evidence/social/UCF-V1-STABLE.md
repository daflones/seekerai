# UCF-V1-STABLE — Release estável do Universal Creative Framework

**Tag de restauração:** `ucf-v1-stable` · **Base:** commit do snapshot (ver `git log -1 ucf-v1-stable`)
**Data:** 2026-12-05 · **Aprovações visuais:** 5 artes Dumare (`ucf-v1-validacao-dumare`) + 2 artes Vera Robalo (`benchmark-vera-robalo-01`)

## 1. O que este snapshot preserva

Todo o estado que produz a qualidade visual aprovada, em código versionado:

| Componente | Onde vive |
|---|---|
| System prompt + user prompt do planner | `apps/web/src/lib/social/ucf-engine.ts` (`UCF_PLANNER_SYSTEM`, `ucfPlannerUserPrompt`) |
| Builder universal | `ucf-engine.ts` (`buildUniversalCreativePrompt`, `ucfTechBlock`, `ucfTypoIdentity`) |
| Preparação de contexto | `pipeline.ts` (`ucfContext`) |
| Validações | `ucf-engine.ts` (`validateUcfPlan`, `parseUcfResponse`) |
| Seleção refs IG | `pipeline.ts` (`selectIgReferences`, cache `ig_cache.refs`) |
| Seleção refs profissionais | `pipeline.ts` (`social_reflib` → design lib audit) |
| Refs manuais + permissões IA | `pipeline.ts` (`resolveRefs`, `permiteIA` → canais `protegidasAoModelo`/composite) |
| Memória criativa | `creative-memory.ts` (por `workspace_id`) |
| Pipeline de geração | `pipeline.ts` (`runPostsJob` → `runGenArt` → `genArtImage`) |
| Resolução de motor | `pipeline.ts` `resolveEngine` + `app_settings.social_ucf_enabled` |
| Brand Kit Engine | jobs `brandkit`/`typo`/`color` + `preferencias` do workspace |
| Schema + migrations | `supabase/migrations/` |
| Dependências | `package.json` + lockfiles |

### Estado em banco que NÃO está no Git (reconstituir em restore)

| Item | Local | Valor na versão aprovada |
|---|---|---|
| Kill-switch UCF | `app_settings.social_ucf_enabled` | ausente → default `"1"` (ligado). Para desligar: `"0"` |
| Motor por espaço | `social_workspaces.preferencias.settings.social_engine` | `"ucf"` (Dumare, Vera) ou ausente → resolve UCF |
| Modelo planner premium | `preferencias.settings.social_modelo_ad` | `"anthropic/claude-opus-4.8"` (Dumare, Patrine, Elisabete, Barber Cuba); ausente → Groq (`openai/gpt-oss-120b`) |
| Imagens premium | `preferencias.settings.social_img_premium` | `"openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image"` |
| Design lib | `preferencias.settings.social_reflib` = `"1"` (+ `social_reflib_max`) | ON nos leads configurados |
| Espécime tipográfico | `preferencias.settings.social_typo_specimens` = `"1"` | ON nos leads configurados |
| Segredos | `integration_secrets` / env | `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_*` |

**Restore exato:** `git checkout ucf-v1-stable` + garantir as linhas acima em `app_settings`/`preferencias` + `.env` com as chaves listadas + `supabase db push` das migrations até a versão da tag.

## 2. Motor efetivo por ponto de geração

Ponto único de resolução: `resolveEngine` em `runPostsJob` (pipeline.ts). Job `posts` cobre: criar arte, 2 amostras, posts avulsos, geração de item planejado, regeneração.

| Fluxo | Motor | Motivo |
|---|---|---|
| Arte avulsa / amostras / regen / refs manuais / IG / nenhuma / logo / sem texto / feed-story | **UCF** | default universal |
| Planejamento semanal (`plan`) | — | copy-only; artes geradas depois via `posts` → UCF |
| **Carrossel** | **V4** | UCF é single-slide (explícito: `isCarousel` → `intentActive=false`) |
| **Modo "layers"** | **V4** | composição por templates (explícito) |
| Override `social_engine:"v4"\|"intent"` por espaço | V4 / Intent | override explícito respeitado |
| Kill-switch `social_ucf_enabled="0"` | V4 | rollback global emergencial |

Sem allowlist, sem IDs fixados, sem fallbacks recursivos — o roteamento é decidido antes da geração e nunca troca de motor no meio do job.

## 3. Restrições experimentais removidas

- `ucfEnginePermitido` (allowlist por conta) — **removido do código**.
- `app_settings.social_ucf_accounts` — **sem leitores no código** (resíduo inerte em `app_settings`; linha removida no release).
- Gate por conta no admin `ws_engine` — removido; override por espaço livre para qualquer conta.
- Restam apenas: kill-switch global (`social_ucf_enabled`), override explícito por espaço, e isolamento por workspace (RLS/`workspace_id`).

## 4. "Permitir modificação por IA" — estado honesto (limitação)

- `permiteIA:true` → ref vai ao modelo como referência de transformação. **Sem garantia de pixel** — o modelo redesenha.
- `permiteIA:false` → no UCF, canal `protegidasAoModelo`: ref vai ao modelo **com instrução de preservação**. A foto literal **não** está no output — é reconstrução. **Não há preservação determinística de pixels no caminho UCF.**
- Preservação **determinística** existe apenas na V4: técnica `composite` (foto composta como camada pixel-exata), usada quando há refs protegidas e engine V4.
- Fluxos com preservação real: V4 `composite`. Fluxos só-por-instrução: UCF (todos), Intent.

## 5. Benchmarks preservados nesta versão

- `evidence/social/ucf-v1-validacao-dumare/` — 5 artes aprovadas (tag `ucf-v1-validacao-dumare`)
- `evidence/social/benchmark-vera-robalo-01/` — 2 artes Vera, sem kit, planner Groq
- `evidence/social/benchmark-ucf-referencia-manual-01/`, `benchmark-ucf-automatico-01/`, `benchmark-seekerai-1/` — anteriores, intactos

## 6. Estabilidade — `Maximum call stack size exceeded`

- **Ocorrência única** (job `0e352354`, Vera, 20:13 UTC). Auditoria exaustiva de ~25 módulos: zero recursão, parses protegidos, spreads seguros, dados rasos; repro `runGenArt` real passou; repro `runPostsJob` E2E passou. Veredito: não-determinístico/ambiental (saída de provider ou internals).
- **Correção real aplicada:** `jobError` persiste `result.falha.stack` (2 KB) — recorrência deixa o frame exato no job.
- **Pós-fix:** 2 gerações reais do Vera completaram com sucesso (21:15, 21:24). Créditos da tentativa falha foram reembolsados (`refunded`).

## 7. Rollback

1. **Emergencial (sem deploy):** admin Social IA → "UCF em produção" = Desligado → `app_settings.social_ucf_enabled="0"` → toda resolução UCF cai para V4 imediatamente. A escolha do espaço é preservada.
2. **Por espaço:** admin → "Motor em produção" = `v4`.
3. **Por código:** `git checkout ucf-v1-stable` (esta versão) · `git checkout ucf-v1.4-universal` · `git checkout ucf-v1-validacao-dumare` (allowlist ativa) · `git checkout ucf-v1.3-pre-global`.
