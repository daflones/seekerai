# REFINAMENTO TÉCNICO UCF V1 — correções por seção (§1–§13)

Rodada de correções sobre a V1 já implementada (commit `4cb36fb`
preservado). Nenhum motor novo, nenhuma chamada paga, nenhuma imagem
gerada. Arquivos: `ucf-engine.ts` (cópia integral nesta pasta),
`pipeline.ts`, `refs.ts`, `route.ts` (social-ia), `admin-social-ia.tsx`.

## BUG CRÍTICO encontrado durante o refinamento

A rota do lab consultava `social_brandkits` — **tabela inexistente**.
A tabela real é `brand_kits`. Resultado: todo run de lab/preview rodava
com `kit=null` — sem identidade nenhuma. Corrigido nas duas consultas,
espelhando `loadContext` (prefere `status='aprovado'`, fallback versão
mais recente do workspace).

## §1 — planner recebe a identidade

`UcfContext` ganhou `tipografia` e `paleta`. `ucfPlannerUserPrompt`
emite o bloco "IDENTIDADE VISUAL APROVADA (contexto — você decide COMO
usar, nunca substitui)" com as famílias + aparência + personalidade
tipográfica e HEX + função + caráter cromático. O planner cria sabendo
a identidade; o builder continua inserindo os dados oficiais no prompt
final — responsabilidades complementares. Ver `05-USER-PROMPT-PLANNER.txt`
(gerado com o Brand Kit V24 real).

## §2 — representação cromática HEX + nome + função

`ucfPaletteIdentity` emite por cor: `#00AC88 — turquesa vibrante, dominante.`
- Nome: `cores.nomes` **somente para o HEX exato** (o mapa do V24 nomeia
  hexes de outras cores — reuso proibido). Sem nome confiável →
  descrição cromática local conservadora (`describeHex`).
- Função: `funcoes` da **proposta selecionada** (match por
  primária+secundária) → `funcoes` do nível → papel posicional
  ("cor primária" etc.). Underscores/acentos do kit normalizados.
