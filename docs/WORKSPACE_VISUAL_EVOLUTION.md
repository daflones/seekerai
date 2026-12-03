# SeekerAI workspace: visual evolution

Reviewed 2026-12-03. The customer workspace uses Next.js 15/React, shared CSS theme tokens, Lucide icons, Radix Dialog and existing Framer Motion components. The first implementation changes the shared navigation and dashboard. Existing APIs, Edge Functions, payment rules, plan gates, RLS, authentication and database schema are preserved.

## Screen audit and staged plan

| Screen / route | Current source | Finding | Visual direction / status |
| --- | --- | --- | --- |
| Shared navigation | `private-shell.tsx` | Horizontal navigation competes for width; studio tabs are hard to discover | Implemented: left sidebar, task groups, studio submenus, account/credit area, collapse control, accessible mobile drawer and current-page state. Admin shell and full-screen editor remain intact. |
| Dashboard `/app` | `app/app/page.tsx` | No recent-site cards or recent-lead summary; actions and metrics are scattered | Implemented: four account metrics, larger creation shortcuts, recent published sites, CRM stages and recent leads. Revenue, credit activity, notifications, checkout return and pending-search resume are retained. |
| Search `/app/buscar` | `search-console.tsx` | Complex filters, results and access/plan states share the same visual weight | Implemented in the second pass: grouped filters, input icons, redesigned initial state with the original animated radar, refined result cards, list/card view switching, compact filtering/sorting toolbar and theme/mobile styling. All searches, quotas, paywalls, save actions and live job tracking are preserved. |
| Leads `/app/leads` and detail | `leads-board.tsx`, `app/app/leads/[id]/page.tsx` | Dense action sets and CRM stages make scanning harder | Next: clearer status navigation, compact/expanded presentation, consistent lead header and action order. Preserve generation, polling, closing values and CRM actions. |
| Studio `/app/criar` | `studio-hub.tsx` and five child modules | Sites/apps, posts, social, editor and creations are hidden inside one tab bar | Shared sidebar now links to existing tabs. Frontend query navigation is synchronized without changing generation. Next: improve the hub and individual editors separately. |
| Creations `/app/criacoes` | redirect to `?tab=creations`, `user-creations.tsx` | Existing saved-work entry is less discoverable | Existing URL retained; sidebar exposes saved creations. Next: clearer filters, media cards and work states. |
| Portfolio `/app/portfolio` | `portfolio-builder.tsx` | Editing and published presentation need clearer separation | Next: grouped settings, focused work cards and responsive website view. Preserve publishing and existing portfolio content. |
| Domains `/app/dominios` | `domain-manager.tsx` | Setup, verification, payment and status messages compete | Next: visual setup steps and status-driven cards. Preserve registration, annual payment and manual activation. Existing page copy also needs full localization. |
| Plans/credits `/app/planos` | `plan-checkout.tsx` | Subscription selection, current plan and credit packs need clearer grouping | Sidebar credit shortcut retained. Next: separate current subscription, plan comparison and credit packs; preserve checkout and upgrade calculations. |
| Support `/app/suporte` | `support-form.tsx`, `support-center.tsx` | Ticket list and new-ticket form have similar priority | Next: ticket status overview, clearer form groups and message chronology. Preserve ticket creation and chat. |
| Account `/app/conta` | existing account page | Secondary settings compete with primary workflow | Access retained in sidebar footer and account menu; refine after the primary work screens. |

## GitHub component review

These are selected relevant sources, not an exhaustive index of GitHub. Licenses were checked in the official repositories. No paid template is required.

