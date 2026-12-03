# Creative Design Intelligence Engine V4 — auditoria e arquitetura

Data: 2026-12-04 · Versão do diretor de arte: `v4` (opt-in via `social_prompt_v`)

## 1. Auditoria da última geração (post `f55a626d`, Quiosque Dumare, 03/12 19:18)

Registros lidos de `social_posts.meta` (produção — somente leitura):

| Campo | Valor observado |
|---|---|
| Modelo de imagem | `openai/gpt-image-2.6-sunburst` (modo `premium`, engine `gen`, 1 tentativa, US$ 0,09) |
| Versão do diretor | `prompt_v: "v3"` |
| Revisão visual | `avaliacao: "pendente"` — **`modo_teste` pulou o avaliador** (`skipReview`) |
| Design refs | `design_research: sem_analise`, `design_refs: null` |
| Memória criativa | `memoria_usada: false` (posts anteriores sem `ad_escolhido`/`copy` para alimentá-la) |
| Referências | 4 do Instagram, nenhuma manual — prioridade não se aplicou |
| Feedback humano | `avaliacao_humana` gravada via PATCH, **nunca lida pelo pipeline** |

### Prompt final enviado ao modelo (meta.ad_briefing, v3 — verbatim)

> "Crie uma arte quadrada 1080×1080 px para o Quiosque Dumare. Use fotografia real de close macro de um prato de frutos do mar (camarões, mexilhões)… Reserve a zona superior-esquerda (≈30% da largura, 40% da altura) como espaço calmo para inserir tipografia. Sobre essa zona coloque o título \"Explore os Sabores do Mar!\" em Cormorant Garamond 500 itálico, cor #00ac88… No canto inferior direito da foto, posicione o badge \"Frescor Garantido\" em Manrope 300 regular, cor #efb970, pequeno. Abaixo da foto, centralizado, coloque o CTA \"Experimente agora!\" em Cormorant Garamond 500 itálico, cor #00737e… body \"Venha viver a experiência vibrante do Quiosque Dumare com pratos incríveis e a vista deslumbrante da praia.\"…"

### Causas raiz identificadas

1. **Copy com clichês** — "Explore os Sabores do Mar!", "Experimente agora!", "Frescor Garantido" (selo inventado), "Venha viver a experiência vibrante" — fórmulas literais da lista de muletas (§11). A copy saía antes das regras anti-fórmula.
2. **Itálico indiscriminado** — o `sistema por função` do kit aprovado mapeia `cta`, `enfase` e `destaque` para itálico; o v3 tratava o sistema como obrigação → título, selo e CTA todos itálicos.
3. **CTA competindo com o título** — CTA em Cormorant itálico "médio-grande" solto na composição (o anti-padrão que §12 proíbe explicitamente).
4. **Diagramação "foto + slots"** — briefing coordenava *onde pôr texto na foto*, não *como a peça se constrói*: sem plano gráfico, sem assinatura da marca, sem estrutura de leitura projetada.
5. **Digest cromático quebrado** — `combinações autorizadas` impresso com `?` literais (combos do kit sem hexes).
6. **Sem avaliador** — `modo_teste` (`skipReview`) gerou a arte sem nenhuma revisão visual; e o score, quando existia, ia para `meta.avaliacao` mas a UI lê `meta.nota`/`meta.quality` — nunca aparecia.
7. **Feedback ignorado** — `avaliacao_humana` acumulada sem efeito nas gerações seguintes.

## 2. Arquitetura v4

Mesma contagem de chamadas (nenhuma chamada paga extra — §21):

```
copy (estrategista+copywriter, agora com lista de clichês proibidos)
   → AD v4 (papéis internos §4 em UMA resposta)
       → creative_brief JSON (§15)  [decisões estruturadas]
       → compileImagePrompt()       [compilador local §16 — zero custo]
           → prompt de imagem em 9 seções
   → geração → revisão (rubrica v3 + meta.nota agora visível na UI)
```

- `creative-brief.ts` — `CreativeBrief`, `parseCreativeBrief`, `compileImagePrompt`. Determinístico, testável.
- `adSystemV4` em `artprompts.ts` — reusa as doutrinas existentes + `AGENCY_ROLES_V4`, `COPY_V4`, `CTA_V4`, `COMPOSITION_V4`, `ELEMENTS_V4`, `TYPO_V4`.
- `creativeMemory` (pipeline) — agora inclui `feedback do usuário` (reprovações/motivos) e contagem de aprovações **do mesmo workspace** (isolamento §19 garantido pela query `eq(workspace_id)`).
- `color-kit.ts` — combos sem hexes não emitem `?` no digest.
- Admin: `social_prompt_v` exposto em `/admin/social-ia` (aceita `v1|v2|v3|v4`, default `v3`).

## 3. Ativação e teste

1. Painel admin → Social IA → "Versão do diretor de arte" = `v4` → salvar.
2. Gerar arte normalmente (mesmo fluxo, mesmo modelo de imagem, mesmas refs).
3. Comparar `meta.creative_brief` + `meta.ad_briefing` (prompt compilado) com arts v3.

