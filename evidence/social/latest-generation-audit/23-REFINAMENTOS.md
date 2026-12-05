# 23 — Tentativas / edições dentro da geração

`social_max_attempts=1` global, mas o workspace override `social_max_attempts=3` + `alvo=9` + `modo_teste=1` produziu 3 imagens: 1 geração + 2 **edições** (`editArtImage` — a arte anterior vira `input_references[0]`). Não houve estágio "refinamento" separado; a1→a2→a3 é o loop de tentativas com review entre elas.

## a1 — geração inicial (MODO A)

- `POST /images` gpt-image-2.6-sunburst, prompt compilado (17), 5 refs.
- Resultado (`images/tentativa-a1.png`): luz do dia, céu azul, "Aqui a praia tem endereço." branco sobre céu, ceviche de polvo em primeiro plano, suco + porção ao fundo, assinatura + micro-copy no rodapé.
- **Review: 4.55** (rubrica errada → real ~6.1) — estratégia `redesign`.

## a2 — edição (redesign)

- `editArtImage`: prompt "You are editing an existing advertising design. Apply ONLY these corrections…" + instrução redesign + `fixes[]` (não persistidos) + textos `slTexts`. `input_references[0]` = arte a1, depois as mesmas 5 refs.
- Resultado (`images/final-s0a2.png` = a arte entregue): golden hour, mesma composição base (título no céu, prato no terço inferior, vidro/porção à esq., assinatura rodapé), luz mais quente/cinematográfica, microgreens no prato.
- **Review: 5.9** — melhor nota → **selecionada para entrega** (`versions[1]`).

## a3 — edição (detail)

- `editArtImage` a partir de a2, instrução "detail" (elevar detalhes).
- Resultado (`images/tentativa-a3.png`): mais elementos (vidro+pão+planta, mais adereços no prato), céu com nuvens, luz similar.
- **Review: 4.55** com 3 falhas críticas — "excesso de elementos / poluição, perda de hierarquia". Detalhamento **deteriorou** a composição — adicionou coisas em vez de refinar.

## Seleção

`versions` em meta: a1 4.55 / a2 5.9 / a3 4.55 → `max = a2`. Algoritmo correto; a pior versão (a3) não foi entregue. Os `fixes[]` exatos e respostas brutas de cada review **não são persistidos** — só nota, `critical[]` (labels) e `strategy` por versão (meta.versoes).