- Auxiliares aprovadas preservadas (nível + proposta, até 4, dedup).
- `personalidade_cromatica` → "Caráter cromático aprovado".
- System prompt autoriza o planner a indicar destaque cromático —
  sem forçar em toda arte ("nem destaque cromático onde o conceito
  não pede").

## §3 — schema real das fontes (V24)

Nível selecionado: `titulo`, `texto`, `pesos`, `sistema`,
`aparencia_imagem` (não `aparencia`/`aparencia_tipografica`),
`personalidade`, `hierarquia`, `justificativa`. `ucfTypoIdentity` lê
`aparencia_imagem` com fallbacks e usa `hierarquia` como relação entre
famílias. **Nunca** lê `propostas[]` não selecionadas (teste garante
que "ALTERNATIVA não escolhida" não vaza).

## §4 — sem proibições universais de estilo

`UCF_PLANNER_SYSTEM` não lista estilos proibidos; a regra virou
"características da identidade aprovada são legítimas — manuscrita,
caligráfica, orgânica quando a identidade for assim". `FOREIGN_STYLE_RE`
foi substituído por `TYPO_BOUND_RE`: só conta como proposta tipográfica
quando o estilo está **vinculado a tipografia** ("Título manuscrito",
"tipografia caligráfica") E ausente da identidade. "Pinceladas de
tinta ao fundo" (ilustrativo) passa. Match por radical — "manuscrito"
≈ "manuscrita".

## §5 — `validateUcfPlan` corrigido

- `ctx.fontes` agora usado: `KNOWN_FONTS` detecta família **nomeada**
  incompatível ("Título em Bebas Neue" → sentença removida).
- HEX estranho: remove **somente o HEX ofensor**; aprovados ficam
  ("#00AC88 com #FF5500" → "#00AC88 com intenso").
- Correção cirúrgica por sentença; campo inteiramente conflitante →
  `ucf_identity_conflict` (não prossegue em silêncio).
- Cores naturais de fotografia/comida/pessoas não são violação (o
  guarda de cores reais vive no prompt, não na regex).
- Textos longos → **aviso explícito**, nunca corte mudo.

## §6 — naturalidade do benchmark

Removidos os blocos redundantes: `direcao_visual` entra como
`Linguagem: ...` na mesma linha da direção artística; parágrafo de
acabamento único; orientação de refs sem repetição de papéis (estes
vivem no bloco técnico). Prompt do fixture C: **3.460 chars** corpo +
bloco técnico (manual: 2.347; V1 anterior: 4.118).

## §7 — blocos condicionais

- `identidade_tipografica` só entra quando `temTextos` (arte sem texto
  não recebe instrução tipográfica; paleta permanece).
- Sem kit → sem bloco "Utilize a identidade visual".
- Linguagem neutra de peça: "publicação/arte/peça de social media" —
  "anúncio" não é mais obrigatório; educativo/reflexivo mantém
  acabamento profissional sem framing publicitário.
- `ucfTechBlock`: logo `off`→guarda anti-invenção, `arquivo`→"marca
  aplicada depois"; refs só se houver.

## §8 — textos preservados

`parseUcfResponse` não normaliza espaços nem aplica slice em
`textos_da_arte`/`legenda`/`orientacao_das_referencias` — quebras de
linha intencionais preservadas ("O mar chama.\nA mesa responde." entra
como UM texto com quebra). Limites excessivos → issue na validação.

## §9 — refs: código decide papel, planner decide contribuição

- `ucfRefRoleLine(idx, {papel, fonte, permite_ia})` → linhas REF
  no bloco técnico: manual sem permissão → "preserve a fidelidade";
  com permissão → "transformação autorizada: eleve a padrão
  publicitário preservando a identidade do assunto"; IG → "complementa,
  não substitui a principal"; design_lib → "emule acabamento, nunca
  copie"; espécime → "imite aparência, não copie textos".
- No prompt universal entra `orientacao_das_referencias` do planner +
  guarda do código — sem duplicação nem contradição.

## §10 — Preview com snapshot reutilizável

`ucf_preview` persiste em `social_lab_runs.snapshot.planejamento`:
`{contexto, resposta_bruta, resposta_validada, prompt_final, textos,
caption, hashtags, refs, permissoes, modelo, parametros}`.
Ação **`ucf_gerar`** ("Gerar com este prompt"): reutiliza o planejamento
exato, **sem chamar o planner**. Antes de gerar revalida: identidade do
kit (hash), refs disponíveis e permissões atuais; divergência →
`stale: true` + motivos — informado que o Preview precisa atualizar.
Fluxo interno/admin apenas — não é requisito do usuário final.

## §11 — Fixture C do Brand Kit V24 real

`gen-fixture-c.test.ts` carrega `brandkit-v24-real.json` (extraído da
tabela `brand_kits`, kit V24 aprovado, sem edição) e roda o builder
real. Saídas: `03-PROMPT-UNIVERSAL-FIXTURE-C.txt`,
`05-USER-PROMPT-PLANNER.txt`, `06-VALIDACAO-FIXTURE-C.json`.
Fixtures adicionais cobertas na suíte: fontes manuscritas (legítimas),
identidade vibrante, institucional, sem textos, sem kit, sem refs,
refs protegidas/autorizadas/IG/design-lib.

## §12 — restrições respeitadas

Commit `4cb36fb` preservado; modelo de imagem, planner, avaliador,
Brand Kit e demais usuários inalterados; zero chamadas pagas; zero
imagens geradas.

## Testes

**174 testes sociais verdes + typecheck limpo.** Novos casos do
refinamento: estilo manuscrito legítimo vs. estranho, pincelada
ilustrativa, família nomeada incompatível, remoção cirúrgica de HEX,
aviso sem truncamento, tipografia ausente sem textos, schema V24 real
(`aparencia_imagem`, nomes por HEX exato, auxiliares), papéis de refs
com permissões.

## Limitações conhecidas

- `KNOWN_FONTS` é lista finita — família estranha fora da lista passa
  (o guarda principal é a identidade injetada pelo código, não a lista).
- `describeHex` produz descritores conservadores genéricos
  ("turquesa vibrante") quando o kit não nomeia o HEX — são plausíveis
  mas não vêm do kit.
- Validação é estrutural, não semântica — conceito válido porém
  medíocre passa (responsabilidade do avaliador/revisão).
- `ucf_gerar` revalida identidade/refs, mas o planner não roda de novo:
  se o contexto de negócio mudou muito, refaça o Preview.
- Qualidade artística do planner automático (teste D) ainda não
  validada — os testes reais são do usuário.
