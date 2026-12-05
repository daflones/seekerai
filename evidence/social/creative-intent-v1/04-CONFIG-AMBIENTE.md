# Configuração do ambiente de testes — Quiosque Dumare

Aplicada em `preferencias.settings` do workspace ebcf5760 (merge — todas as
chaves anteriores preservadas). Apenas este workspace — NADA global.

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
  "social_diag_logs": "1",
  "social_modelo_ad": "anthropic/claude-opus-4.8",
  "social_img_premium": "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
  "social_reflib": "1",
  "social_reflib_max": "2",
  "social_modelo_review": "google/gemini-3.1-pro-preview",
  "social_typo_specimens": "1"
}
```

Notas:
- Planner = claude-opus-4.8 (o AD mais capaz já configurado — §7);
  registrado em meta.intent_modelo.
- Imagem = sunburst high 4:5 (mesmo do benchmark), pelo tier premium.
- Experimento C (intent + refs profissionais): social_intent_profs="1".
- Volta à V4: social_engine="v4" — efeito imediato, sem redeploy.
- Todos os demais workspaces seguem sem a chave → V4 inalterada.
