# LOGO ENGINE — Auditoria forense do mecanismo atual

Data: 2026-12-05 · Branch: `feature/logo-engine-v2` · Base: `c407db0` (main)

> Escopo: descoberta → seleção → tratamento → variantes → aplicação.
> Nada foi presumido: cada afirmação cita arquivo/linha.

---

## 1. Mapa do fluxo atual

```
IG perfil + 4 posts IG + site HTML ──collectCandidates()──→ ≤10 candidatas
        │                                                     (logo.ts:146)
        ▼
visionDescribe(VERDICT_PROMPT) por candidata (chamada PAGA ×10, 320 tok)
        │                                                     (logo.ts:275)
        ▼
parseVerdict → logo:sim + conf≥0.5 → ranking conf*10+qual*0.6 (+1 perfil)
        │                                                     (logo.ts:287)
        ▼
download → treatLogo (crop REGIAO se dentroDeArte → trim → resize ≤640)
        │                                                     (logo.ts:232)
        ▼
se FUNDO="solido" → removeSolidBg (chroma cantos ±26, binário)
        │                                                     (logo.ts:192,308)
        ▼
upload orig + tratada → social_assets(tipo=logo, status=pendente)
        │                                                     (logo.ts:362)
        ▼
Aprovação manual (route.ts approve/reject) → status=aprovada
        │
        ├── V4: applyLogoPng → compositeLogoOnArt (6 zonas fixas + dica planner)
        │                                                   (pipeline.ts:2050-2060)
        └── UCF/intent: spec layer logo0 @ (82,88,w=12) FIXO — sem composição
                                                        (pipeline.ts:1836,1738)
```

## 2.1 Descoberta e seleção — estado real

| Aspecto | Implementação | Problema |
|---|---|---|
| Fontes | foto perfil IG + 4 posts + scan HTML do site (`logo.ts:104-160`) | posts IG marcados `dentroDeArte:true` **sempre** — força crop por REGIAO mesmo quando a imagem é a logo isolada |
| Classificador | `VERDICT_PROMPT` texto puro (LOGO/MARCA/REGIAO/FUNDO/QUALIDADE/LEGIVEL/CONFIANCA/CORES/MOTIVO) via `visionDescribe` | binário logo/não-logo; **sem categorias** (símbolo, tipográfico, marca de terceiros, variante oficial) — uma publicação com logo vira "LOGO:sim" igual uma logo isolada |
| Confiança | auto-avaliação do modelo (0-1) | sem sinais objetivos (resolução, nitidez, bordas) — confiança é opinião |
| Filtro | `confianca >= 0.5` | foto de produto pode passar; marca de fornecedor não é detectada |
| Upload manual | `route.ts:75` — insere URL direto, `status:"aprovada"` | **zero tratamento**: sem crop, sem trim, sem remoção de fundo, sem verificação de alpha — um JPEG com fundo branco fica branco pra sempre |
| `select` de candidata | idem — URL direto | mesma falha: candidata escolhida não passa pelo pipeline de tratamento |
| Variantes oficiais | não existe detecção | — |
| Isolamento | `social_assets.workspace_id` | OK — mas sem dedup por hash (mesma imagem vira vários assets) |

## 2.2 Extração e remoção de fundo — estado real

**`removeSolidBg` (`logo.ts:192-228`)** — o único algoritmo:

1. 4 cantos devem compartilhar cor ±22 → senão retorna `null` (sem remoção).
2. Faixa de borda 5% deve ser ≥92% da cor do fundo → senão `null`.
3. **Corte binário**: todo pixel dentro de ±26 da cor de fundo vira `alpha=0`. Não existe alpha parcial — pixel é 0 ou 255.
4. Anti-alucinação: "buracos internos" >2% aborta.
5. `trim` final.

**Falhas identificadas:**

