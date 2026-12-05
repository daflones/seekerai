# 03 — Referências visuais encaminhadas (Benchmark SeekerAI 1)

Reconstrução determinística (`selectIgReferences` + scoring público em `ig_cache.refs` + penalidade antirrepetição dos últimos 8 posts). 4 imagens chegaram ao modelo como `input_references` reais (não descrições).

## Ordem no payload

| # | Arquivo | papel | score | por que entrou |
|---|---|---|---|---|
| 0 | `ig/…/5.jpg` | foto real IG | 6.8 | prato+bebida+ambiente_externo — ref visual principal da gastronomia/cenário |
| 1 | `ig/…/8.jpg` | foto real IG | 6.6 | produto+prato+ambiente_externo |
| 2 | `ig/…/2.jpg` | foto real IG | 5.8 | prato+produto |
| 3 | `ig/…/1.jpg` | foto real IG | 3.6 | serviço/pessoa/ambiente_externo — humanização |

Objetivo passado ao seletor = o próprio prompt do usuário (sem "promo/oferta/fachada" explícito → `want` base: produto/prato/bebida/serviço=3). Todas as 10 fotos do IG sofreram -2 igual (todas usadas em posts recentes) → ranking preservado.

## Ausentes (e por quê)

- **Espécime tipográfico**: `social_typo_specimens=1` mas nenhum `typo-spec.png` em `social/lab/{wsId}/` — `renderTypoSpecimen` ou `uploadDataUrl` falhou silenciosamente (`.catch(()=>null)`). Na geração auditada o espécime era `input_references[0]`.
- **Assets do espaço**: 3 itens `permite_ia`, todos `finalidade=logo` → filtrados (correto — logo não vai como ref visual).
- **Design-refs da biblioteca**: não incluídas no benchmark (idem à geração auditada, onde foram `descartada` por capacidade).
- **Refs manuais do usuário**: nenhuma enviada.

## Tratamento

URLs públicas do storage, sem redimensionamento/compressão prévia — o provedor recebe as imagens originais.
