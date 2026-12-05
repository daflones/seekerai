# COMPARAÇÃO — PROMPT MANUAL APROVADO × UCF V1 (fixture C)

Fontes: `../creative-intent-test-01/PROMPT-MANUAL-BENCHMARK.txt` (2429
chars, aprovado) × `03-PROMPT-UNIVERSAL-FIXTURE-C.txt` (3.460 chars de
prompt + bloco técnico — regenerado após o refinamento a partir do
**Brand Kit V24 real**, sem campos preparados manualmente).

## O que o teste C prova sobre o BUILDER (não sobre o planner)

| Elemento do manual | Presente no UCF? | Como |
|---|---|---|
| "Crie uma arte profissional de social media para {{marca}}, {{contexto}}, com personalidade {{x}}" | ✓ quase literal | mesmo gabarito, variáveis dinâmicas |
| Formato + acabamento de agência | ✓ | parágrafo 2 idêntico em espírito |
| Objetivo + conceito + sensação | ✓ | mesma construção "transmitir X, explorando Y, despertando Z" |
| "Utilize a identidade visual do Brand Kit aprovado" | ✓ | parágrafo literal |
| Famílias tipográficas com aparência | ✓ | `ucfTypoIdentity` — famílias + aparência aprovada, sem dump da V4 |
| HEX + aparência + função cromática | ✓ 6 principais + auxiliares | `ucfPaletteIdentity` — `#00AC88 — turquesa vibrante, dominante.` (nome confiável do kit ou descrição local conservadora) |
| "Integre naturalmente essas cores…" | ✓ | parágrafo literal + preservação de cores reais |
| Textos exatos | ✓ | bloco `"…"` por linha |
| Hierarquia visual | ✓ condicional | só entra quando há textos |
| Elementos gráficos permitidos | ✓ | parágrafo literal |
| "sem aparência de template genérico" | ✓ | literal |
| Orientação das referências | ✓ | código (papéis) + criativo (planner) |
| Liberdade artística | ✓ | parágrafo literal |
| Restrições | ✓ ampliado | veracidade + humanização (quando definida) |
| Fechamento | ✓ | literal |
| Anti-logo-inventado | ✓ NOVO | guarda do §16 — o manual tinha "não invente logo"; o UCF torna estrutural |

## Diferenças intencionais

1. **Identidade garantida pelo código** — no teste 01, o planner recebeu
   os digests e escolheu "tipografia manuscrita" + "âmbares". No UCF,
   `Cormorant Garamond`, `Manrope` e os 6 HEX estão no prompt final por
   construção — o planner não pode removê-los nem substituí-los
   (`validateUcfPlan` remove sentenças que proponham fonte/HEX
   estranhos, ou aborta o planejamento).
2. **Planner enxuto** — não escreve o prompt; entrega 9 campos
   criativos curtos. Menos superfície para divergir.
3. **Veracidade explícita** — a restrição "apenas informações
   verificadas" agora é parágrafo permanente (o "carioca" inventado do
   teste 01 não passaria: endereço vem do lead como FATO).
4. **Condicional** — arte sem texto não recebe bloco tipográfico;
   sem kit aprovado não há bloco de identidade; CTA nunca é forçado.

## O que ainda não é garantido (honesto)

- A qualidade ARTÍSTICA do planner automático (teste D) — o fixture C
  só valida que o builder preserva a estrutura aprovada. O teste real
  é o `ucf` automático via Preview → geração.
- `validateUcfPlan` detecta conflitos estruturais, não incoerência
  semântica (ex.: conceito medíocre mas válido passa).
