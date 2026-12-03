# Evidências — motor visual generativo (Social Studio)

Artes reais geradas pelo novo motor via OpenRouter. Todas usam o mesmo briefing
publicitário (quiosque de frutos do mar, pt-BR) salvo indicação contrária.

| Arquivo | Modelo | Chamada | Tempo | Custo real |
|---|---|---|---|---|
| `google_gemini-nano-banana-2.1.png` | google/gemini-nano-banana-2.1 | geração (pipeline `genArtImage`) | 9.5s | US$ 0.039 |
| `openai_gpt-image-2.6-flare.png` | openai/gpt-image-2.6-flare | `POST /api/v1/images` (quality high) | 9.7s | US$ 0.053 |
| `openai_gpt-image-2.6-sunburst.png` | openai/gpt-image-2.6-sunburst | `POST /api/v1/images` (quality high) | 42.3s | US$ 0.053 |
| `edit_flare.png` | openai/gpt-image-2.6-flare | edição via `input_references` | 18.0s | US$ 0.182 |
| `vision_ocr_flare.json` | google/gemini-2.5-flash | OCR com box_2d (provedor `vision`) | 7.2s | US$ 0.001 |
| `base_clean_flare.png` | google/gemini-nano-banana-2.1 | remoção de textos (inpaint generativo) | 14.8s | US$ 0.039 |

## Briefing utilizado

> Peça publicitária premium para um quiosque de frutos do mar à beira-mar no
> Brasil. Conceito: pôr do sol dourado, camarões grelhados em primeiro plano com
> vapor, mesa rústica de madeira, palmeiras desfocadas ao fundo, atmosfera
> tropical sofisticada. Textos exatos (pt-BR): título "SABOR DO MAR", subtítulo
> "Camarões frescos todos os dias", rodapé "Quiosque Maré Alta — Praia do Forte".

## Notas

- **Edição**: `edit_flare.png` é a arte do Flare com subtítulo trocado para
  "Peixes e frutos do mar fresquinhos" + selo "Aberto todos os dias" — o modelo
  preservou toda a composição original. Edição com imagem de entrada custa
  ~3.5× a geração simples.
- **Saldo**: em 29/11 a conta OR rejeitou `google/gemini-3-pro-image` por saldo
  insuficiente (~US$ 0.14/arte em quality high). As cadeias de fallback dos
  tiers cobrem esse caso automaticamente.
- Modelos "image-only" (gpt-image-*, flux, recraft, seedream) **não** respondem
  em `/chat/completions` — exigem `/api/v1/images`. O adaptador `orImageCall`
  tenta `/images` primeiro e cai pro chat multimodal quando o modelo só existe
  lá (gemini aceita ambos).

## Provedor `vision` — POC de camadas editáveis (custo total ~US$ 0.04)

1. `vision_ocr_flare.json` — Gemini 2.5 Flash detectou 3/3 blocos com box_2d
   normalizada, role, cor dominante (#1c3757 título / #fbf2d3 subtítulo/rodapé),
   peso (900/300), alinhamento e confiança ≥0.97.
2. `base_clean_flare.png` — nano-banana-2.1 removeu todos os textos e
   reconstruiu o fundo preservando a fotografia (camarões, pôr do sol, mesa).

Comparação: compare `openai_gpt-image-2.6-flare.png` (original) com
`base_clean_flare.png` (sem textos). A regeneração altera detalhes finos —
documentado como `warnings` do provedor `vision`.
