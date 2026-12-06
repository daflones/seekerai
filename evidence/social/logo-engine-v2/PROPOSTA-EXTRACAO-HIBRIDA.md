# Logo Engine — proposta de extração híbrida (determinístico + especializado + IA)

Data: 2026-12-06 · Branch `feature/logo-engine-v2` · Status: **proposta — nada pago implementado**

## Estado atual (o que já roda, local e gratuito)

`src/lib/social/logo-engine.ts` — determinístico puro (sharp + buffers):

1. `borderStats` — top-5 candidatos de cor de fundo da faixa de borda.
2. `floodFillFromBorder` × (candidato × tolerância 30/55/95) — tentativa-e-validação.
3. `analyzeInterior` — topologia: espaços negativos vs conteúdo em massa sólida vs ambíguo.
4. `softenEdgesAll` — unmixing linear (alpha por fração de fundo) em toda fronteira.
5. `despeckle` + `countOrphanDetails` — limpeza e sinalização de resíduos.
6. `makeVariants` — mono por knockout + gate de fidelidade (aprovada/revisao/indisponivel).
7. `qualityCheck` — QC determinístico.

**Cobre bem:** logos isoladas sobre fundo sólido/gradiente, mesmo encostando na borda (NOMO, Barr Burger, Vera Robalo, Strong Itaim, CuritibaTech — todas extraem hoje).
**Não cobre:** logo inserida em foto/cena complexa (placa física, uniforme, embalagem fotografada) — hoje cai em `sem_extracao` com preservação + sinalização.

## Alternativas avaliadas para o gap "logo em cena"

| Opção | Qualidade | Custo | Latência | Licença/infra | Veredicto |
|---|---|---|---|---|---|
| **rembg (u2net/isnet) self-host** | Boa p/ recorte geral; fraca em alpha matting fino | Grátis | ~1-3s CPU | MIT; **mas pesa ~170MB de modelo e roda melhor com runtime ONNX/GPU** | ❌ hoje — conflita com "sem GPU local/sem modelos pesados" |
| **remove.bg API** | Muito boa | $0.20/img (ass. ~$9/40cr) | ~2s | SaaS | ✅ candidata principal — pago, opcional, só para casos `complexa` |
| **BRIA RMBG-2.0 API** | Excelente alpha matting | ~$0.04/img | ~1s | SaaS comercial | ✅ melhor custo — alternativa forte ao remove.bg |
| **PhotoRoom API** | Muito boa | ~$0.02-0.10/img | ~2s | SaaS | ✅ alternativa |
| **fal.ai / replicate (BiRefNet)** | Excelente (SOTA open) | ~$0.01-0.03/img | 2-5s | serverless | ✅ mais barata; menos SLA |
| **Segmentação por caixa + engine atual** | Parcial | Grátis | <1s | já temos | ✅ já existe (`regiao` crop) — complemento |
| **IA generativa p/ reconstruir** | ⚠️ redesenha marca | pago | — | — | ❌ vetada pelo escopo (não pode reinventar identidade) |

## Proposta de fluxo híbrido (sem mudar o que já funciona)

```
imagem candidata
  → classifyRaster
    ├─ isolada_* (sólido/gradiente/transparente)
    │    → pipeline determinístico atual (grátis, <1s) ✔ caminho padrão
    └─ complexa / sem_extracao
         → tentativa 2: crop de REGIAO (visão já fornece) + determinístico
         → tentativa 3 (OPCIONAL, paga, opt-in):
             POST /api/social/logo {action:"ai_extract"}
             → serviço externo (BRIA ~$0.04 ou remove.bg ~$0.20)
             → resultado entra como "reconstruida" (status pendente,
               NUNCA aprovada automática, original preservado)
         → se usuário não optar / serviço indisponível:
             mantém original + sinaliza "envie versão melhor" (atual)
```

## Regras de segurança (conforme diretriz)

- IA auxilia a **extração** (máscara), nunca redesenha a marca.
- Resultado de IA = status `reconstruida/pendente` → exige aprovação manual.
- O arquivo original nunca é substituído silenciosamente.
- Custo controlado: só dispara por ação explícita do usuário ou flag por workspace; contador em `meta.logo_v2.historico`.
- Refinamento determinístico continua aplicado sobre a máscara da IA (unmixing + despeckle) — as bordas passam pelo mesmo polimento.

## Recomendação

Se/quando aprovar custo por extração difícil: **BRIA RMBG (~$0.04)** como fornecedor primário (melhor preço com alpha matting de qualidade) ou **remove.bg (~$0.20)** se preferir fornecedor mais estabelecido. Integração = 1 fetch na action `ai_extract` + flags no manifesto. Estimativa de uso real: <5% das logos (as `complexa` que hoje ficam sem tratamento).

---

# Logo Lab (`/admin/logo-lab`) — implementado 2026-12-06

Laboratório comparativo de extração, **admin-only**, nada dispara sozinho —
cada método roda por clique do usuário.

## Métodos

| id | tipo | custo est. | chave |
|---|---|---|---|
| `engine` | extração | grátis | — |
| `bria` | extração | ~$0.04 | `BRIA_API_KEY` (app_settings) |
| `removebg` | extração | ~$0.20 | `REMOVEBG_API_KEY` |
| `birefnet` | extração | ~$0.02 | `FAL_KEY` (fal.ai) |
| `genai-sunburst` | **generativo** | ~$0.13 | `OPENROUTER_API_KEY` (já configurada) |
| `genai-gemini` | **generativo** | ~$0.136 | idem |

Extensão futura: adicionar entrada em `PROVIDERS` na route — providers de
extração implementam `fn(url,key)→Buffer`; generativos usam `genArtImage`
com `candidates:[modelo]`.

## Método generativo (restauração fiel)

Prompt fixo `RESTORE_PROMPT` (route.ts): restauração por designer sênior —
preserva geometria/tipografia/cores/espaços negativos, remove só o fundo,
transparência nativa quando suportada, sem mockup/texto extra.

Fluxo: imagem original → `genArtImage` (OpenRouter, quality=high) →
- se saída tem alpha real → usa direto (`transparenciaNativa: true`)
- se opaca → `extractAdaptive` pós-processa (`transparenciaNativa: false`)
→ `makeVariants` gera branca/preta do mesmo master (geometria idêntica)
→ status `reconstruida_pendente` — NUNCA aprovada nem oficial.

## Auditoria (`app_settings.logo_lab_runs`, cap 60)

Por teste: método, tipo, modelo, prompt, hash sha256 do original e do
resultado, tempo, custo estimado/real (usage.cost do provider), status,
haloPx, warnings, transparenciaNativa, variantesMesmoMaster, confiança QC,
fonte, URLs dos PNGs no storage (`logo-lab/<ts>-<metodo>-*.png`).

## UI

Grade: original + transparente + branca + preta × método. Fundos:
branco/preto/cinza/quadriculado/colorido. Zoom 100/200/400%.
Download dos PNGs reais (URLs do storage). Tabela de histórico.
