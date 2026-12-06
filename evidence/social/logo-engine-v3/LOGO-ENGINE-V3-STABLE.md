# LOGO-ENGINE-V3-STABLE — snapshot de produção

Tag: `logo-engine-v3-stable` · Branch de origem: `feature/logo-engine-v2` → merge em `main`.

## Configuração oficial (conforme aprovado nos testes do lab)

| Item | Valor |
|---|---|
| Modelo | `openai/gpt-image-2.6-sunburst` (via OpenRouter) |
| Preset | `Faithful Logo Restoration V1` (`lib/social/logo-prompts.ts` — texto travado) |
| Qualidade | `high` |
| Transparência | nativa (`background:"transparent"`) |
| Pós-processamento | adaptativo (`refineAlpha`: saída limpa não é tocada) |
| Variantes mono | derivadas do mesmo master, **somente quando adequadas** (gate `makeVariants`: aprovada/revisao/indisponivel) |
| Orçamento | US$ 0,15/recuperação (`app_settings.logo_engine_budget_usd`) |
| Retries pagos / 2º modelo | desativados |
| Fallback | motor determinístico local (grátis) quando a generativa não roda |

## Onde o V3 roda em produção

- `POST /api/social/logo` action `remove_bg` → `tryRemoveBackground`
  → `processLogoFileGenerative` (1 chamada paga/clique)
- Anti-duplicidade: `meta.v3_rodando_em` (carimbo de 90s) impede cobrança
  por clique repetido.
- Resultado de IA entra como `status:"pendente"` + `reconstruida_ia:true`
  + `oficial_anterior:{url,logo_v2,status}` — só vira oficial após
  aprovação; `restore` recupera a oficial anterior (ou o original).
- Estimativa US$0.143 (high) < teto US$0.15 — registrada antes da chamada;
  estouro → nem tenta (erro explicativo, sem cobrança).

## Onde o V3 NÃO roda

- `discover`, `upload`, `select`, `approve`, `restore`, `protect` —
  ingestão continua determinística e gratuita; a restauração generativa
  só acontece sob solicitação explícita de tratamento.
- Logo Lab (`/admin/logo-lab`) — mantido intacto para experimentos admin
  (Gemini continua disponível lá; nunca em produção automática).

## Interface do cliente

- Painel de variantes: exibe original + transparente sempre; branca/preta
  **somente quando aprovadas**. Variante incompatível → nota discreta
  `logoMonoHint` (6 idiomas), sem bloco quadriculado vazio.
- `applyLogoSmart` (UCF) já só compõe variantes `aprovada` e cai na
  transparente original — nenhuma alteração necessária.

## Testes

`logo-engine.test.ts` — 27 testes: extração, halos, variantes,
pós-processamento adaptativo, orçamento, integridade do ZIP (parse de
assinaturas + CRC + conteúdo), gate de variante em revisão e contratos de
segurança (isolamento por usuário, rate-limit, modelo único de produção,
sem Gemini fora do lab, orçamento checado antes da chamada paga).

## Rollback

1. Reverter o merge: `git revert -m 1 <merge-commit>` na main, ou
2. `git checkout logo-engine-v3-stable~1` para retornar ao estado anterior
   (V3-lab apenas, sem produção generativa).
3. Sem migrations nem configurações obrigatórias — `app_settings`
   opcionais (`logo_engine_budget_usd`, `logo_lab_budget_usd`,
   `logo_lab_runs`) podem ser removidas sem efeito colateral.
4. Logos tratadas permanecem válidas (arquivos físicos no storage);
   `restore` continua funcional via `url_original`.
