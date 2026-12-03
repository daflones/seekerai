# Landing refinement

## What changed

- One graphite/violet pricing family on the public landing. The featured plan
  uses a restrained violet border and primary action. Admin-configurable themes
  are still available in the application and editor.
- Plan introductions, benefit lists and actions share responsive grid rows on
  desktop. No fixed card height or feature truncation is used.
- A locally adapted, MIT-licensed Magic UI Bento Grid presents four existing
  capabilities with readable, fictional business examples and three generated
  social-media campaigns. The section renders on the server; only the image
  enlargement is a client component. No new runtime dependency is needed.
  See `docs/LANDING_ARTWORK.md` for assets, prompts and illustration labels.
- Larger labels, body copy and actions; consistent spacing; a quieter FAQ.
- The landing search initially displays three results, with an accessible
  expand/collapse action. The full exploration page retains its full list.
- Result inversion now changes the displayed order. Saving and filtering use
  the original result identity, so bookmarks survive reordering.
- Locale changes remount the landing demo with the new region's default fields.
- The final section has a primary signup action and a secondary pricing link,
  instead of asking visitors to compare the same three plans again.

## Copy direction

The Portuguese copy now explains what the visitor can do and what the client
will see. It preserves the original animated headline and its rotating phrases.

| Before | After |
| --- | --- |
| Criar minha primeira oportunidade | Criar meu primeiro site |
| Seu trabalho inteiro ganha companhia. | Do primeiro contato ao projeto que você entrega. |
| A conversa continuou. Seu copiloto também. | Saiba como continuar a conversa. |
| Faça sua primeira venda hoje | Seu próximo passo: criar uma prévia para apresentar. |

The new expansion controls, final pricing link and concrete primary CTA are
translated in all six landing languages. The sale-today statement was removed
in all six languages. Existing admin text overrides still take precedence.

## Preserved

- `HeroAccentMorph`, its Torph animation and reduced-motion behavior.
- Live site embeds, mobile device frame, niche selection, gallery, carousel,
  expanded preview, mobile/desktop toggle and links to the published sites.
- Pricing data, billing periods, currencies, payment methods, checkout URL
  parameters, promotions, first-purchase discounts and administrative settings.
- Database schema, authentication, financial operations and hosting configuration.

## Verification and deployment

Use the existing `docs/RUNBOOK.md` and root `AGENTS.md` commands. Relevant tests:

```sh
npm ci
npm run typecheck
npm run test --workspace=@seekerai/web -- src/lib/landing-content.test.ts src/lib/landing-content.database.test.ts src/lib/landing-route.test.ts src/lib/landing-server.test.ts src/lib/i18n/landing-messages.test.ts src/lib/demo-results.test.ts
npm run build
```

For browser regression checks, start the regular development server and run
`LANDING_TEST_URL=http://localhost:3000 node scripts/check-landing.mjs` (Edge
locally, Chromium when `CI` is set). Check the actual curated sites and preview
dialog against the deployment's data, and expand/collapse a search with more
than three results. The test script does not generate paid content.

The existing Dockerfile/EasyPanel deployment remains the deployment path. No
schema migration or new environment variable is required for these changes.

### Results in the implementation environment

- Production build: passed with the repository's locked dependencies.
- TypeScript: passed.
- Targeted landing/demo tests: 6 files, 16 tests passed.
- ESLint for changed application files: passed with zero warnings.
- Global ESLint: existing failures remain in the untouched bundled
  `public/pdf.worker.min.mjs` (7 errors), plus unrelated warnings.
- Full browser QA: not completed. The managed preview adapter passed Vite-only
  `--host` / `--strictPort` arguments to Next.js and failed to start. The
  application dev script and deployment configuration were not changed to
  compensate for that environment limitation.

## References

- [Magic UI Bento Grid](https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/bento-grid.tsx)
- [Shadcn Space Pricing 02](https://github.com/shadcnspace/shadcnspace/blob/main/src/components/shadcn-space/blocks/pricing-02/pricing.tsx)
- [Motion Primitives](https://github.com/ibelick/motion-primitives)

See `THIRD_PARTY_NOTICES.md` for the copied component's MIT notice and the
distinction between adapted code and design references.
