# Estado dos bugs anteriores (§16) + Auditoria do avaliador (§17)

## Bugs da auditoria V4 — estado real após esta implementação

| # | Bug | Estado | Correção |
|---|-----|--------|----------|
| A | reviewPrompt (rubrica V1) enviado com promptV="v4" mas parseado por parseReviewV3 → nota ×0.75 | **CORRIGIDO** | pipeline.ts: `(promptV==="v3" || promptV==="v4" ? reviewPromptV3 : reviewPrompt)` — rubrica e parser casam |
| B | creativeMemory selecionava coluna `copy` inexistente em social_posts → select falhava → memoria_usada:false permanente | **CORRIGIDO** | select "id,meta"; títulos/temas reconstruídos de meta (m.copy, m.title, m.objetivo) |
| C | Design-refs selecionadas SEMPRE descartadas quando manual+spec+IG esgotavam cap 5 → digest ia ao AD, imagem nunca ao gerador | **CORRIGIDO** | refs.ts: refs selecionadas têm até 2 vagas garantidas além da sobra (reais continuam na frente na ordem) |
| D | Espécime tipográfico falhava silenciosamente (`.catch(()=>null)`) | **CORRIGIDO** | console.warn diagnóstico no lab e no pipeline |
| E | social_lab_runs nunca persistia (RPC configure_app_setting falhando silenciosamente) | **CORRIGIDO** | upsert direto jsonb em app_settings + log de erro |
| F | Truncamentos do briefing (480/900) | mantido | não alterado — característica da V4; o caminho intent não usa briefing nem copyPromptBlock |
| G | Contraste do espécime (fundo escuro fixo) | mantido | não alterado; no caminho intent o espécime é opcional (off por padrão) |

Todos os fixes são isolados e compatíveis com a V4 — nenhum prompt
criativo antigo foi reformulado para "corrigir" comportamento.

## Auditoria do avaliador — nota 6.2 / tipografia 5 no benchmark aprovado

Registros existentes analisados (sem nova chamada multimodal):

- O lab usa `reviewPrompt` (rubrica V1) + `parseReview` — aqui rubrica e
  parser CASAM (o bug A só afetava o caminho runGenArt com promptV=v4).
- O 6.2 é portanto uma nota V1-rubrica genuína, não deflacionada por bug.
- A nota de tipografia=5 é explicável pela rubrica: ela mede aderência a
  fonte/peso esperados — o gerador aproximou Cormorant/Manrope sem
  espécime; o avaliador não reconhece "nomeou a fonte certa" como mérito,
  só o resultado visual vs. ideal rígido.
- Divergência com aprovação visual do usuário = LIMITAÇÃO da rubrica, não
  defeito da arte: a rubrica penaliza desvio de composição ideal fixa e
  não precifica coesão artística nem a integração natural da paleta.

Classificação: preferência estética + critério rígido — NÃO falha de
fidelidade (todos os 6 textos renderizados corretamente) nem técnica.
Nenhuma nota foi alterada artificialmente.

## Avaliação no caminho intent
OFF por padrão (social_intent_eval="0") — primeira geração sai limpa para
avaliação humana. Quando ligada: 1 revisão com reviewPromptV3+parseReviewV3
(par rubrica/parser correto), sem loop, sem refinamento. O avaliador
permanece disponível sob demanda (modo pipeline do lab + edição).
