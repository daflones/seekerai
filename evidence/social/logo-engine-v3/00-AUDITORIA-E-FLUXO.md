# Logo Engine V3 — Auditoria forense + fluxo de restauração

Branch: `feature/logo-engine-v2` (nunca mesclada à main sem aprovação visual).

## 1. Auditoria das execuções anteriores (§3)

**Limitação declarada:** os testes anteriores (Vera Robalo, Barré Burger)
persistiam apenas o PNG final processado — **as imagens brutas retornadas
pelos modelos não foram salvas**. Portanto não é possível reconstruir com
certeza em qual etapa os defeitos observados nasceram, e nenhuma evidência
"bruta" anterior é apresentada aqui como se fosse registro original.

O que é possível inferir do código anterior:

- **Vera Robalo (determinístico):** o fundo azul do brasão era removido
  porque o floodfill tratava qualquer região contígua contendo cor de fundo.
  Já corrigido na V2.3: `analyzeInterior` só remove regiões cor-de-fundo
  **enclausuradas** pela marca; preenchimento interno com pixels próprios
  (gradiente/estrutura) é preservado.
- **Vera Robalo (Sunburst, buracos internos):** indeterminável sem a bruta —
  pode ter sido o modelo (alfa nativo furado) ou o pós-processamento
  cego que re-extraía sobre saída já transparente.
- **Gemini (defeitos nas letras):** idem — a saída passava por
  `extractAdaptive` completo mesmo quando já tinha alpha, o que podia
  introduzir erosão e despeckle sobre letras legítimas.

**Correção estrutural na V3:** todo teste generativo agora persiste a
imagem **bruta** (`*-bruta.png`), o estágio **antes-contorno** e o
**master** no storage (`logo-lab/*`) — a comparação bruta→master mostra
exatamente o que o pós-processamento alterou.

## 2. Fluxo V3

```
original ──► GPT/Gemini (preset Faithful V1 + instrução técnica)
              │
              ├─► BRUTA salva (sempre, antes de qualquer pixel ser tocado)
              │
              ▼
        pós-processamento ADAPTATIVO (refineAlpha)
              ├─ alpha real + limpa      → não toca (§7)
              ├─ alpha real + halo       → exteriorFill + decontaminateEdges
              └─ opaca (fundo controlado)→ extractAdaptive completo
              │
              ▼
        MASTER transparente ──► variantes branca/preta DERIVADAS
        (mesmo master · zero custo extra · só quando viáveis)
```

### Decisões por modelo (§6)

| | GPT Image Sunburst | Gemini 3 Pro Image |
|---|---|---|
| Alpha nativo | pedido via `background:"transparent"` + instrução técnica (toggle "Alpha nativo") | não confiável → fundo sólido controlado |
| Fundo de reserva | cor configurável (padrão `#2ee6a8`, distinta de marcas comuns) | idem — cor registrada no manifesto |
| Pós-processamento | adaptativo (`auto` padrão) | idem |

`background:"transparent"` é passado só a modelos `openai/gpt-image`. Se a
API rejeitar, o erro aparece no diagnóstico — **sem retry pago automático**.

### Orçamento (§9)

- Teto por recuperação completa: `app_settings.logo_lab_budget_usd`
  (padrão **US$ 0,15**).
- Estimativa pré-execução: `custoBase × fatorQualidade` (low ×0.6,
  medium ×1, high ×1.3). Estimativa > orçamento → HTTP 402, **a chamada
  não é feita** — ajuste a qualidade ou o limite.
- Uma única chamada generativa por execução; variantes são derivadas
  deterministicamente (custo zero). Estimativa é teto calculável, **não
  garantia de cobrança** — o custo real vem de `usage.cost` quando o
  provedor reporta.

### Proteção da saída boa (§7)

`refineAlpha` decide por evidência:
- saída com alpha real e sem resíduo dominante na borda → `nenhuma operação`
- halo espesso cor-de-fundo contíguo à transparência → `exteriorFill` (α=0)
- franja de transição → `decontaminateEdges` (matting C=αF+(1−α)B)
- **discriminador anti-erosão**: a cor dominante da borda só é tratada como
  resíduo se difere >60 RGB da mediana do interior da marca — sem isso, a
  cor da própria marca seria apagada como "halo" (bug encontrado e
  corrigido na V3, também no ramo `alpha_nativo` do engine).

### Variantes (§8)

`makeVariants` já classifica: `aprovada` / `revisao` / `indisponivel`
(identidade depende de cor → não força mono). Novo estado `nao_gerada`
quando o admin desliga a geração. Status por variante no manifesto e na UI
(estado compacto, sem bloco quadriculado vazio).

## 3. Manifesto de auditoria (§12) — `app_settings.logo_lab_runs`

id, ts, método, tipo, modelo, preset, prompt completo, hashOriginal/
hashBruta/hashMaster (sha256-16), dimensões, qualidade, tempoMs,
custoEstimado, custoReal, status, haloPx, warnings, transparenciaNativa,
corFundoControlada, posProcessamento (lista de ops), statusVariantes,
variantesMesmoMaster, confianca, fonte, arquivos{bruta, antesContorno,
master, branca, preta}, aprovacao:"pendente".

## 4. Rollback

- Todo o V3 é aditivo ao lab: `logo-lab-budget.ts`, `refineAlpha`/
  `estimateEdgeBg`/`exteriorFill`/`interiorMedian` em `logo-engine.ts`,
  rota e UI do lab, `background` opcional em `artgen.ts`.
- Para desfazer: `git revert <commit>` na branch — nada tocou UCF V1.5,
  planner, Brand Kit Engine, logos oficiais ou produção.
- Remover a rota/UI restaura o estado anterior; `app_settings.logo_lab_runs`
  e `logo_lab_budget_usd` podem ser apagados sem efeito colateral.
- `background:"transparent"` só é enviado quando o admin liga o toggle —
  desligando, o comportamento volta ao V2.

## 5. Instruções de teste (§15)

1. `/admin/logo-lab` → clique na logo (NOMO primeiro — caso simples).
2. Preset **Faithful Logo Restoration V1**, qualidade `high`,
   Alpha nativo ON (GPT), pós-processamento `auto`, variantes ON.
3. Rode **GPT Sunburst** → depois **Gemini** (cada um respeita seu próprio
   orçamento; estimativa exibida antes do clique).
4. Compare: **Bruta vs Master** → mostra se defeitos nasceram no modelo ou
   no pós-processamento. Fundo **preto** + zoom **400%** revela halo.
5. Depois os difíceis: Dumare (foto → isolar marca), TJ Fitness (excluir
   endereço/ícones), Strong Itaim, Vera Robalo, Barré Burger.
6. Testes de robustez sugeridos: preset `custom` vazio, `postProcess:none`
   (mostra a bruta crua como master), `Alpha nativo` OFF + fundo `#ff00ff`
   (fundo controlado extremo), qualidade `low` (estimativa < orçamento).
