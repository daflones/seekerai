# Validação — preparação do teste Intent V1

## Implementação preservada
- Commit local `c49b25d` em `main` (SEM push — o ambiente de teste é
  local; push/deploy não eram necessários para disponibilizar).
- Evidence/ e este diretório permanecem locais (não versionados).
- Rollback do código: `git revert c49b25d` ou `git checkout be348a0 -- <arquivos>`.
- Volta à V4 em runtime: social_engine="v4" no workspace.

## Configuração confirmada para o teste (workspace Dumare apenas)
- Creative Intent Engine V1: social_engine="intent" — OK
- Planner: anthropic/claude-opus-4.8 (social_modelo_ad — vence prefer:groq) — OK
- Imagem: openai/gpt-image-2.6-sunburst, quality high (social_img_premium / seleção no lab) — OK
- Brand Kit: versao=24 status=aprovado — OK
- Formato 4:5: selecionar "Retrato 4:5" no lab — manual
- Referências IG: mesma seleção automática por score do pipeline —
  ATENÇÃO: o conjunto escolhido depende do pedido; não é garantido
  ser idêntico às 4 do benchmark (ig-5,8,2,1). O mecanismo é o mesmo.
- Refs profissionais: social_intent_profs="0" — OFF — OK
- Espécime tipográfico: social_intent_typo_spec="0" — OFF — OK
- Avaliação: social_intent_eval="0" + eval auto OFF no lab intent — OK
- Refinamento: social_max_refines="0" — OK
- Uma geração: social_max_attempts="1" — OK

## Registro integral (§22) — o que fica persistido
Via lab (social_lab_runs → run.resultados[]):
  prompt_inteligencia · prompt_tecnico · prompt_enviado · payload
  sanitizado (modelo, aspect_ratio, quality, input_references) ·
  run.intent_resposta (resposta bruta do planner) · url da arte ·
  tempoMs · costUsd · review:null (eval off)
Via produção (social_posts.meta):
  intent_resposta · prompt_inteligencia · prompt_tecnico · prompt_enviado
  · intent_{objetivo,conceito,racional,visible_text,modelo} ·
  refs_manifest + refs_enviadas · tempos_ms · custo_usd · phash

## Como testar
/admin/social-ia → Laboratório → Dumare → Retrato 4:5 →
modo "Creative Intent Engine (1 chamada)" → objetivo simples, ex.:
"crie um post institucional sobre a experiência do quiosque" →
modelo gpt-image-2.6-sunburst → Confirmar e gerar.
