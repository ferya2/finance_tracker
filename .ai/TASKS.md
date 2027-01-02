# Daily Tasks — Plan (122 days)

One small task per day. The agent works on the **first unchecked** day, completes
it, ticks the box, and opens a PR. Never bundle two days into one run.

> Flow: landing (Week 1) → auth (Week 2) → dummy dashboard (Day 18) → full dummy
> UI for every menu in one pass (Day 19) → core logic → data layer → wire real
> data into the pages → advanced features → polish → Month-4 security.

**Landing design north star:** https://pasin.ryyarf.my.id/ — clean minimal light
aesthetic, numbered sections (01, 02, …), humanist sans-serif with generous
whitespace, an interactive drag-to-rotate **3D** hero, and smooth scroll-reveal
**framer-motion**. See `.ai/DESIGN.md` for the full brief.

---

## Week 1 — Landing page (match the reference)

- [x] **Day 01 — Landing page (rough, complete).** Build a full landing page with
  numbered sections like the reference: hero (headline + CTA), "how it works",
  features, and footer CTA. Real content. `npm run lint` + `npm test` pass.
- [x] **Day 02 — Design system.** Light/minimal theme: near-black text on clean
  white, one restrained accent, humanist sans-serif type scale, generous spacing,
  numbered section dividers (01/02/…). Dark mode variant.
- [x] **Day 03 — Entrance & scroll animations.** framer-motion: hero entrance,
  reveal-on-scroll per section, staggered items — subtle and smooth.
- [x] **Day 04 — 3D hero.** react-three-fiber scene: a drag-to-rotate 3D object
  (coin / card / wallet) that the user can spin, like the reference's 3D viewer.
- [x] **Day 05 — 3D refinement.** Lighting, materials, subtle auto-rotate + pointer
  parallax; keep it performant and lazy-loaded.
- [x] **Day 06 — Micro-interactions.** Buttons, magnetic CTA, animated nav, smooth
  anchor scrolling between numbered sections.
- [x] **Day 07 — Responsive + performance.** Flawless on mobile; respect
  prefers-reduced-motion; lazy-load 3D; Lighthouse-friendly.
- [x] **Day 08 — Landing UI refinement (match reference).** Polish the whole
  landing to the quality bar of https://pasin.ryyarf.my.id/ — tighten spacing,
  typography, section rhythm, make the 3D and framer-motion feel clean and
  intentional. This is a dedicated "make it beautiful" pass, no new sections.

## Week 2 — Auth (Supabase)

- [x] **Day 09 — Supabase client + env.** `lib/supabase/client.ts`, `.env.example`,
  auth helper. Test the module loads with mocked env.
- [x] **Day 10 — Sign up page.** Form + validation wired to Supabase Auth. Animated.
  Tests.
- [x] **Day 11 — Login page.** Login form + error handling. Animated. Tests.
- [x] **Day 12 — Session & logout.** User/session context/provider + logout. Tests
  for the pure helpers.
- [x] **Day 13 — Protected routes.** Middleware/guard: redirect unauthenticated
  users to login; redirect logged-in users away from auth pages.
- [x] **Day 14 — Auth UX polish.** Loading states, inline errors, transitions,
  "forgot password" stub.
- [x] **Day 15 — Account basics.** Show current user, basic profile display.

## Week 3 — Early logic + full dummy UI

- [x] **Day 16 — Money formatting.** `lib/finance/format.ts`: `formatCurrency`,
  `parseAmount` (cents-based). Full tests.
- [x] **Day 17 — Transaction model.** `types/transaction.ts` + `validateTransaction`.
  Tests for valid/invalid.
- [x] **Day 18 — Dashboard shell + full dummy UI (many menus).** Authed app shell +
  dashboard with dummy data and nav to all planned areas.
- [x] **Day 19 — Full dummy UI for ALL menus (animation + 3D).** In one pass, build
  complete, polished DUMMY UI for every menu page — **Transactions, Categories,
  Budgets, Reports, Insights, Settings, Account** — using hardcoded/dummy data
  only (NO Supabase queries). Every page should look realistic and premium with:
  smooth **framer-motion** (entrance, stagger, hover, page transitions),
  tasteful **3D** (react-three-fiber) accents where they fit (e.g. an Insights or
  Reports hero visual), and subtle decorative **background patterns / motifs**
  (corak) behind the content — e.g. soft gradient-mesh, grain/noise, geometric
  shapes, or the existing ambient 3D particle field — kept subtle, not
  distracting, and dark-mode aware. Follow `.ai/DESIGN.md`. Lazy-load 3D and
  respect `prefers-reduced-motion`. Real data is wired later (Week 5+). Keep
  type-clean
  (`npm run typecheck`); add render tests where practical. This is a LARGE task —
  if it cannot all be finished cleanly in one run, prioritize Transactions,
  Categories, and Budgets first and leave the rest for a follow-up.

## Week 4 — Core finance logic (pure, unit-tested)

- [x] **Day 20 — Totals.** `sumIncome`, `sumExpense`, `balance`. Full tests.
- [x] **Day 21 — By category.** Group + sum per category, sorted. Full tests.
- [x] **Day 22 — Monthly summary.** Filter by year+month → {income,expense,balance}.
  Full tests.
