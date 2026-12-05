# 10 — Validação de Referências e Refinamento da Comunicação Criativa

Tag de preservação anterior: `ucf-v1.1-pre-refs` (benchmarks intactos).

## §1 — Dados comerciais: contexto ≠ conteúdo

- `UCF_PLANNER_SYSTEM`: novo bloco "DADOS COMERCIAIS — CONTEXTO, NÃO
  CONTEÚDO AUTOMÁTICO" — endereço/telefone/WhatsApp/horário informam
  decisões; só aparecem na arte quando o objetivo pede (visitação,
  delivery, inauguração) ou o usuário solicita; sem assinatura/CTA
  forçados; legenda comporta livremente.
- `ucfPlannerUserPrompt`: `NEGÓCIO (verificado — fatos; CONTEXTO para
  suas decisões, não conteúdo automático da arte)` — rótulo explícito.
- `validateUcfPlan`: aviso suave (não bloqueia) quando texto da arte
  repete ≥3 tokens do endereço verificado sem pedido de localização.
  Assinatura curta ("Posto 3") não dispara. Universal, não Dumare.

## §2 — Repertório gráfico

Planner system ganhou repertório explícito: gradientes, texturas,
recortes, sobreposições, elementos autorais, contraste de escala/peso,
diagramação não trivial — "minimalismo não é ausência de direção;
fotografia profissional não é design gráfico". Sem mínimos, sem
obrigação por peça.

## §3 — Seleção IG

- Causa da repetição: scoring determinístico + `recent` só lia
  `social_posts` — **runs do lab não penalizavam**. Agora lab runs
  (`refs_enviadas`) também entram na penalização −2.
- Novo eixo: bastidores/pessoas → equipe/pessoa.
- `motivo` por seleção (relevância, q, uso recente) + `desc` cacheada.
- Novo endpoint `lab_refs`: galeria completa do cache IG (thumb, cats,
  score, descrição, flag "usada recentemente") + design lib + assets.

## §4 — Referências manuais no lab

`refs_cfg.manual: [{url, permite_ia}]` — upload via `lab_upload`
(storage `social/lab/{ws}/`, não vira asset). Papel `referencia_manual`
= assunto principal; `permite_ia` define transformação autorizada vs.
preservação total; sempre primeiro na ordem; IG complementa, nunca
substitui.

## §5 — Biblioteca profissional visualizável

`lab_refs.design_lib` devolve thumbs/nomes das positivas aprovadas;
picker na UI (`profs:"pin"` + `profsUrls`, até 3); automático
(`profs:"auto"`) usa `buildDesignSelection` — orientam acabamento,
nunca identidade nem conteúdo.

## §6 — Controles independentes

`refsCfg`: `ig:"auto"|"off"`, `assets`, `typoSpec`, `profs`, `manual`,
`zero` (explícito — pinUrls vazio NÃO é zero). Painel colapsável no
lab: toggles, galeria IG (clique = ordem), upload manual, picker
profs, textarea de fixadas. Preview e RunCard exibem miniaturas +
papéis encaminhados. `ucf_gerar` aceita `refs_override` — mesmo
planejamento, outras refs, marcado `experimento_refs:true`.

## §7 — Diversidade / memória

`creativeMemory` agora lê `social_lab_runs` do workspace — conceitos e
títulos do lab entram na antirrepetição (a repetição de
"compartilhamento" vinha do lab nunca alimentar a memória).
`pedido_livre`: pedido vazio → planner escolhe tema variado entre
institucional/produto/educativo/bastidores/cultura — guiado pela
memória.

## Verificação

192 testes sociais + typecheck verdes. Zero chamadas pagas, zero
imagens. Arquivos: `ucf-engine.ts`, `pipeline.ts` (selectIgReferences,
creativeMemory, ucfLabRefSelection, runUcfPreview/Generate, runArtLab),
`route.ts` (refs_cfg, lab_refs, lab_upload, refs_enviadas),
`admin-social-ia.tsx` (painel + galerias + thumbs enviadas).

## Limitações

- `refs_override` no ucf_gerar mantém o prompt do snapshot (roles do
  bloco técnico refletem o conjunto original — experimento controlado).
- Galeria IG depende do cache `refs` (classificação lazy — primeiras
  seleções automáticas populam).
- Memória do lab usa conceito/título textuais (sem pHash visual).
