# Configurações efetivas — Creative Intent Test 01

## Workspace (Dumare, ebcf5760) — preferencias.settings na hora do teste
```json
{
  "social_engine": "intent",
  "social_intent_typo_spec": "0",
  "social_intent_profs": "0",
  "social_intent_eval": "0",
  "social_eval_mode": "nunca",
  "social_max_attempts": "1",
  "social_max_refines": "0",
  "social_modo_teste": "0",
  "social_modelo_ad": "anthropic/claude-opus-4.8",
  "social_img_premium": "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
  "social_modelo_review": "google/gemini-3.1-pro-preview",
  "social_reflib": "1", "social_reflib_max": "2",
  "social_typo_specimens": "1",
  "social_quality_target": "9"
}
```

## Execução efetiva (CONFIRMADO pelo run)
| Item | Valor |
|---|---|
| Engine | lab modo `intent` (sem fallback p/ V4) |
| Planner | anthropic/claude-opus-4.8 (intent_modelo gravado) |
| Imagem | openai/gpt-image-2.6-sunburst |
| Qualidade | high |
| Formato | 4:5 — 1232×1536 px |
| Gerações | 1 |
| Avaliação | não executada (eval off) |
| Refinamento | nenhum |
| Espécime tipográfico | não enviado |
| Refs profissionais | nenhuma |
| Refs IG | 4 (ig-5, 8, 2, 1 — idênticas ao benchmark) |
| Custo imagem | US$ 0.0854 (usage.cost do provedor) |
| Custo planner | indisponível (chatText não retorna usage) — est. ~$0.02–0.05 |
| Custo total | ~US$ 0.10–0.14 |
| Tempo imagem | 46.168 ms |
| Tempo planner | não registrado separadamente no lab |

## Brand Kit utilizado
`brand_kits` — workspace ebcf5760 — **versão 24, status "aprovado"**
(kit vigente idêntico ao do benchmark).
