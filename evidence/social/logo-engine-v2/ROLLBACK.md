# Logo Engine V2 — rollback

Data: 2026-12-06

## Estado atual

Todo o trabalho está **isolado na branch `feature/logo-engine-v2`**.
A `main` nunca foi tocada — não há nada para reverter em produção.

## Se precisar abandonar a V2 inteira

```bash
git checkout main
git branch -D feature/logo-engine-v2   # descarta tudo
```

Nenhum dado de produção foi alterado pelo desenvolvimento:
o processamento de logos reais foi **somente leitura** no storage —
arquivos originais de clientes intactos.

## Se a V2 for mergeada e precisar reverter

### 1. Código

```bash
git revert <range do merge>   # ou git reset --hard <último commit da main antes do merge>
```

Arquivos tocados pela V2 (todos novos ou isolados):
- `src/lib/social/logo-engine.ts` — **novo arquivo** (deletar)
- `src/lib/social/logo-engine.test.ts`, `gen-evidence.test.ts` — **novos** (deletar)
- `src/lib/social/logo.ts` — pipeline de ingestão → revert restaura fluxo V1
- `src/lib/social/pipeline.ts` — `applyLogoSmart` → revert restaura camada fixa do editor
- `src/app/api/social/logo/route.ts` — endpoint ZIP → revert remove
- `src/components/social-studio.tsx`, `messages.ts`, `auth-ui.css` — UI/i18n → revert remove painel
- `src/app/admin/logo-lab/page.tsx`, `src/app/api/admin/logo-lab/route.ts`,
  `src/components/admin-logo-lab.tsx` — laboratório → **novos** (deletar)
- `src/components/private-shell.tsx` — item de menu "Logo Lab" → revert remove

### 2.1 Logo Lab — dados

- `app_settings.logo_lab_runs` — registros de auditoria dos testes.
  Limpar: `DELETE FROM app_settings WHERE key='logo_lab_runs';`
- Storage `logo-lab/*` — PNGs de teste enviados pelo lab (não toca assets
  oficiais). Remover a pasta se o lab for desfeito.
- Providers pagos (BRIA/remove.bg/fal/OpenRouter) só são chamados por
  clique manual do admin — sem uso, sem custo; desinstalar = apagar os
  arquivos do lab e as chaves de app_settings (se dedicadas).

### 2. Dados escritos pela V2 (após uso real)

A V2 escreve:
- `meta.logo_v2` nos assets — **aditivo**, não remove nem altera `meta.logo` (V1).
  Para limpar: `UPDATE social_assets SET meta = meta - 'logo_v2' WHERE meta ? 'logo_v2';`
- Variantes em `brand-assets/…/logo-branca.png`, `logo-preta.png`, `logo-transparente.png` —
  novos arquivos no storage; remover não afeta o original (`logo-original.*` sempre preservado).
- `social_assets` criados por upload manual — mesmos campos da V1.

A V2 **nunca** sobrescreve `meta.logo`, nem substitui arquivos existentes,
nem marca variantes indisponíveis como aprovadas.

### 3. Dependências

Nenhuma dependência nova foi adicionada (sharp já existia; ZIP é implementação própria).
`npm install` não é afetado por rollback.

### 4. Migrações de banco

Nenhuma migração nova foi criada pela V2. Schema inalterado.
