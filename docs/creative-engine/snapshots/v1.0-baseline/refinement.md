# Automatic refinement prompts

Refinement = the retry loop inside `runGenArt` (`raw/pipeline.ts` lines 788-870)
and the layered path (lines 1258-1360). No separate prompt exists - the loop
reuses the same Art Director / image prompt plus:

1. `reviewPrompt(reviewExtra)` (`raw/artgen.ts` lines 246-308) - vision reviewer
   returns JSON `{total, rubrica, falhas_criticas, notas}`; notes become `fixes`.
2. On failure: `editArtImage(bestUrl ?? artUrl, fixes.join("; "), ...)` -
   the fix list itself is the edit instruction (line ~833).
3. Layered path injects `CRITICA DA TENTATIVA ANTERIOR - corrija:` block into the
   ArtSpec director user prompt (lines ~1293, ~1616).

Also see `raw/pipeline.ts` lines 1460-1530 (`refinePostId` - user-requested edit).