| Repository | License | Useful element | Decision |
| --- | --- | --- | --- |
| [shadcn/ui](https://github.com/shadcn-ui/ui), especially the [sidebar blocks registry](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry.json) | MIT | Grouped navigation, collapsible submenus, mobile drawer | Used as a structural reference. SeekerAI implementation uses existing Radix Dialog and its own CSS tokens rather than replacing the app with a starter. |
| [coss/ui](https://github.com/cosscom/ui) | MIT | Compact form groups, tabs, empty states and clear dense UI | Design reference for the next search, studio and support passes. The former Origin UI is now a legacy snapshot; current coss components are the maintained collection. |
| [Tremor](https://github.com/tremorlabs/tremor) and [dashboard OSS](https://github.com/tremorlabs/template-dashboard-oss) | Apache-2.0 | Metric hierarchy, understated panels and dashboard layout | Design reference for summary presentation. No invented time-series or growth statistics are introduced. No chart package is needed for current account counts. |
| [TanStack Table](https://github.com/TanStack/table) | MIT | Sortable/filterable lead and creation tables | Candidate for a later list pass if existing state and pagination need it. Not added before that screen is redesigned. |
| [Radix Primitives](https://github.com/radix-ui/primitives) | MIT | Focus-managed dialogs, keyboard handling and accessible disclosure | Already installed. The mobile navigation uses the existing Dialog dependency. |
| [Magic UI](https://github.com/magicuidesign/magicui) | MIT | Landing bento composition | Existing adapted landing elements retained; heavy decorative animation is unnecessary inside the work area. |

No upstream source code from these references was copied into the new workspace components. Existing third-party notices remain applicable. No new package or environment variable is required.

## Data and copy

- Dashboard additions are read-only, parallel queries through the authenticated Supabase client. Site reads require `owner_id = current user` and published status. Lead and operation reads also explicitly filter by the account, including when the person is an admin.
- Recent site cards use the actual site's photograph and link to its complete published page and existing editor. No random template, fabricated customer project or automatic screenshot service is used.
- Empty accounts show an actionable empty state. Failed summary queries show unavailable data rather than reporting zero.
- Pipeline counts use the existing statuses: `novo`, `contatado`/`respondeu`, `proposta`, `ganho`. Archived/lost leads remain accessible in the existing CRM.
- Landing copy now describes complete websites that can be shared with clients. Public search labels explain account/contact access without calling the product a demo. Necessary illustrative-negotiation disclosures remain, because the landing conversation and amount are examples rather than real customer claims.
- New workspace labels are provided in all six supported languages, using the existing theme tokens for light and dark modes.

## Local review

The in-conversation workspace review uses illustrative account data with the actual source components and styles. It does not send messages, run paid searches/generations or make payments. Published application queries use the signed-in account's real data. The remaining screens keep their current content during this first shared-layout/dashboard pass.

### Validation for this pass

- 48 targeted landing, localization, site-preview, workspace and search tests passed.
- Production build and changed-file ESLint passed.
- Source-based browser review covered all eight workspace routes, all six locale headings, light/dark themes, sidebar collapse, the posts submenu, and the mobile drawer (including Escape). The 390 px dashboard simulation has no horizontal overflow.
- Authenticated production flows were not executed against the real account/database during the visual review. Search/generation, checkout and ticket submission are not executed by the in-conversation review; its existing-screen content is rendered from source. Deployment remains with EasyPanel.

## Search tab: second visual pass

Reviewed shadcn/ui’s [form/input grouping](https://github.com/shadcn-ui/ui/blob/main/ui/skills/shadcn/rules/forms.md), [combobox documentation](https://github.com/shadcn-ui/ui/blob/main/apps/v4/content/docs/components/radix/combobox.mdx), and Radix’s [accessibility guidance](https://github.com/radix-ui/website/blob/main/data/primitives/docs/overview/accessibility.mdx). The current searchable grouped `FancySelect` is retained and restyled; no dependency migration or provider change is necessary. The field groups, toggle toolbar and empty-state composition are adapted to SeekerAI’s own surfaces and colors, with no upstream code copied.

`search-ui.css` is scoped to the new search presentation. The only added search state is the local grid/list preference. The region, service, niche, refinement, request reference, confirmation, saving, pagination, quotas and checkout continuation follow the existing handlers. A TypeScript AST comparison against the repository baseline confirms that all **18 business functions, six fetch/stream expressions and three effects are unchanged**. New labels cover all six languages. The review includes the initial screen and an illustrative results state; no paid API is executed by the review.

The local review now collects CSS imports from the actual root layout, including `auth-ui.css`, so original Posts/Social/Editor styling is present alongside the shared navigation. Their source components and existing style sheets were compared against the baseline and are unchanged.

Search-specific review covered the initial and results screens, card/list switching and light/dark presentation. The 390 px results simulation has no horizontal overflow. Production build, TypeScript and changed-file ESLint passed; the structural search-handler comparison also passed. These checks do not substitute for an authenticated live-provider search after deployment.

User refinement: restored the original sweeping radar and its three animated signals inside the new empty-state layout. Reduced-motion preferences stop the animation. The in-conversation review now also supports all three selectors, grouped catalog choices, city filtering without accents, Escape, keyboard navigation and selection retention when changing views. The production `FancySelect` and its callbacks remain unchanged.
