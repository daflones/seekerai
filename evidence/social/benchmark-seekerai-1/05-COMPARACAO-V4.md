# 05 — Comparação técnica: Creative Engine V4 (auditada) × Benchmark SeekerAI 1

Base A = geração auditada (post `f3e6f86b`, 02:52, prompt_v=v4, MODO A, 3 tentativas, nota registrada 5.9/real ~7.8)
Base B = Benchmark SeekerAI 1 (lab modo `benchmark`, 14:18, 1 tentativa, aprovada pelo usuário)

## Mesmo modelo, mesma mecânica — o que NÃO mudou

| Elemento | A (V4) | B (Benchmark) |
|---|---|---|
| Modelo de imagem | gpt-image-2.6-sunburst | idem |
| Endpoint/mecânica | `POST /images` + `input_references` URLs | idem |
| Refs IG | ig-5, 8, 2, 6 (top scoring) | ig-5, 8, 2, **1** (antirrepetição moveu 6→1) |
| Espécime tipográfico | input_references[0] ✓ | provavelmente ausente (falha silenciosa) |
| Formato | feed 1:1 | portrait 4:5 |
| Review | gemini-3.1-pro, rubrica V1 (bug) | `reviewPrompt` — mesma rubrica V1, nota não persistida |
| Upload | site-assets/social/…/gen/ | site-assets/social/lab/ |

## O que a V4 tinha e o Benchmark removeu (etapa a etapa)

| Etapa V4 | O que ela produzia | B |
|---|---|---|
| **Copywriter** (sonnet-4.6) | objetivo/conceito/caption/hashtags + textos da arte | ❌ — textos vieram escritos no prompt do usuário |
| **Art Director** (opus-4.8, system ~370 linhas + 12 doutrinas) | 3 conceitos + Creative Brief (composição, tipografia, cores, fotografia, hierarquia, negativos) | ❌ |
| **Compilador** (`compileImagePrompt`) | prompt final ~2-3k chars com bloco RESTRIÇÕES rígido | ❌ — prompt = texto natural do usuário + 2 linhas técnicas |
| **Digests** typo/color (texto ao AD) | famílias/pesos/tracking/hexes por papel | ❌ — paleta/fontes vieram ESCRITAS no prompt (o humano fez o digest) |
| **Design research externo** | falhou (`sem_analise`) | ❌ |
| **Digest Reference Library** | princípios das 2 artes aprovadas ao AD | ❌ |
| **Memória criativa** | bugada — sempre vazia | ❌ |
| **Loop de tentativas + edições** | a1→a2(redesign)→a3(detail), 3 chamadas pagas | ❌ — **1 chamada** |
| **Layerize, logo composto, spec_editavel** | post-editável | ❌ |
| **Persistência de post + créditos** | `social_posts` + reserva | ❌ (só run no lab — que falhou ao persistir) |

## O que o prompt do usuário fez que a cadeia V4 não faz

1. **Textos completos e finais, escritos por um humano** — 6 blocos com hierarquia explícita (título/qualificador/corpo/kicker/CTA/assinatura). Na V4 o copywriter produziu só título + assinatura + micro — densidade menor porém decidida por IA.
2. **Paleta como direção de cena, não de elementos** — *"Integre essas cores naturalmente à direção fotográfica, ao ambiente, aos detalhes gráficos e ao tratamento tipográfico"* + a guarda *"não altere artificialmente as cores dos alimentos"*. Resultado visível: mesa petróleo/turquesa, oceano turquesa, CTA dourado, filete dourado — `#00AC88/#00737E/#EFB970` presentes NA CENA. Na arte V4 a paleta mal aparecia (só filete).
3. **Autonomia explícita** — *"Tenha liberdade para definir composição, iluminação, enquadramento, hierarquia tipográfica"*. A V4 força o AD a decidir composição/hierarquia e o compilador empacota como instruções — cadeia de 2 interpretações antes do modelo.
4. **Todas as regras num texto só, coeso** — um único parágrafo lógico vs system+doctrines+digests montados em blocos.

## Hipóteses da melhoria (classificadas)

- **[forte] Prompt natural + autonomia**: o prompt humano já continha o que a cadeia V4 tenta gerar (direção de cena, paleta contextual, textos finais) — e numa forma que o modelo executa melhor que o brief compilado (blocos rotulados CONCEITO/COMPOSIÇÃO/RESTRIÇÕES são mais rígidos).
- **[forte] Paleta orientando a cena**: único delta comprovável visualmente — a arte B usa as cores da marca em ambiente/materiais; a arte A não. Vem do texto do prompt, não de código.
- **[média] Ausência do loop**: 1 chamada, zero redesign — a V4 gastou 2 edições extras sem ganho líquido (a3 piorou).
- **[fraca] Referências**: quase idênticas (3/4 iguais) — não explica o salto.
- **[nula] Modelo**: o mesmo — não explica.
- **[contexto] Espécime ausente em B e tipografia melhor**: sugere que o espécime não era o fator — o prompt NOMEAR "Cormorant Garamond/Manrope" textualmente bastou.

## Conclusão

A melhoria veio de **(a) um prompt em linguagem de direção criativa que trata a identidade como direção de cena** + **(b) autonomia de execução** — e não de infra de referências ou modelo. Isso aponta o caminho da inteligência automática: gerar **programaticamente** um brief de INTENÇÃO desse nível (como o Direct Creative propõe) em vez de compilar especificações.
