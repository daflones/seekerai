# Creative Intent Engine V1 — Arquitetura

## Princípio
Caminho ALTERNATIVO e direto — não é uma etapa a mais da V4. Uma única
chamada de planejamento criativo produz `image_prompt` + `caption` +
`hashtags` + `visible_text`; o prompt vai direto ao modelo de imagem,
recebendo só o bloco técnico essencial (canvas, papel das referências,
regras de texto/logo, guarda de qualidade).

Base de design: Benchmark SeekerAI 1 (aprovado) — direção natural,
coesa e contextualizada; intenção artística em vez de microespecificação;
paleta orientando a cena; liberdade de execução ao gerador. O prompt do
Dumare NÃO virou template: o system prompt ensina COMUNICAÇÃO criativa
(como dirigir intenção a um artista sênior), sem frases, nichos ou
estrutura fixa do benchmark.

## Fluxo (1 slide, modo gen, workspace com social_engine=intent)

```
pedido (tipoPost + prompt do usuário)
  → contexto do negócio (lead verificado + diagnóstico inferido, rotulados)
  → Brand Kit ativo (tipografia digest + paleta digest)
  → referências (planReferences: manuais → espécime(opc.) → IG → design-lib)
  → memória criativa (anti-repetição — funcional após fix do bug B)
  → UMA chamada chatText (modelo = social_modelo_ad do workspace)
      INTENT_SYSTEM + intentUserPrompt(ctx)
  → parseIntentResponse → {image_prompt, visible_text, caption, hashtags,
     objetivo, conceito, racional}
  → prompt_enviado = image_prompt + intentTechBlock (separado e registrado)
  → genArtImage (modelo social_img_* do tier, refs como input_references)
  → uploadGen (original persistido) + pHash anti-repetição
  → spec mínimo (art0 + logo0) — editor continua funcionando;
    layerize adiado para quando o usuário pedir edição
  → avaliação OPCIONAL (social_intent_eval=1): 1 revisão, sem loop
  → insert social_posts (caption/hashtags/objetivo da própria chamada)
    meta.engine="intent" com rastreabilidade completa
```

## O que foi REMOVIDO neste caminho (presentes só na V4)
copywriter separado · AD V4 + adSystem + doutrinas · parseAd/composites
· Creative Brief (parseCreativeBrief) · compilador compileImagePrompt
· copyPromptBlock + checklist de textos · digests de design-refs para o AD
· pesquisa externa de design · loop attemptCap/refinamento · layerize
automático · 3 conceitos. Tudo isso CONTINUA intacto na V4 — o ramo
intent retorna antes.

## Gates / flags (escopo workspace — preferencias.settings)
- social_engine = "intent" | "v4" (default v4 — produção intocada)
- social_intent_typo_spec = "1"|"0" (espécime opcional — default off)
- social_intent_profs = "1"|"0" (refs profissionais — default off)
- social_intent_eval = "1"|"0" (avaliação única — default off)
- modelo de planejamento = social_modelo_ad do workspace

Fallbacks: refs manuais PROTEGIDAS (permite_ia=false com finalidade de
sujeito) exigem composite → o fluxo cai para a V4 automaticamente.
Carrossel e modo layers também seguem a V4.

## Encaminhamento ao gerador (§15)
Três artefatos gravados separadamente em meta:
- prompt_inteligencia: image_prompt exato produzido pela inteligência
- prompt_tecnico: bloco técnico acrescentado (canvas/refs/texto/logo/guarda)
- prompt_enviado: concatenação final enviada ao modelo
Permite auditar se a direção criativa foi preservada sem interferência.

## Rastreabilidade (§22) — meta do post
intent_objetivo / intent_conceito / intent_racional / intent_visible_text
/ intent_modelo (planner efetivo) · refs_manifest + refs_enviadas
(url+papel) · tempos_ms {inteligencia, imagem} · custo_usd · phash ·
modelo (trail de todos os modelos) · avaliacao ("desativada"|nota).

## Custos estimados por etapa (1 post 4:5 high, sunburst)
- Inteligência criativa (1× claude-opus-4.8, ~2.5k tok out): ~US$ 0.02–0.05
- Imagem (1× gpt-image-2.6-sunburst high 4:5): ~US$ 0.085 (medido no benchmark)
- Layerize/eval/refine: $0 (desligados por padrão)
- TOTAL estimado: ~US$ 0.10–0.14/post vs US$ 0.3087 da V4 auditada.

## Arquivos
- NOVO: apps/web/src/lib/social/intent-engine.ts (system/user/parser/tech)
- NOVO: apps/web/src/lib/social/intent-engine.test.ts (15 testes)
- pipeline.ts: ramo intent em runGenArt; engine+pedido em runPostsJob;
  modo "intent" em runArtLab; fix rubrica v4 (reviewPromptV3); fix
  creativeMemory (coluna copy→meta); logs de falha do espécime.
- refs.ts: design-refs com até 2 vagas garantidas (eram sempre descartadas).
- reflibrary.test.ts: contrato atualizado (design não é mais descarte certo).
- route.ts (admin/social-ia): enum "intent"; persistência social_lab_runs
  via upsert direto (a RPC falhava silenciosamente).
- admin-social-ia.tsx: opção "Creative Intent Engine" no seletor do lab.

## Integração com funcionalidades (§20)
O ramo intent vive dentro de runGenArt/runPostsJob — portanto Criar arte,
posts de amostra, planejamento semanal e materiais que usam runPostsJob
já passam pelo caminho intent quando o workspace tem social_engine=intent
e o post é de 1 slide. Respeita refs/permissões/formato/logo/textos
(controles de prepareRefs, planReferences, comTextos, usarLogo).
Editor preservado (spec com art0+logo0). Módulos de sites intocados.
Assistente de criação/legendas: legenda sai da própria chamada intent
(caption+hashtags no post).

## Procedimento de restauração (volta à V4)
1. social_engine="v4" no workspace (ou remover a chave) — imediato,
   sem deploy. Flags social_intent_* ignoradas.
2. Para reverter código: git checkout dos arquivos listados acima
   (mudanças locais, ainda não commitadas nesta entrega).
3. Os fixes isolados (rubrica, memória, design-refs, lab-runs) são
   compatíveis com a V4 — recomenda-se mantê-los.

## Testes
136 testes do módulo social verdes (inclui 15 novos de intent-engine +
contrato atualizado de planReferences). Typecheck limpo. ZERO chamadas
pagas durante a implementação — toda validação foi por mocks/fixtures.
