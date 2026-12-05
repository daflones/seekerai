# DIAGNÓSTICO — Por que o planner automático reprovou onde o manual passou

## Veredicto central (CONFIRMADO)

O planner **recebeu** a identidade correta — e **escolheu não usá-la**.

TYPO-DIGEST (enviado, verbatim): "IDENTIDADE TIPOGRÁFICA APROVADA
(obrigatória — não substituir): títulos: Cormorant Garamond... textos:
Manrope... REGRAS: use EXATAMENTE estas famílias".

COLOR-DIGEST (enviado, verbatim): "IDENTIDADE CROMÁTICA APROVADA
(obrigatória — só cores da paleta): primaria #00ac88; secundaria #00737e;
destaque #efb970...".

O image_prompt produzido não cita Cormorant, Manrope, nenhum HEX.
Cita "título manuscrito/orgânico" e "âmbares/coral" — o OPOSTO da regra.

## Origem de cada problema (§4–§6)

### Tipografia manuscrita — origem: PLANNER (confirmado)
- O digest continha as fontes corretas: SIM, verbatim acima.
- O image_prompt menciona as famílias: **NÃO** — recomendou explicitamente
  "título manuscrito ou com leve toque orgânico que remeta ao artesanal".
- Instrução contraditória: parcial — o INTENT_SYSTEM diz "nomeie as
  famílias aprovadas" mas também "intenção, não microgerenciamento";
  o planner resolveu o conflito descartando a regra explícita do user.
- Tech block não alterou tipografia (não contém nada de typo).
- O gerador apenas executou o que foi pedido.

### Laranja saturado — origem: PLANNER (confirmado)
- HEX corretos encaminhados: SIM (digest).
- O planner escolheu: "dourados e âmbares do entardecer" — interpretou
  #efb970 como luz de pôr do sol saturada; a direção "a paleta deve
  nascer da cena" (alinhada ao INTENT_SYSTEM) fez o sol comer a marca.
- Instagram NÃO influenciou — refs são as mesmas do benchmark.

### Logo inventado — origem: lacuna no tech block do lab (confirmado)
`intentTechBlock({logo:false})` omitiu a linha "não desenhe logotipo" —
e o image_prompt não pedia "não invente logo" (o manual pedia). O
gerador desenhou "DUMARE" no porta-guardanapos por iniciativa própria.

### Copy genérica + "carioca" — origem: PLANNER (confirmado)
"A experiência é Dumare / Frutos do mar, pôr do sol e música ao vivo" —
safe e genérica. "gastro-beach bar **carioca**" é fato inventado
(Dumare = Praia do Julião, Ilhabela) — apesar da regra de veracidade
do INTENT_SYSTEM, nada no user prompt dizia a localização (o campo
negocio_verificado com endereço não é passado no caminho do LAB).

## A questão §9 — identidade virou opcional?

**SIM — essa é a falha estrutural confirmada.** O INTENT_SYSTEM lista a
identidade como conhecimento aplicável ("a paleta PODE orientar a cena",
"nomeie as famílias") mas nunca estabelece a hierarquia:

  IDENTIDADE (fontes, cores, marca, fatos) = não-negociável
  EXECUÇÃO (composição, luz, conceito, enquadramento) = liberdade

Ao remover o condicionamento da V4, o system prompt removeu junto a
fronteira entre o que é obrigação e o que é liberdade. O planner,
instruído a comunicar "intenção", tratou nomes de fonte e HEX como
microgerenciamento — e descartou-os.

### Por que o manual funcionou
O prompt manual carrega os nomes/HEX DENTRO do prompt ao modelo de
imagem. No fluxo intent, a identidade existe só no user prompt do
planner — se o planner não a transcreve, ela nunca chega ao gerador.
Há uma falha de arquitetura: a identidade depende de ser ecoada pelo
planner em vez de ser garantida pela montagem do prompt final.

## Hipóteses a verificar (não confirmadas)
1. Se o image_prompt contivesse os nomes/HEX, o sunburst os executaria
   (o benchmark sugere fortemente que sim).
2. Garantir a identidade no TECH-BLOCK (não só no user do planner)
   eliminaria a dependência do eco do planner.
3. Um passo de validação (visible_text + check de "image_prompt cita
   famílias e pelo menos 2 HEX") pegaria a regressão antes de gastar.

## Execução real (§8 — confirmado)
- Engine: lab modo "intent" — NÃO houve fallback pra V4
- Planner: anthropic/claude-opus-4.8 (confirmado, intent_modelo)
- Imagem: openai/gpt-image-2.6-sunburst, quality high, 4:5, 1232×1536
- 1 geração; avaliação OFF; refinamento OFF
- Custos: imagem $0.0854 (registrado) + planner ~$0.02–0.05 (estimado)
- Tempo: 46,2s imagem + ~10–20s planner (estimado)
- Refs: ig-5,8,2,1 — idênticas ao benchmark; sem espécime; sem design-lib

## Classificação
- CONFIRMADO: planner recebeu identidade e a descartou; fonte da
  tipografia/paleta/logo/copy = decisões do planner; refs idênticas;
  ausência da guarda anti-logo no lab; modelo planner = opus-4.8.
- RECONSTRUÍDO: INTENT-USER-PROMPT.txt (montado com os mesmos dados/
  funções do código — o lab não persiste o user prompt; gap real).
- HIPÓTESE: correções propostas na seção acima.
- INDISPONÍVEL: custo exato do planner (chatText não retorna usage).