- **Quadrado branco** (o sintoma relatado): quando cantos/borda falham nas checagens 1-2 (gradiente sutil, sombra, JPEG artifacts, papel fotografado), `removeSolidBg` devolve `null` → PNG fica **opaco** — "transparência" só visual. A prévia quadriculada confirma: **não há canal alpha real**.
- **Serrilhado**: o corte binário 0/255 destrói antialiasing — bordas curvas/diagonais ficam dentadas.
- **Halo**: pixels de transição (mistura marca+fundo) fora do ±26 ficam opacos com restos do fundo → halo claro sobre fundo escuro.
- **Tolerância fixa** ±26 única — nem adaptativa por imagem nem por canal.
- **Cor do fundo = cor da marca** (logo branca sobre branco, marca contendo branco): remoção destrói a marca — só o guard 2% de buracos salva parcialmente.
- **`hasRealAlpha` (`logo.ts:174`)** checa **só a faixa de borda** — imagem com alpha nas bordas mas interior opaco (quadrado branco *dentro* da marca) passa como "tem alpha". Falso-positivo real.
- `treatLogo` limita a **640px** (`logo.ts:248`) — perda de resolução para impressão/composições grandes.
- Sem tratamento de gradientes, sombras projetadas, fundos de cena.

## 2.3 Variantes — estado real

**Não existem.** Não há versão transparente derivada, monocromática branca/preta, escolha por fundo claro/escuro, nem SVG. O meta guarda `tem_alpha` apenas. A "variante para fundo X" é sempre o mesmo arquivo.

## 2.4 Aplicação nas artes — estado real

| Motor | Mecanismo | Detalhe |
|---|---|---|
| **UCF** (`pipeline.ts:1836`) | `ucfLayers.push({logo0, x:82, y:88, w:12})` | **posição fixa canto inferior direito, 12%** — exatamente o posicionamento obrigatório que a diretriz proíbe. Logo **não vai ao modelo de imagem** (não está em `refUrls` — proteção efetiva). |
| **UCF — arquivo entregue** | `images:[artUrl]` | **a logo NÃO é composta no PNG** — existe só como layer do editor. O download/`images[0]` publicado sai **sem a marca**. Divergência real entre o que o usuário vê no editor e o arquivo final. |
| **V4 gen** (`pipeline.ts:2050`) | `applyLogoPng` → `compositeLogoOnArt` — **composição determinística real** no PNG | 6 zonas fixas + `ad.logo_zona` do planner (dica respeitada). Sem overlap com textos/refs protegidas (`photoZones`). |
| **V4 layers** | `logoLayer()` no spec | mesmo posicionamento via `logoZona`. |
| **intent** (`pipeline.ts:1738`) | layer fixo (82,88,12) | igual UCF. |
| **Edição** (`pipeline.ts:3597`) | re-compõe logo sobre arte editada | reutiliza `compositeLogoOnArt` com zona guardada em meta. |
| Proteção | `permite_ia:false` + `meta.protegida` | em nenhum fluxo a logo vai ao modelo — **a proteção atual já é determinística por omissão** (a logo simplesmente não entra nos refs). |

## Falhas consolidadas (input da V2)

1. **UCF não compõe a logo no arquivo final** — layer de editor com posição fixa; arte entregue sem marca.
2. **Candidatas sem classificação** — publicações e marcas de terceiros competem com logos isoladas; sem categorias/confiança objetiva.
3. **Upload manual sem tratamento** — o que deveria ser a fonte oficial de maior prioridade chega crua.
4. **Remoção de fundo única e binária** — falha → PNG opaco (quadrado branco); sucesso → serrilhado/halo.
5. **`hasRealAlpha` superficial** — só borda; interior opaco passa.
6. **Sem variantes** (mono, claro/escuro, SVG).
7. **Resolução 640px** insuficiente.
8. **Posicionamento fixo** nos 3 motores (6 zonas na V4 já é melhor, mas ainda fechado).
9. **Manifesto fraco** — meta JSON solto; sem hash, sem histórico versionado, sem qualidade objetiva.
10. **Sem validação determinística de resultado** — confiança vem só da visão.

## O que já é BOM (preservar)

- Composição determinística existe (`compositeLogoOnArt` + `applyLogoPng`) — prova de que a técnica V4 reutilizável funciona.
- `extractPaletteLocal` — paleta medida localmente (sharp) sem IA — padrão certo.
- A logo nunca vai ao modelo generativo — proteção por arquitetura.
- `social_assets` + meta JSON — ponto de extensão para o manifesto V2 sem migration obrigatória.
- `hasRealAlpha`, `trim`, SSRF-guards do site scan — base sólida.
