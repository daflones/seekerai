# 27 — Comparação visual com os benchmarks

> Os dois arquivos de benchmark do ChatGPT **não foram recebidos** nesta thread — só a arte entregue chegou. A comparação usa as características descritas no brief de auditoria (teste 1: "O melhor da praia acontece à mesa" — ultrarrealista, humanizada, coral+turquesa, luz natural; teste Brand Kit: "O mar chama. A mesa responde." — Cormorant+Manrope, #00AC88/#00737E/#EFB970/#172D43).

## Análise da arte entregue (a2, final-s0a2.png)

**O que está bom (nível benchmark):**
- Fotografia: golden hour realista, profundidade (taça desfocada, orla ao fundo), prato protagonista no terço inferior — consistente com os princípios das design-refs.
- Composição: título no céu (zona calma), prato ancorando, assinatura no rodapé com filete dourado — hierarquia clara, respira.
- Humanização: ambiente de quiosque real (mesa, guarda-sóis, pessoas ao fundo desfocadas).
- Copy: "Aqui a praia tem endereço." — curta, poética, gancho de localização; micro-copy descritiva.

**Onde fica abaixo do benchmark:**
- **Tipografia**: o modelo desenhou uma serifada "próxima" a Cormorant, mas não É Cormorant — glifos genéricos de IA. O benchmark usa a fonte real. Este é o gap nº 1 (tipografia renderizada por texto/AI vs fonte real do kit).
- **Identidade cromática**: arte é quente/dourada; o kit pede turquesa `#00AC88`/`#00737E` + coral `#EFB970` em fundo escuro `#172D43`. A paleta da marca **quase não aparece** — só o filete dourado remete a `#EFB970`.
- **Logo**: "Quiosque Dumare" é texto desenhado, não o logotipo real — perde a marca gráfica.
- **Acabamento**: bom, mas o benchmark "agência" tem refinamento tipográfico (tracking, itálico seletivo) que IA não reproduz.

## Hipóteses ligadas às instruções

1. **Tipografia desenhada ≠ fonte real** → MODO A depende do modelo imitar o espécime; composite (revertido) resolveria.
2. **Paleta sub-representada** → `colorDigest` lista cores mas o AD escolheu estratégia "golden hour natural" — o digest não obriga integração cromática da marca, apenas sugere.
3. **Coral do benchmark ausente** → `#EFB970` virou só o filete; o benchmark o usa como destaque protagonista.
