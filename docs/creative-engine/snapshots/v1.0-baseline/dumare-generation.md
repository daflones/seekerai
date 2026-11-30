# Dumare premium generation - effective prompt status

Reference generation: workspace `ebcf5760` (Quiosque Dumare), modo **premium**,
engine **gen**, model `openai/gpt-image-2.6-sunburst`, cost **$0.1787**, score 6.5,
~2026-11-29/30 (stored record in `dumare-post-record.json`, image in
`evidence/dumare_post1_sunburst.png`).

## LIMITATION - final prompt NOT persisted

`social_posts.meta` stores only: `modo, engine, issues, modelo, avaliacao,
custo_usd, layerized, spec_editavel, layer_provider, layer_warnings,
layerize_texts`. The interpolated Art Director briefing, the exact string sent to
the image model, request messages, resolution/quality params, and the reviewer
response are **not stored anywhere** (they live only inside `runGenArt` during
execution). Reconstructing an approximate prompt would violate the audit, so
none is presented.

Recorded facts (from `meta`):
- modo: `premium` -> IMG_TIERS.premium chain; sunburst won at $0.1787.
- avaliacao: 6.5 (< target 8.5 - loop exhausted or kept best score).
- issues: 3 reviewer notes recorded verbatim in `dumare-post-record.json`
  (text proximity overlap, generic people / third-party branded objects).
- layerized: true - spec_editavel shows the layerized locked base + text layers
  (`lt0..lt3`, roles/sizes/colors extracted by `layerizeArt`).
- copy used (from spec_editavel text layers): title "DESCUBRA O VERDADEIRO SABOR
  DO MAR CARIOCA!", subtitle "Frutos do mar frescos e vibracoes de musica ao
  vivo.", CTA "Venha nos visitar!".
- refs: none attached to this post (no zonas/IMG entries in meta).

To capture effective prompts in future versions: persist `ad.briefing` +
reviewer JSON into `social_posts.meta` inside `runGenArt` (single field -
meta is jsonb, no schema change needed).