## 4. Restauração

- Rollback sem deploy: `social_prompt_v` = `v3` no painel (default).
- Rollback de código: `git revert <commit>` — v3 permanece intacto no arquivo.
- Nada foi removido: v1/v2/v3 seguem compilando; `modo_teste`, composição `composite`, overlay de textos e logo inalterados.

## 5. Limitações

- v4 ainda depende do modelo de imagem executar a direção (nenhum modelo novo; §21).
- `modo_teste` continua pulando a revisão — artes de teste saem sem nota por design.
- Feedback só influencia o workspace que avaliou; sem avaliações não há efeito.
- Sem geração real executada nesta entrega — qualidade visual aguarda teste manual.

---

# Controles de avaliação/refinamento + avaliação sob demanda (2ª entrega)

## 6. Auditoria do avaliador multimodal atual

**Prompt completo** (`reviewPromptV3`, `artgen.ts:314`):

> "Você é um diretor de arte sênior premiado avaliando uma peça publicitária gerada para Instagram. Analise a IMAGEM real (não o prompt). Seja duro: nota alta exige excelência de DIREÇÃO DE ARTE — tipografia, diagramação e conceito — não só fotografia bonita. Uma foto bonita com layout genérico é nota 5-6 no máximo. Cara de anúncio genérico, poluição verbal ou elementos de interface NÃO passa de 6. Tipografia mal tratada (sombra, contorno, caixa alta gigante sem motivo) derruba a nota. Arte sofisticada, original e econômica pode chegar a 9+."
> + contexto específico da peça + rubrica de 9 critérios ponderados (tipografia 15%, diagramação 15%, direção de arte 15%, fotografia 10%, originalidade 10%, fidelidade_refs 10%, identidade_marca 10%, densidade_texto 10%, qualidade_publicitaria 5%) + 25+ falhas críticas → reprovação imediata.

- **Modelo**: `social_modelo_review` ou cadeia de visão padrão (Groq→OR), `maxTokens 700`.
- **Dados enviados**: arte final composta (com logo já aplicada) + até 2 referências manuais + contexto (textos exatos, refs obrigatórias, permissões de transformação, negativos, memória).
- **Critérios de rejeição**: qualquer falha crítica → reprovado; nota < `social_quality_target` (default 8.5) → nova tentativa.
- **Critérios de refinamento**: `strategy` = `detail` (edição pontual) | `redesign` (mesma foto, design reconstruído) | `concept` (outra ideia — regenera do zero).
- **Estrutura da crítica**: JSON `scores`+`total`+`strategy`+`critical[]`+`fixes[]` (correções específicas viram prompt da próxima tentativa — não genéricas).
- **Custo estimado**: ~US$ 0,005–0,02 por avaliação (visão, ≤2 imagens, 700 tokens).
- **Limitações**: avalia a imagem sem ver o creative_brief original (só o extra textual); não compara lado a lado com versões anteriores; depende da qualidade do modelo de visão.

## Controle independente (§2) — settings novos no painel

| Setting | Valores | Padrão |
|---|---|---|
| `social_eval_mode` | auto / sempre / nunca | auto (teste não avalia — econômico) |
| `social_refine_mode` | auto / nao | auto |
| `social_max_refines` | número | 2 |
| `social_eval_pos_refino` | sim / nao | sim |

`modo_teste` continua existindo (skipLayerize, 1 tentativa, sem custo extra) mas **não decide mais** a avaliação — `social_eval_mode=sempre` liga a revisão até em modo teste.

## Avaliação/refinamento sob demanda (§3-4)

Painel → "Avaliação sob demanda": escolhe o espaço → lista artes recentes (nota, versão, data) → **Avaliar** (~US$ 0,02, estimativa antes) ou **Refinar** (~US$ 0,01). O avaliador recebe: imagem, creative_brief, prompt original, copy, digests tipográfico/cromático, refs originais, objetivo. Relatório completo salvo em `meta.revisao_manual`. Refinamento gera instruções por dimensão (`tipo: localizada|recomposicao` + `preservar` + `prompt_edicao`) em `meta.refinamento` — arte original intacta.

## Comparação de versões (§5)

Cada arte registra em `meta.config`: `avaliacao` (modo), `refinamento` (teto), `reavalia_refino`, `modo_teste` — além de `prompt_v`, modelo, custo e `versoes` (todas as tentativas com nota). Matriz possível: v3 sem avaliação (`eval_mode=nunca`), v4 sem avaliação, v4 avaliada (`sempre`/`auto`), v4 refinada (refine_on + eval_pos_refino) — mesmo modelo/kit/refs/objetivo.

## Isolamento do feedback (§7)

A memória criativa consulta `social_posts` por `workspace_id` — no modelo atual **workspace = marca/cliente** (Quiosque Dumare é um workspace; o kit e o diagnóstico são do workspace). Reprovações de um cliente não vazam para outro workspace. Preferências do usuário ficam implícitas por workspace; motivos são deduplicados e limitados a 4 linhas — não acumulam restrição infinita.
