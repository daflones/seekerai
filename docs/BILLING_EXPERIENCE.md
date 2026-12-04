# Billing experience — 2026-12-04

## Customer flow

- Low balance is described as insufficient credits, independent of subscription/trial status. One-off packs do not require a plan. The underlying credit reservation/entitlement rules are unchanged.
- The automatic upgrade modal and the dismissed-modal notice now use the same purchase flow. “Add credits” reopens the modal on packs; “Explore plans and credits” is the explicit link to the full plans page.
- The modal uses the existing Radix Dialog dependency for overlay blur, focus containment, Escape dismissal and focus restoration. Plan/pack selection reveals a shared payment panel. Loading, failed-offer retry, empty catalog and packs-only catalogs have explicit states.
- Clicking Card or PIX calls the existing authenticated `billing-checkout` action directly. Pending-search context is retained even when the modal is reopened from the low-balance notice. Confirmed payment clears the stale warning and refreshes the account.
- New presentation labels are localized in Portuguese, English, Spanish, French, German and Italian.

## PIX steering

The user explicitly requested hosted Stripe PIX, with no in-app copy/paste QR. Plan and credit-pack PIX now require Stripe and a checkout URL. They never silently fall back to MercosulPay. Failed Stripe pack-session creation marks the pending payment failed. Existing card-provider choices, BRL card fallback, domain payments, configured amounts, discount calculations, webhook grants and idempotent credit accounting remain intact.

Recurring PIX for plans still uses the existing customer-authorized Stripe mandate and billing period. Turning recurring PIX off still uses the existing one-time plan-payment path. Credit packs remain one-off purchases; no new automatic pack subscription or recurring debit has been introduced without clarification.

References: [Stripe PIX Checkout](https://docs.stripe.com/payments/pix/accept-a-payment?payment-ui=checkout), [Pix Automático](https://docs.stripe.com/payments/pix/pix-automatico), [Checkout Session API](https://docs.stripe.com/api/checkout/sessions/create).

## Plans page

The page shows the signed-in account's real wallet balance (read-only query with explicit user ownership), subscription options, monthly credit allowance when configured, period/discount controls, current subscription/renewal, upgrades/downgrades and one-off packs. Amounts and products continue to come from existing configuration and server props. The page also renders packs when no plans are displayed. Styles use the application's existing theme tokens and responsive breakpoints.

Selected GitHub references: [shadcn/ui](https://github.com/shadcn-ui/ui) for card composition and selection hierarchy; [coss/ui](https://github.com/cosscom/ui) for compact controls; [Radix Primitives](https://github.com/radix-ui/primitives) for modal accessibility. No upstream component source was copied and no new dependency was installed.

## Journey scope

Only the support-image journey list item is hidden using `hidden` plus a scoped CSS rule. Website generation, reference uploads, outreach, the Social Studio action, image-generation handlers and stored image outputs are retained.

## Validation and release

- Component tests cover non-subscriber notices, six languages, packs-only/international checkout, current subscriptions, zero/unavailable balances and the hidden journey step.
- Isolated tests execute the real Edge handler with mocked authentication, database and Stripe transport. They verify configured pack amounts, ownership/webhook metadata, hosted PIX response, Stripe failure handling and non-BRL rejection. No real payments or database mutations are executed by these tests.
- An AST comparison confirms both client checkout functions retain their original payload/tracking/redirect logic apart from the explicit hosted-Stripe PIX response guard.
- Browser review runs the actual client components with local payment/catalog fixtures. Plan and pack selection, Card/PIX navigation, modal dismissal/reopening, themes and narrow-screen layout are checked without contacting a payment provider.
- The current baseline had a build-blocking explicit `any` in the Social design-reference client type. It was replaced with the existing Supabase client's `from` type and a literal select string; query text and runtime behavior are unchanged. The existing sidebar regression test was also updated to the current Social Studio route, which had replaced the legacy Posts entry upstream.

Frontend deployment remains with EasyPanel. The PIX provider change additionally requires publishing `supabase/functions/billing-checkout` to the SeekerAI Supabase project; EasyPanel does not deploy Edge Functions. The connected Supabase account currently cannot access that project, so no live Edge deployment or schema change has been made in this session. Preserve the existing function authentication configuration when publishing.

Final checks: 44 targeted tests passed; TypeScript and the production build passed. Changed-file ESLint has no errors and retains the 10 existing warnings in legacy Lead/Posts/Social code. No real payment was created in browser QA.

## Admin card source of truth — 2026-12-04

The full plans page and the in-flow offer API now use the published admin card metadata. Names, configured base prices, ordering, featured state, badges, descriptions, CTAs, localized card content and visible benefits are preserved. Monthly credit allowances are read from `plans.creditos_mensais`, rather than inferred from marketing text. The offer API returns the metadata to the modal; hidden features and admin-hidden plans stay hidden. Purchase surfaces do not replace a missing configured catalog with preview/seed plan cards. A hidden current plan with invalid card content does not invent default benefits.

The local browser review was refreshed from the actual published catalog and public offers endpoint, replacing the old sample plan texts and pack amounts. The published plan limits captured during this review are 50/150/350 leads per search; these are a review snapshot, not new constants in application code. Future admin publications are read again on page/offer load with the existing no-store behavior. No admin settings or database rows were changed.

Regression tests cover custom admin names/prices/badges/CTAs, every visible benefit (including beyond six rows), hidden benefits/plans, actual allowance metadata and unavailable-catalog handling.
