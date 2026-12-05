# Auditoria da última geração — Quiosque Dumare

**Geração auditada:** post `f3e6f86b-a915-4eb3-bb98-c14765203c54` · job `e827667f-25f2-46e1-9173-661c5a7f3bd1`
**Quando:** 2026-12-05 02:52:57 → 02:58:14 UTC (~5min17s)
**Commit no momento:** `be348a0` (revert ao snapshot — código funcionalmente igual a `6158258`)
**Resultado:** arte 1024×1024, nota registrada **5.9**, custo **US$0.3087**, 3 tentativas (a1 4.55 → a2 5.9 ✓ → a3 4.55)
**Modo:** gen (MODO A — modelo desenha arte completa com textos), premium, prompt_v **v4**

## Achados principais (classificados)

1. **[CONFIRMADO POR CÓDIGO — BUG] Régua v1 × parse v3**: `pipeline.ts:1644` escolhe `reviewPrompt` (rubrica v1) quando `prompt_v=v4`, mas `pipeline.ts:1774` parseia com `parseReviewV3`, que espera chaves v3 (`diagramacao` 15%, `fidelidade_refs` 10%). Esses dois critérios zeram na recomputação → **total ≈ média real × 0.75**. A nota 5.9 corresponde a uma arte de ~7.8 na escala do avaliador. Todas as notas v4 desde a introdução do prompt v4 estão deflacionadas ~25%.
2. **[CONFIRMADO POR CÓDIGO — BUG] Memória criativa morta**: `creativeMemory` (`pipeline.ts:1145`) faz `.select("id,meta,copy")` em `social_posts`, mas a coluna `copy` não existe → a query falha sempre, `memoria.texto` é sempre `""` e `memoria_usada=false`. Anti-repetição por memória nunca funcionou em produção.
3. **[CONFIRMADO POR REGISTRO] Design refs descartadas do modelo de imagem**: as 2 refs da biblioteca (score 7 cada) foram selecionadas pelo digest mas `planReferences` marcou `destino:"descartada"` — as 5 vagas foram ocupadas por espécime + 4 fotos do IG. Elas chegaram ao AD (digest textual) e ao **avaliador (imagens reais)**, não ao gerador.
4. **[CONFIRMADO POR REGISTRO] Design research Serper**: `design_research.status="sem_analise"` — `researchDesignRefs` retornou null (falha silenciosa); o AD não recebeu digest de referências externas da web nessa geração.
5. **[CONFIRMADO POR CÓDIGO] Copy/brifing não persistidos**: a resposta JSON do copywriter, a resposta bruta do AD e os `fixes[]` de cada revisão não são gravados — `meta.versoes` guarda só nota/críticas/estratégia. Reconstruções dessas partes estão marcadas.
6. **[VALIDADO] Reconstruções exatas**: `typoDigestForAD`, `colorDigestForAD` e `compileImagePrompt(brief)` rodados localmente produzem saída **byte a byte idêntica** ao persistido — o `17-PROMPT-FINAL-IMAGEM.txt` é exato, não aproximado.

## Pipeline real (resumo)

input(sem refs, sem prompt livre) → pool (assets logo×37 + 10 IG + foto lead) → IG refs classificadas (cache, gpt-4o-mini p/ novas) → copywriter sonnet-4.6 → AD opus-4.8 (system v4 + digests + refs desc + design digest) → brief → compileImagePrompt → gpt-image-2.6-sunburst /images ×3 (gen → edit redesign → edit detail) → review gemini-3.1-pro ×3 (rubrica errada) → best=a2 → layerize (vision, 4 textos + base jpg) → post salvo.

## Custo

US$0.3087 total (3 gerações/edições + 3 avaliações). Saldo OR descontado separadamente por chamada — só o total é persistido.
