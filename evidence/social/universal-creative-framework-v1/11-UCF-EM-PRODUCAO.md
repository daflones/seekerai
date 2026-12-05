# UCF V1 em produção — acesso por conta autorizada (evidência 11)

Data: 2026-12-05 · commit: implementação local (sem push)

## Objetivo

Habilitar o UCF no Social Studio ("Criar arte") **exclusivamente** para a
conta do administrador e leads que ele autorizar — nunca globalmente —
mantendo laboratório e produção na mesma inteligência criativa.

## Como funciona

Dois níveis de autorização (ambos necessários para engine = ucf):

1. **Conta** — `app_settings.social_ucf_accounts` = CSV de `user_id`s
   autorizados. Editável no painel Social IA (seção "Universal Creative
   Framework"). Configurado: `a3becd5a-4477-4f95-af4d-17a4cf32698a`.
2. **Lead/espaço** — `preferencias.settings.social_engine` por workspace.
   Seletor "Motor em produção" no laboratório do painel (v4/intent/ucf).

Gate no pipeline (`ucfEnginePermitido`, `runPostsJob`): workspace com
`social_engine=ucf` cujo dono NÃO está na allowlist cai para **V4** —
mesmo que o cliente edite preferencias pela API. "intent" e "v4" não
passam pela verificação.

Espaços ativados nesta configuração: Quiosque Dumare (já estava),
Vera Robalo Barbearia (espaço do próximo teste).

## Paridade laboratório ↔ produção (verificado)

| Etapa | Compartilhada? |
|---|---|
| Contexto (kit, diag, lead, memória) | `ucfContext` — mesma função |
| Planner + system + validações | `ucfPlanAndBuild` / `UCF_PLANNER_SYSTEM` / `validateUcfPlan` |
| Builder + bloco técnico | `ucfTechBlock` / `ucfRefRoleLine` |
| Refs Instagram | `selectIgReferences` (score + anti-repetição + motivo) |
| Biblioteca profissional | `loadDesignLibrary` + `buildDesignSelection` (`social_reflib`) |
| Espécime tipográfico | `renderTypoSpecimen` (`social_typo_specimens`) |
| Refs manuais + permiteIA | `PostRef`/`RefPicker` (upload, finalidade, instrução, ordem) → `prepareRefs` → `planReferences` |
| Modelo de imagem | `genArtImage` com tier (`social_img_<modo>`, `modo_qualidade`) |
| Planejamento sem preview | Uma chamada ao planner + geração direta — sem etapa de aprovação |

## Mudança de comportamento: refs protegidas no UCF

`planReferences` ganhou `protegidasAoModelo` (só no engine ucf):
refs manuais sem `permite_ia` (produto/pessoa/estabelecimento/
obrigatória) iam para `composite` — etapa que o UCF não tem — e seriam
**descartadas do payload**. Agora chegam ao modelo com papel de
preservação (`permite_ia=false` → linha "preserve identidade…" no bloco
técnico), com prioridade de assunto (à frente do IG) — paridade com o
lab. **Logo protegida continua exigindo composite** → cai para a V4
(reproduzir logo por prompt é arriscado).

Antes: qualquer ref protegida derrubava o post inteiro para a V4
silenciosamente — o teste "manual sem modificação autorizada" via
interface real seria impossível no UCF.

## Logs / rastreabilidade por post (meta)

`engine:"ucf"`, `ucf_system`, `ucf_user`, `ucf_resposta` (resposta bruta),
`ucf_parsed`, `ucf_validacoes`, `ucf_modelo`, `prompt_universal`,
`prompt_tecnico`, `prompt_enviado`, `refs_manifest` (destino+motivo por
imagem), `refs_enviadas` (url+papel na ordem do payload),
`refs_preservadas` (novo — nº de manuais enviadas com instrução de
preservação), `refs` (PostRef original do input), `custo_usd`,
`tempos_ms{planner,imagem}`, `memoria_usada`, `phash`, `logo`.

## O que NÃO mudou

- V4 default global intacto; benchmarks e snapshots preservados
  (tags `ucf-v1-benchmark-01`, `ucf-v1.1-pre-refs`).
- Nenhum modelo, Brand Kit ou prompt alterado.
- `intent` continua exigindo refs sem proteção (comportamento antigo).
- Refine/edição de arte UCF usa o editor de camadas padrão (mesmo
  comportamento do engine "intent").

## Limitações

- Preservação via prompt NÃO é garantia de pixel — se um teste mostrar
  o modelo redesenhando uma ref protegida, o caso vira evidência e se
  decide entre manter instrução ou composite.
- `social_ucf_eval` segue OFF — sem avaliação multimodal no UCF.
- UI do usuário não mostra seletor de engine (por desenho: a
  autorização é administrativa, invisível ao cliente).

## Testes

198 testes (social) + typecheck verdes. Novos casos:
`protegidasAoModelo` (modelo com preservação, prioridade de assunto,
logo sempre composite, flag off = V4) e `ucfEnginePermitido`
(allowlist, não-autorizado→v4, v4/intent sem verificação).
