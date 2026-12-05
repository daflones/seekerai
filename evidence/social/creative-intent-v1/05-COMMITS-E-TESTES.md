# Commits e testes

## Commits
Nenhum commit criado nesta entrega — instrução anterior explícita:
mudanças locais, sem subir para o git. Arquivos na worktree local:
- apps/web/src/lib/social/intent-engine.ts (novo)
- apps/web/src/lib/social/intent-engine.test.ts (novo)
- apps/web/src/lib/social/pipeline.ts
- apps/web/src/lib/social/refs.ts
- apps/web/src/lib/social/reflibrary.test.ts
- apps/web/src/app/api/admin/social-ia/route.ts
- apps/web/src/components/admin-social-ia.tsx
(± mudanças anteriores da sessão: lab modes direct/benchmark, rate-limit)

## Testes executados (zero chamadas pagas)
- `vitest run src/lib/social/` → 136 testes, 9 arquivos — VERDE.
  - intent-engine.test.ts: 15 testes (parser, user prompt, tech block,
    princípios do system prompt).
  - reflibrary.test.ts: contrato atualizado p/ vagas garantidas de
    design-refs; um bug do próprio fix foi pego pelo teste (designOut
    fatiava por capacidadeDesign=0) e corrigido.
- `tsc --noEmit` → limpo.

## Como testar manualmente (você executa as gerações reais)
Lab: /admin/social-ia → Laboratório → espaço Dumare → modo
"Creative Intent Engine (1 chamada)" → objetivo "post institucional"
→ modelo sunburst → gerar. Compara com o benchmark preservado.
Produção: "Criar arte" no espaço Dumare já sai pelo caminho intent
(social_engine ativo) — posts simples, não carrossel.
