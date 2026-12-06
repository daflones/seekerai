# Rollback — Intelligent Layer Editor V1

## Reversão total (sem merge)
A feature inteira vive na branch `feature/intelligent-layer-editor`, criada sobre
`ddfc23b` (tag `pre-layer-editor` e `snapshot-image-editing`). Para descartar:

```
git checkout main            # ou a branch de origem
git branch -D feature/intelligent-layer-editor
```

Se já mergeado: `git revert <merge-commit>` ou `git reset --hard pre-layer-editor`
(apenas se o merge ainda não foi publicado — preferir revert).

## Reversão parcial (desligar sem revert)
- **Analyzer/extract/layer-edit**: não há flag de UI — remover o botão depende do
  código. Alternativa operacional: `social_modelo_analise`/`social_modelo_copiloto`
  não precisam ser configurados (vazio = cadeia padrão).
- **Rotas**: independentes e autenticadas — nada muda sem chamadas a elas.
- **Dados**: `meta.analise`, `meta.extracoes`, `meta.spec_editavel`, `meta.versoes`
  são aditivos — campos extras ignorados por versões antigas do código.
  Restauração de estado anterior: `PATCH /api/social/posts {id, versao_idx}`.

## Pontos de atenção pós-rollback
- `spec_editavel` criado por extract/layer-edit continua válido (o editor antigo
  já lê esse campo — é o mesmo formato do layerize).
- Assets em `social/{uid}/editor/*` no bucket ficam órfãos mas inertes.
