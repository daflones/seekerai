# Comparação — Prompt manual (Benchmark aprovado) × Prompt automático (Intent 01)

## A. Prompt manual aprovado — trechos-chave
- "Tipografia: **Cormorant Garamond** para títulos e **Manrope** para textos complementares." — famílias nomeadas DENTRO do prompt ao modelo
- Paleta com **6 HEX explícitos**: #00AC88, #00737E, #EFB970, #172D43, #ECF3F9, #1D2227 — com nomes de papel
- "Utilize o dourado para destacar informações importantes" — instrução de uso da cor
- "Não invente ofertas, garantias ou **logotipos**" — guarda anti-logo
- 6 textos finais escritos entre aspas + hierarquia ("contraste de escala, pesos, estilos e cores")
- "tipografia refinada", "acabamento de agência profissional"
- ~2.300 chars + sufixo técnico

## B. Prompt automático (planner opus-4.8) — trechos-chave
- "Tipografia com personalidade litorânea e sofisticada — **um título manuscrito ou com leve toque orgânico que remeta ao artesanal da praia**, combinado com um apoio em sans-serif limpo" — **NÃO nomeia Cormorant/Manrope**
- "A paleta deve nascer da própria cena praiana: **os dourados e âmbares do entardecer**, os azuis e turquesas do mar... **o vermelho-coral dos frutos do mar**" — paleta reinterpretada como cena; **NENHUM HEX citado**
- "um **gastro-beach bar carioca**" — **erro factual**: Dumare fica na Praia do Julião (Ilhabela), não é carioca
- 2 textos: "A experiência é Dumare" + "Frutos do mar, pôr do sol e música ao vivo" — copy genérica
- ~1.940 chars

## C. O que foi efetivamente enviado ao gerador
- Manual: prompt verbatim + CANVAS + guarda ortografia/mockup
- Automático: image_prompt acima + TECH-BLOCK (canvas, refs, textos, mockup) — **sem linha anti-logo** (logo:false no lab)

## Análise item a item
| Dimensão | Manual | Automático | Efeito |
|---|---|---|---|
| Tipografia | Famílias nomeadas explicitamente | "manuscrito/orgânico" — inventou estilo | Gerador executou brush script (reprovado) |
| Paleta | 6 HEX com papéis | "âmbares/coral" — sem HEX | Laranja saturado dominou |
| Uso da cor | "dourado para destacar" + integrar à cena | "nascer da cena" | Sol alaranjado engoliu a identidade |
| Identidade = obrigação | "identidade visual do Brand Kit aprovado" | tratada como atmosfera inspiracional | Sofisticação perdida |
| Veracidade | "não invente" | inventou "carioca" + logo | Factual errada + logo falsa |
| Copy | 6 textos autorais com hierarquia | 2 textos genéricos | "campanha de bar festivo" |
| Liberdade | "liberdade para definir composição" | idem espírito | Ok |
| Chars/tokens | ~2.300 (~600 tok) | ~1.940 (~500 tok) + tech ~300 | Similar |

## Conclusão da comparação
O manual manda a IDENTIDADE com nomes e códigos ao modelo de imagem; o
automático produziu ATMOSFERA — e a atmosfera (praia/sunset) redefiniu
tipografia e cor. A diferença de qualidade não veio do modelo nem das
refs (idênticas): veio da ausência dos nomes das fontes, dos HEX e das
guardas de veracidade no texto final.
