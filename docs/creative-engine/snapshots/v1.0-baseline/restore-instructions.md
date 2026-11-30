# Restore procedure - creative engine v1.0-baseline

1. `git checkout social-studio-creative-engine-v1.0-baseline` (tag) or the
   tagged commit - restores ALL code (prompts live in source, not DB).
   Restoring only prompts is insufficient: pipeline, reviewer, fallback order,
   and settings keys are coupled in the same files.
2. Files that must match the tag: `apps/web/src/lib/social/{pipeline,artgen,ai,
   layers,render,fonts,instagram,jobs,layerengine}.*` and
   `apps/web/src/app/api/social/**` routes.
3. `app_settings`: `social_*` keys were empty at snapshot -> delete any
   `social_*` keys added later to return to code defaults (backup:
   `app_settings_social.json`).
4. Env vars: no SOCIAL_*/AI_* overrides were set at snapshot - remove any added
   later (listed in runtime-settings.json).
5. DB migrations through `202612100000_social_ai_settings.sql` must be applied
   (credit rules 7/7/7/15; configure_app_setting whitelist ^social_[a-z_]{2,50}$).
6. Verify: run tsc (`npx tsc -p apps/web`), then a test post job in a scratch
   workspace; compare reviewer score/issues against evidence/ baseline.
