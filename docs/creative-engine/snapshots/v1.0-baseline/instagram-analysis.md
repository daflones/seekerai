# Instagram analysis prompts

The Instagram analysis is part of the Brand Analyst job - there is no separate
instagram prompt. See `lead-analysis.md`:

- `raw/pipeline.ts` lines 332-348: vision prompts over the last 4 IG post photos
  and the profile picture/logo.
- `raw/pipeline.ts` lines 379-424: user message assembly (engagement metrics,
  captions, Google reviews, visual notes) + system prompt (JSON diagnostic schema).
- `raw/instagram.ts`: scraping layer (ScrapeCreators) - no LLM prompts there.
