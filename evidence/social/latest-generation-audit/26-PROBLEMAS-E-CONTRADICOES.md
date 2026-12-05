# 26 — Problemas e contradições (auditado)

Cada achado classificado. Localização no código onde aplicável.

## BUGS confirmados

### P1 — Régua da avaliação incompatível com o parser [CONFIRMADO POR CÓDIGO]
`pipeline.ts:1644` `candidateReview = (promptV === "v3" ? reviewPromptV3 : reviewPrompt)` — com `prompt_v="v4"` usa a rubrica **V1**; `pipeline.ts:1774` parseia com `parseReviewV3` (esperado chaves v3). `diagramacao` (15%) e `fidelidade_refs` (10%) zeram na recomputação ponderada → **nota final ≈ média real × 0.75**. 5.9 exibido ≈ 7.8 real. Toda nota v4 deflacionada ~25% — possivelmente o que mantém o sistema "preso" em 4-6.

### P2 — Memória criativa sempre vazia [CONFIRMADO POR CÓDIGO]
`pipeline.ts:1145` `.select("id,meta,copy")` — coluna `copy` inexistente → query falha silenciosamente → `memoria_usada:false` permanente. Temas/títulos/linguagens/phash nunca voltam ao AD → anti-repetição por memória é placebo.

### P3 — Design-refs ao avaliador mas não ao gerador [CONFIRMADO POR REGISTRO]
`planReferences` descartou as 2 design-refs do payload do gerador (capacidade 5 preenchida por espécime+4 IG), mas o avaliador recebe as imagens + o critério `fidelidade_refs`. O avaliador cobra fidelidade a referências que o gerador nunca viu. (`meta.refs_manifest` destino:"descartada".)

### P4 — Design research externo falhou silenciosamente [CONFIRMADO POR REGISTRO]
`meta.design_research.status="sem_analise"` — `researchDesignRefs` retornou null; o AD não recebeu digest de referências da web (Serper/fetch). Erro engolido sem sinalização.

### P5 — Copy/AD/fixes brutos não persistidos [CONFIRMADO POR CÓDIGO]
Respostas JSON brutas do copywriter e AD, e `fixes[]` de cada review, não são gravados — impossibilita auditoria completa e replay das decisões. Só derivados vão a `meta`.

## Contradições / tensões de design

| Tensão | Evidência |
|---|---|
| `alvo=9` + `modo_teste=1` | Arte 5.9 é entregue "com sucesso" (sub-target OK em teste) mas `versions` gasta 3 chamadas pagas perseguindo 9 |
| Edição "detail" | Instrução genérica tende a ADICIONAR elementos → a3 piorou (poluição = exatamente o que o avaliador penaliza) |
| Prompt v4 extenso | AD recebe system v4 + 4 digests + refs desc; brief compilado tem ~2-3k chars — risco de over-instruction vs liberdade |
| `incluir_textos=true` + `usar_logo=nao` | Modelo desenha textos (inclusive "Quiosque Dumare") mas logo real nunca aparece — tipografia do texto ≠ fonte do arquivo logo |
| Espécime tipográfico como ref | Modelo deve imitar Cormorant/Manrope vistos num PNG — indireto; composite resolveria mas foi revertido |

## Hipóteses (não confirmadas)

- A nota baixa e o loop redesign→detail podem ser parcialmente **calibração do avaliador**, não qualidade real — a arte a2 é visualmente boa.
- Com memória criativa morta, repetição de conceitos entre gerações é esperada — pode explicar "mesma cara" relatada historicamente.
