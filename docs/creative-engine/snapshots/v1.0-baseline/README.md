# Creative Engine Snapshot - v1.0-baseline

**Date:** 2025-12-11 | **Tag:** `social-studio-creative-engine-v1.0-baseline`
**Repo state:** working tree of `seekerai` at tag commit.

## Contents
- `raw/` - verbatim copies of every source file containing prompts/pipeline logic
  (pipeline.ts, artgen.ts, ai.ts, layers.ts, render.tsx, fonts.ts, fonts-list.ts,
  instagram.ts, jobs.ts, layerengine.ts + social API routes).
- Per-prompt docs (`lead-analysis.md` ... `negative-prompts.md`) - verbatim code
  excerpts with file+line references into `raw/`.
- `pipeline.md` - step-by-step pipeline map.
- `provider-settings.json` / `runtime-settings.json` - model chains, defaults,
  settings keys; `app_settings_social.json` - live DB dump (all `social_*` keys,
  currently **empty** -> code defaults everywhere).
- `dumare-generation.md` + `dumare-post-record.json` - the $0.1787 premium
  sunburst generation record (final prompt NOT persisted - limitation doc'd).
- `evidence/` - generated art: dumare_post1_sunburst.png ($0.179, score 6.5,
  openai/gpt-image-2.6-sunburst, premium/gen), composite_modo_b.png (Modo B,
  quality 6), carousel_0..2.png, base_img.png.
- `restore-instructions.md` - full restore procedure.

**No creative/logic changes were made during this audit.**