- [x] **Day 23 — Budget status.** {spent, remaining, percent, overBudget}. Tests.
- [x] **Day 24 — Date/period helpers.** Month ranges, current period (dates passed
  in as args). Tests.

## Week 5 — Data layer (Supabase, mocked in tests)

- [x] **Day 25 — Transactions read/create.** `lib/supabase/transactions.ts`. Mocked
  tests.
- [x] **Day 26 — Transactions update/delete.** Mocked tests.
- [x] **Day 27 — Categories CRUD.** `lib/supabase/categories.ts`. Mocked tests.
- [x] **Day 28 — Budgets CRUD.** `lib/supabase/budgets.ts`. Mocked tests.
- [x] **Day 29 — Data wiring.** Server actions/hooks to fetch a user's data.
- [x] **Day 30 — Error & loading helpers.** Result/error + loading utilities. Tests.
- [x] **Day 31 — Default categories.** Seed starter categories for a new user.

## Week 6 — Wire real data into the UI

> Replace the dummy data in the dashboard and every menu page with real
> Supabase-backed data, keeping the same polished UI.

- [x] **Day 32 — App layout + session (real).** Finalize shell; show real user.
- [x] **Day 33 — Dashboard data.** Wire dashboard widgets to real data.
- [x] **Day 34 — Summary cards (real).** Balance / income / expense from real data.
- [x] **Day 35 — Recent transactions (real).** Animated list from real data.
- [x] **Day 36 — Category breakdown (real).** Animated bar/donut.
- [x] **Day 37 — Budget widget (real).** Animated progress from budget status.
- [x] **Day 38 — Dashboard polish.** Responsive + motion refinement.

## Week 7 — Transactions (functional)

- [x] **Day 39 — Transactions list (real).** Wire the transactions page to real data.
- [x] **Day 40 — Add transaction.** Animated modal/form, validated via lib/finance.
- [x] **Day 41 — Edit transaction.** Prefilled animated form.
- [x] **Day 42 — Delete transaction.** Confirm + undo snackbar.
- [x] **Day 43 — Filter transactions.** By type/category (pure filter + UI).
- [x] **Day 44 — Search transactions.** Text search (pure logic + input).
- [x] **Day 45 — Month selector + pagination.** Filter by month, paginate.

## Week 8 — Categories & budgets (functional)

- [x] **Day 46 — Categories (real).** Wire categories page to real data.
- [x] **Day 47 — Add/edit category.** Color + icon picker, animated.
- [x] **Day 48 — Delete category.** Reassign/handle linked transactions.
- [x] **Day 49 — Budgets (real).** Wire budgets page to real data.
- [x] **Day 50 — Set/edit budget.** Per category/month.
- [x] **Day 51 — Budget alerts.** Over-budget indicators + toast.
- [x] **Day 52 — Categories/budgets polish.** Motion + responsive.

## Week 9 — Charts & reports (functional)

- [x] **Day 53 — Trend line chart.** Spending over time (aggregation tested).
- [x] **Day 54 — Income vs expense chart.** Grouped bars.
- [x] **Day 55 — Category donut.** Share per category.
- [x] **Day 56 — Monthly report page.** Composed report view.
- [x] **Day 57 — Yearly overview.** 12-month summary.
- [x] **Day 58 — Report date-range filter.** Custom ranges (logic tested).
- [x] **Day 59 — Chart animations.** Smooth transitions + polish.

## Week 10 — Advanced features I

- [x] **Day 60 — Recurring transactions (logic).** Model + next-occurrence logic.
  Tests.
- [x] **Day 61 — Recurring UI.** Create/manage recurring entries.
- [x] **Day 62 — Accounts/wallets (model+data).** Multiple accounts, per-account
  balance. Tests + schema note.
- [x] **Day 63 — Accounts UI + transfers.** Transfer between accounts.
- [x] **Day 64 — Tags (logic+data).** Tag model + filter logic. Tests.
- [x] **Day 65 — Tags UI.** Assign + filter by tag.
- [x] **Day 66 — Receipts.** Upload receipt image to Supabase Storage, attach to a
  transaction.

## Week 11 — Advanced features II

- [x] **Day 67 — Savings goals (logic).** Goal model + progress logic. Tests.
- [x] **Day 68 — Savings goals UI.** Animated progress.
- [x] **Day 69 — Multi-currency (logic).** Currency + conversion display. Tests.
- [x] **Day 70 — Currency settings.** Choose currency, format everywhere.
- [x] **Day 71 — Export CSV.** Export transactions (pure serializer tested).
- [x] **Day 72 — Export PDF.** Export a report.
- [x] **Day 73 — Import CSV.** Parse + validate + insert (parser tested).

## Week 12 — Insights & UX

