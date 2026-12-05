# 03 — Diagnóstico: preservação de referências protegidas no UCF

## Descoberta relevante para o próximo teste

A arte aprovada deste benchmark **já foi gerada com
`Permitir modificação por IA = NÃO`** (`refs[0].permiteIA: false` no
input do job — o padrão do RefPicker). Ou seja: o resultado aprovado é
um produto do caminho de PRESERVAÇÃO, não do de transformação.

O experimento planejado ("mesma foto, mesma configuração, permissão
NÃO") é **a mesma condição já executada** — uma repetição produziria
outra arte do mesmo caminho (o planner/plano mudaria a cada chamada,
mas o modo de tratamento da ref seria idêntico). Para o teste de
comparação que realmente falta: `permiteIA = SIM` (transformação
autorizada — o modelo profissionaliza a foto).

## Mecanismo atual (auditado no código)

`planReferences({ protegidasAoModelo: engine==="ucf" })` (refs.ts):

- Ref protegida (permiteIA=false + finalidade de assunto/obrigatória)
  → `destino:"modelo"` com papel de preservação — entra em
  `input_references` na posição 0.
- No bloco técnico: "foto real da marca — preserve a fidelidade do
  assunto real"; no plano: "use a foto exatamente como está, sem recriar
  nem alterar comida, tábua ou fundo".
- **Logo protegida** continua exigindo composite → cai para a V4.

## A limitação técnica (confirmada, não presumida)

**Não existe garantia determinística.** A comparação pixel a pixel da
arte aprovada prova: o modelo **reconstruiu** a cena — a foto original
não está no output; tábua, papel, porção e garnish foram redesenhados
com alta fidelidade. Neste caso funcionou superbem (produto simples,
sem embalagem/texto), mas o mesmo mecanismo pode:

- redesenhar embalagens rotuladas ou logotipos dentro da foto
  (texto da embalagem sai distorcido);
- alterar traços de pessoas (identidade facial);
- trocar detalhes de produto (quantidade, cor, formato);
- "melhorar" involuntariamente o que precisava ficar intacto.

Há ainda uma **contradição interna possível no prompt**: nesta geração
o plano dizia "REF1 preservada exatamente como está" e, no conceito,
"a mão que alcança, o vapor" — o modelo resolveu mantendo o produto
fiel e adicionando elementos ao redor. Em outra execução o mesmo texto
ambíguo poderia invadir o assunto.

## Operações efetivamente permitidas hoje (permiteIA=false)

- reenquadrar a cena para o formato (4:5) — o modelo recompõe;
- tipografia e elementos gráficos sobre áreas livres;
- elementos novos no entorno (pessoas, objetos, fundo);
- iluminação/cor globais (sem controle de escopo).

O que **não** está tecnicamente vedado (só instruído): recriar ou
alterar o assunto.

## Proposta de solução (para decisão — NÃO implementada)

**Composição em camadas com imagem original intacta (híbrido UCF+V4):**

1. O planner UCF planeja normalmente, mas declara uma **região do
   produto** na composição (ex.: terço inferior central).
2. O modelo gera apenas o "palco": cenário, tipografia, elementos
   gráficos, com um espaço reservado (sem o assunto).
3. A foto original é **composta como camada pixel-exata** sobre a área
   reservada — mesma técnica do caminho `composite` da V4
   (renderSlidePng já compõe refs protegidas intactas).

Garantia: o produto é literalmente a foto enviada — zero drift.
Custo: uma etapa de composição extra (barata, local) e a direção do
planner precisa reservar área limpa para o assunto (ajuste de prompt,
não de arquitetura).

Alternativas avaliadas:
- *Verificação pós-geração por visão* (compara arte × ref, retry em
  drift): detecta, não garante; custa uma descrição por tentativa.
- *Inpainting/máscara*: depende de suporte de edição com máscara no
  provedor — hoje o caminho gen só envia referências, sem máscara.
- *Manter status quo*: aceitável para fotos de produto simples (este
  benchmark provou), insuficiente para embalagem/logo/pessoa.

## Recomendação para o próximo teste

Como este benchmark já cobriu `permiteIA=NÃO`, o teste pendente é
`permiteIA=SIM` na mesma foto/lead/formato — compara transformação
autorizada × preservação instruída sobre o mesmo assunto.
