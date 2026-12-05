# CORREÇÕES ADICIONAIS + TESTES — UCF V1

## Correções aplicadas (não eram do escopo do motor, foram pedidas no §14/§16)

### §14A — `planReferences` em `refs.ts`
ANTES: `const capacidadeIg = hasSubject ? 0 : ...` — qualquer referência
manual marcada como assunto principal ZERAVA as referências do
Instagram, mesmo quando habilitadas e relevantes.
DEPOIS: `capacidadeIg = cap - manual - spec - reservaDesign` — a manual
continua protagonista (primeira no payload, ou composite intacta), e o
IG complementa ambiente/produto/contexto. Nunca substitui a principal.

### §14B — orçamento de referências
ANTES: `designSel` podia ultrapassar `cap` silenciosamente (a "garantia"
de 2 vagas somava vagas extras além do orçamento).
DEPOIS: `designReserva = min(2, design)` é descontada do IG antes da
montagem → design entra SOMENTE com capacidade; quando as obrigatórias
esgotam `cap`, a design ref sai como "descartada" com motivo registrado
("capacidade esgotada por referências reais do cliente (prioridade) —
limitação registrada").

### §16 — logo OFF sem guarda
ANTES: `intentTechBlock` com `logo:false` não dizia nada → o gerador
inventou "DUMARE" no porta-guardanapos (teste 01).
DEPOIS: `ucfTechBlock` com `logo:"off"` inclui guarda explícita:
"Não invente logotipo, símbolos como se fossem oficiais, marca-d'água
ou assinatura — o nome da marca só aparece como texto normal quando
fizer parte dos textos autorizados."
`comTextos:false` também ganha guarda: "A arte NÃO contém títulos,
legendas, CTAs ou textos publicitários."

### §11 — contexto do planner empobrecido no lab
ANTES: o lab intent não passava endereço verificado, tom de voz,
posicionamento, personalidade do kit, produtos, nem memória criativa —
o planner inventou "gastro-beach bar carioca".
DEPOIS: `ucfContext()` monta o contexto completo — verificado rotulado
como FATO (endereço, avaliação, horário) × inferido rotulado como
HIPÓTESE DE IA (nicho, público, posicionamento atual, resumo do
diagnóstico) + posicionamento/personalidade/tom de voz do kit +
produtos + memória. A mesma função serve produção, lab e preview (§19).

### §23 — rastreabilidade integral
Novo `meta` do caminho UCF grava: `ucf_system` (system prompt
integral), `ucf_user` (user prompt integral — era o gap do teste 01),
`ucf_resposta` (bruta), `ucf_parsed`, `ucf_validacoes`, `ucf_modelo`,
`prompt_universal`, `prompt_tecnico`, `prompt_enviado`,
`refs_manifest`, `refs_enviadas`, `tempos_ms{planner,imagem}`.
Nada mais depende de reconstrução.

## Testes executados (zero chamadas pagas)

`npx vitest run src/lib/social` — **164 testes, 10 arquivos, verde**
+ `npx tsc --noEmit` limpo.

- `ucf-engine.test.ts` (novo, 28 testes):
  - parser (JSON puro, markdown, campos alternativos, rejeição de
    resposta vazia)
  - identidade por nicho — 10 fixtures (restaurante, barbearia,
    psicologia, advocacia, farmácia, odontologia, estética,
    informática, arquitetura, moda) com identidades diversas; verifica
    famílias+HEX exatos no prompt e ZERO vazamento da identidade do
    Dumare (§2/§22)
  - builder condicional: arte sem texto omite bloco tipográfico; sem
    kit omite bloco de identidade; textos autorizados vencem planner;
    sem coordenadas/pixels (§6)
  - tech block: guards logo off/arquivo, textos off (§16)
  - validação: sentença com tipografia estranha removida; campo
    inteiramente conflitante → `ucf_identity_conflict`; HEX estranho
    removido; textos descartados com comTextos=false; sem direção →
    inválido (§18)
  - fixture C: estrutura do benchmark preservada (famílias, HEX,
    textos, liberdade, fechamento)
  - user prompt: verificado × inferido rotulados (§12)
- `refs.test.ts` / `reflibrary.test.ts` / `art-production.test.ts`
  atualizados para o novo contrato do §14 (IG complementa; design
  dentro do orçamento; limitação registrada).

## Exemplos simulados de nichos

Os 10 fixtures do teste produzem prompts de identidades distintas —
Bebas+Archivo na barbearia, Fraunces+Karla na psicologia, Poppins na
farmácia popular, Space Grotesk na informática etc. Nenhum impõe a
estética do Dumare. Marcados como simulados (fixtures, sem chamadas).