- [x] **Day 74 — Insights (real).** Top categories, average spend, trends (tested).
- [x] **Day 75 — Budget recommendations.** Suggest budgets from history. Tests.
- [x] **Day 76 — In-app notifications.** Over-budget / reminders center.
- [x] **Day 77 — Onboarding.** First-run guided setup, animated.
- [x] **Day 78 — Quick add / command palette.** Fast entry via keyboard.
- [x] **Day 79 — Keyboard shortcuts.** Navigate + actions.
- [x] **Day 80 — Skeleton/empty/error states.** Everywhere, animated.

## Week 13 — Polish & PWA

- [x] **Day 81 — Settings (real).** Persist profile, currency, theme.
- [x] **Day 82 — Theme customization.** Accent colors, persisted.
- [x] **Day 83 — PWA.** Installable + offline app shell.
- [x] **Day 84 — Performance.** Lazy-load, memoization, bundle trims.
- [x] **Day 85 — Accessibility.** Focus, aria, contrast pass.
- [x] **Day 86 — Error boundaries + 404/500.** Animated fallback pages.
- [x] **Day 87 — SEO/meta.** Metadata + Open Graph for the landing page.

## Week 14 — Finalize (app)

- [x] **Day 88 — Responsive audit.** Mobile/tablet/desktop across all pages.
- [x] **Day 89 — Micro-interaction sweep.** Consistent hover/tap/transition feel.
- [x] **Day 90 — 3D/animation refinement.** Tasteful accents across the app.
- [x] **Day 91 — Test coverage pass.** Fill gaps in lib/ unit tests.
- [x] **Day 92 — Documentation.** README feature list + screenshots placeholder.
- [x] **Day 93 — Vercel deploy checklist + QA.** Final pass, deploy notes.
- [x] **Day 94 — Buffer / bugfix.** Catch-all for anything left.

## Month 4 — Security hardening (Weeks 15-18)

> Goal: make the database and the app genuinely secure — no cross-user data
> leaks, hardened auth, and defense against common web attacks.

### Week 15 — Database security
- [x] **Day 95 — RLS audit.** Verify every table's policies; add automated tests
  that attempt cross-user access and MUST be denied.
- [x] **Day 96 — Server-side validation.** Validate/normalize every write on the
  server; never trust client input. Tests.
- [x] **Day 97 — Rate limiting.** Throttle auth + write actions.
- [x] **Day 98 — Secrets/env audit.** Ensure no service-role key reaches the
  client and no secret is in the bundle.
- [x] **Day 99 — Injection review.** Confirm all DB access is parameterized via
  supabase-js; no raw string SQL.
- [x] **Day 100 — Least privilege.** Tighten table + Storage bucket policies.
- [x] **Day 101 — DB security docs.** Document the DB threat model in SECURITY.md.

### Week 16 — Auth & session security
- [x] **Day 102 — Auth hardening.** Email confirmation on, strong password policy.
- [x] **Day 103 — Session security.** Secure cookies, refresh, logout-everywhere.
- [x] **Day 104 — Route guard audit.** Enforce auth server-side, not just client.
- [x] **Day 105 — Sensitive-op re-auth.** Password change + re-auth prompts.
- [x] **Day 106 — Brute-force protection.** Login lockout / backoff.
- [x] **Day 107 — CSRF protection.** Protect mutating actions.
- [x] **Day 108 — Auth security tests.**

### Week 17 — App / web security
- [x] **Day 109 — Security headers.** CSP, HSTS, X-Frame-Options, etc. in config.
- [x] **Day 110 — XSS review.** Escape/sanitize any user-rendered content.
- [x] **Day 111 — Upload security.** Receipt uploads: validate type/size, safe storage.
- [x] **Day 112 — Dependency audit.** `npm audit` + fix vulnerabilities.
- [x] **Day 113 — Safe errors.** Never leak stack traces or secrets to the client.
- [x] **Day 114 — Audit logging.** Record security-relevant events.
- [x] **Day 115 — API surface + CORS review.** Locked down the public API surface (only the same-origin `/sw` route handler, no data APIs) and added an explicit CORS policy helper plus source tests that fail on unreviewed route handlers or wildcard CORS.

### Week 18 — Review & finalize
- [x] **Day 116 — Cross-user pen tests.** Automated attempts to read others' data.
- [x] **Day 117 — Auth abuse tests.** Automated abuse cases for sign-in lockout, sign-up/reset flooding, password-change re-auth, and rate-limit audit redaction.
- [x] **Day 118 — Fix findings (round 1).** Validated and normalized password-reset requests before calling Supabase so malformed or mixed-case reset attempts fail safely and don't bypass the intended auth guard.
- [x] **Day 119 — Fix findings (round 2).** Normalized sign-up/sign-in emails before auth calls and added server-side login validation so malformed or mixed-case sign-in attempts are rejected safely and use the same guarded auth path.
- [x] **Day 120 — Security regression suite.** Added a focused mocked-Supabase/pure-helper regression suite covering auth normalization and lockout guards, safe error redaction, secret-env detection, CSRF/CORS/header hardening, and SQL-injection guardrails.
- [ ] **Day 121 — SECURITY.md + threat model.**
- [ ] **Day 122 — Final security QA + sign-off.**

---

### Notes for the human (product owner)

- Reorder/adjust freely before the agent reaches a day.
- Split any day that feels too big (logic/data one day, UI the next).
