# Pipeline map - lead to final art (v1.0-baseline)

All in `apps/web/src/lib/social/` (copies in `raw/`). Jobs run via
jobs.ts -> queue `social_jobs` -> async pipeline fns.

## runAnalyzeJob (pipeline.ts ~303)
1. loadContext -> lead/workspace/kit/diag/assets.
2. igProfile + igMedia (instagram.ts, ScrapeCreators) -> followers/posts/captions/images.
3. googleReviews (Serper `/reviews`, key rotation SERPER_API_KEY.._7).
4. visionDescribe x4 post photos + profile pic (VISION_MODELS order, 280/150 tok).
5. chatText prefer:groq -> JSON diagnostic -> `social_diagnostics`.

## runBrandKitJob (~443)
visionDescribe logo + <=3 posts -> chatText prefer:groq -> `brand_kits` (versao++, rascunho).

## runPostJob (~1000-1420)
1. prepareRefs (~178): mirror external refs to bucket, `permiteIA`->editImage
   isolation pass, build RefEntry (protected vs aesthetic).
2. Copy step chatText (~1020/1145) -> slidesCopy, caption, hashtags, objetivo.
3. mode=layers -> ArtSpec director chatText (~1259) -> ArtSpec JSON -> renderSlidePng
   (render.tsx/satori) -> checkArt (zones) -> vision review (~1336) -> up to
   maxAttempts.
   mode=essencial|premium|avancado -> runGenArt (~689):
   a. callArtDirector (~611) -> AdBriefing {briefing, briefing_fundo, zonas, textos}.
   b. composite? briefing_fundo->genArtImage; else briefing->genArtImage
      (artgen.ts -> OR /images or chat completions, IMG_TIERS chain fallback).
   c. visionDescribe(reviewPrompt+reviewExtra, 700tok, REVIEW_MODEL) -> score;
      fixes->editArtImage retry <=maxAttempts; keep best >=target(8.5).
   d. composite: protected refs composited into zonas; spec wrapped, checkArt
      issues into meta.
4. `social_posts` insert (images, caption, meta{modo,engine,modelo,avaliacao,
   custo_usd,issues,spec_editavel}) -> jobDone settles credits.

## Other jobs
- runPlanJob (~1704) chatText -> `social_plans` + items; regenPlanItem (~1795),
  regenPlanItemCaption (~1855).
- runLayerizeJob (route-social-layerize): layerizeArt (artgen.ts ~309) vision OCR
  -> spec_editavel.
- refinePostId path (~1460): editArtImage with user prompt -> review -> new images.
- variacaoDe path (~1570): ArtSpec/variation director chatText -> gen -> review.

Fallbacks: text calls prefer groq->NVIDIA->OR-free->TEXT_MODEL chains (ai.ts
chatText); image calls walk IMG_TIERS list left->right, first success wins;
vision walks VISION_MODELS; errors aggregated into job erro via diag callbacks.
