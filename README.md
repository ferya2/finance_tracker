# Finance Tracker

A modern personal **finance / expense tracker** web app — track income and
expenses, organize by category, set budgets, and see reports. Built with a
premium, animated UI. Developed incrementally by an autonomous **OpenCode** agent,
one small reviewed task per day.

## Features

- **Landing page** — numbered sections, scroll-reveal motion, an interactive
  drag-to-rotate 3D coin, dark mode, and full `prefers-reduced-motion` support.
- **Auth** — email/password sign up, login, password reset, persistent sessions,
  protected routes, and an account/profile page.
- **Dashboard** — month summary cards with trend badges, recent transactions, a
  category donut/bars, and an animated budget gauge.
- **Transactions** — add, edit, delete with undo, filter by type/category, text
  search, month selector, pagination, tags, receipt images, and CSV import/export.
- **Categories** — create, edit and delete with a colour picker; linked
  transactions are safely reassigned when a category is removed.
- **Budgets** — per-category monthly limits with progress, near-limit and
  over-budget alerts, plus history-based suggestions.
- **Reports** — spending trend, income-vs-expense bars, category shares, monthly,
  yearly and custom date-range reports, with PDF export.
- **Insights** — average daily spend, savings rate, month-over-month trends, top
  categories, and an in-app notification centre.
- **Accounts & goals** — multiple wallets with transfers, recurring transaction
  plans, and savings goals with animated progress.
- **Settings & platform** — profile, display currency, theme/accent preferences,
  installable PWA with an offline fallback, and a responsive, accessible UI.

## Screenshots

> Placeholder — add captures to `docs/screenshots/` using the filenames below.

| View | File |
| --- | --- |
| Landing hero + 3D | `docs/screenshots/landing.png` |
| Dashboard | `docs/screenshots/dashboard.png` |
| Transactions | `docs/screenshots/transactions.png` |
| Categories | `docs/screenshots/categories.png` |
| Budgets | `docs/screenshots/budgets.png` |
| Reports | `docs/screenshots/reports.png` |
| Insights | `docs/screenshots/insights.png` |
| Settings | `docs/screenshots/settings.png` |

## Tech Stack

- **Next.js** (App Router) + **TypeScript**
- **Tailwind CSS** + **framer-motion** (animation) + **three / @react-three/fiber** (3D)
- **Supabase** (Postgres + **Auth**, user-scoped via RLS)
- **Vitest** for unit tests
- Deploys on **Vercel**

## Getting Started

```bash
npm install
cp .env.example .env.local   # fill in Supabase URL + anon key
npm run dev
```

See `supabase.md` (local, gitignored) for the database schema and `kredensial.md`
for the full credentials checklist.

## Deployment

The app deploys to **Vercel** with **Supabase** for persistence. See
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the environment variables, Supabase
auth/storage setup, pre-deploy validation, post-deploy smoke test and rollback
notes.

## How It's Built

- Features are planned in [.ai/ROADMAP.md](.ai/ROADMAP.md) and broken into a
  ~4-month plan in [.ai/TASKS.md](.ai/TASKS.md).
- A daily GitHub Actions workflow runs the OpenCode agent to implement one task,
  run `npm run lint` + `npm test`, and open a Pull Request.
- PRs auto-merge when the test gate is green; releases are versioned automatically.

## Validation

```bash
npm run lint
npm test
```

## Progress

<!-- The agent appends one short bullet here per completed task. -->

- Project scaffolding, tooling (Vitest, framer-motion, 3D, Supabase), and
  autonomous CI/CD set up.
- Complete landing page (hero + CTA, features, how-it-works, footer) with dark
  mode support.
- Design system foundation: semantic color/typography/spacing tokens, class-based
  dark mode with a sticky-nav toggle, and Geist typography across the landing.
- Landing page entrance & scroll animations: staggered hero reveal, section
  scroll-reveal, and staggered feature/step cards via framer-motion.
- 3D hero scene: an interactive floating coin that reacts to the pointer, with
  floating crystal accents and an ambient ring, rendered via react-three-fiber.
- Ambient 3D page background: a pointer-reactive, instanced particle field plus
  animated gradient-mesh orbs behind the landing sections, dark-mode aware and
  lazy-loaded.
- Micro-interactions: reusable animated buttons, magnetic hero CTA, animated nav
  with gradient hover underlines, lift/glow hover states on cards, and smooth
  anchor scrolling.
- Responsive + performance pass: mobile-friendly overflow handling, 3D hero only
  on desktop, idle-deferred ambient 3D, full `prefers-reduced-motion` support
  (static content, no 3D), and theme-color viewport metadata.
- Landing UI refinement pass: added numbered section dividers (02, 03), increased
  vertical whitespace and section padding, tighter card gaps, softer 3D lighting
  and reduced decoration count, and subtler card hover effects.
- Supabase client bootstrap: `lib/supabase/client.ts` with env-driven client
  creation, auth helpers (sign up / sign in / sign out), a committed
  `.env.example`, and mocked-client unit tests.
- Sign-up page: animated `/sign-up` form with pure client-side validation
  (`lib/auth/validate.ts`, unit-tested) wired to Supabase Auth, with loading and
  error/confirmation states, plus a "Sign up" nav link.
- Login page: animated `/login` form with pure `validateLogin` logic (unit-tested)
  wired to Supabase Auth, server-error handling, a "Log in" nav link, and
  cross-links between the login and sign-up forms.
- Session provider & logout: a client-side `SessionProvider` + `useSession` hook
  (pure, tested reducer in `lib/auth/session.ts`) that restores the session on
  load and tracks auth state changes from Supabase, with a "Log out" control in
  the nav for signed-in users.
- Protected routes: a `src/proxy.ts` guard (`getRouteAction` route logic in
  `lib/auth/routes.ts`, unit-tested) redirects unauthenticated users away from
  `/app` to `/login` and signed-in users away from `/login`/`/sign-up` to `/app`,
  and the auth forms now redirect to `/app` after a successful login/sign-up.
- Auth UX polish: inline field-level errors appear on blur (and clear as you
  type) in the login/sign-up/reset forms, and the login page gains a smooth
  animated "Forgot password?" flow (`PasswordResetForm`, wired to
  `auth.resetPasswordForEmail`) with loading + success/error states.
- Account basics: a `/app/account` profile page (pure, tested helpers in
  `lib/auth/account.ts`) shows the current user's avatar initials, email and
  member id, with a loading placeholder and an "Account" nav link for
signed-in users.
- Day 16: pure money formatting logic in `lib/finance/format.ts` —
  `formatCurrency` (Intl-based, locale/currency aware) and cents-based
  `parseAmount`, both fully unit-tested.
- Day 17: transaction model in `types/transaction.ts` (`Transaction`,
  `NewTransaction`, income/expense types) plus a pure, fully unit-tested
  `validateTransaction` / `isValidTransaction` in `lib/finance/transaction.ts`
  (positive integer cents, valid type, required category, real `YYYY-MM-DD`
  date, optional capped note).
- Day 18: authed app moves to `/dashboard` with a full dummy-UI shell — sidebar +
  mobile drawer linking all planned areas (Transactions, Categories, Budgets,
  Reports, Insights, Settings placeholders), summary cards with animated
  counters, a recent-transactions list, a category breakdown and budget progress
  bars (pure dummy data in `lib/finance/dummy.ts`, unit-tested); login/sign-up
  now land on `/dashboard` and the landing header hides inside the app shell.
- Day 19: complete dummy UI for every app area — an animated
  Transactions page with search/type filters, a Categories grid, Budget cards
  with over-budget flags, Reports with income-vs-expense bars, a spending-share
  donut and balance trend, Insights with stat cards/tips, plus Settings and a
  richer Account page; lazy-loaded 3D chart accent (react-three-fiber) and
  dark-mode-aware background motifs, with render tests and `prefers-reduced-motion`
  support throughout.
- Day 20: pure totals in `lib/finance/totals.ts` — `sumIncome`, `sumExpense` and
  `balance` (income − expense) over transaction lists, fully unit-tested.
- Day 109: security headers in `next.config.ts` (CSP, HSTS, X-Frame-Options,
  nosniff, Referrer/Permissions/COOP/CORP policies) via tested `lib/security/headers.ts`.
- Day 110: XSS hardening — added `lib/security/url.ts` to allow only safe HTTP(S)/relative hrefs and sanitized user-sourced receipt/notification links before rendering.
- Day 112: dependency audit — ran `npm audit fix` and upgraded `next`/`eslint-config-next` to 16.5.3 (pinned) to clear reported vulnerabilities (`npm audit` now reports 0).
- Day 21: pure per-category aggregation in `lib/finance/by-category.ts` —
  `sumByCategory` groups transactions by category (optionally filtered by
  income/expense) and sums amounts as cents, sorted largest-first, fully
  unit-tested.
- Day 22: pure monthly summary in `lib/finance/monthly.ts` —
  `summarizeMonthly` filters transactions by year + month (zero-padded, year
  boundary safe) and returns per-month `{ income, expense, balance }`,
  fully unit-tested.
- Day 23: pure budget status in `lib/finance/budget.ts` — `budgetStatus`
  computes `{ spent, remaining, percent, overBudget }` for a category budget
  over a month (month-filtered, income ignored, zero/negative-limit safe),
  fully unit-tested.
- Day 24: pure date/period helpers in `lib/finance/period.ts` —
  `daysInMonth` (leap-aware), `monthRange` (inclusive `YYYY-MM-DD` start/end)
  and `currentPeriod` (year + 1-based month, dates passed in as args), fully
  unit-tested.
- Day 25: transactions data layer in `lib/supabase/transactions.ts` —
  `listTransactions` (newest-first read) and `createTransaction`, mapping
  snake_case DB rows to the `Transaction` type, with the Supabase client fully
  mocked in unit tests.
- Day 26: transactions data layer gains `updateTransaction` (partial field
  update by id, camelCase→snake_case mapping, returns saved row) and
  `deleteTransaction` (by id), both with the Supabase client fully mocked in
  unit tests.
- Day 27: categories data layer in `lib/supabase/categories.ts` with the
  `Category`/`NewCategory` types in `types/category.ts` — `listCategories`
  (alphabetical read), `createCategory`, `updateCategory` (partial update by id)
  and `deleteCategory`, all with the Supabase client fully mocked in unit tests.
- Day 28: budgets data layer in `lib/supabase/budgets.ts` with the
  `Budget`/`NewBudget` types in `types/budget.ts` — `listBudgets` (newest
  month-first read), `createBudget`, `updateBudget` (partial update by id,
  camelCase→snake_case mapping) and `deleteBudget`, all with the Supabase client
  fully mocked in unit tests.
- Day 29: data wiring — `loadUserData` in `lib/supabase/dashboard.ts` fetches a
  user's transactions, categories and budgets in parallel (returning the first
  error when a read fails) plus a `useUserData` client hook (`use-user-data.ts`)
  with loading/ready/error statuses and a `reload`, both fully unit-tested with
  mocked data reads.
- Day 30: reusable error & loading helpers in `lib/async/` — a generic
  `Result<T, E>` (`{ data, error }`) with `ok`/`fail`/`isOk`/`isErr` builders
  and guards, plus a `LoadingState<T, E>` discriminated union
  (loading/ready/error) with `loading`/`ready`/`failed`/`fromResult` helpers and
  `isLoading`/`isReady`/`isError` narrowing guards, all fully unit-tested.
- Day 31: default categories — a pure `DEFAULT_CATEGORIES` starter set in
  `lib/finance/default-categories.ts` (tested) plus `seedDefaultCategories` in
  `lib/supabase/categories.ts`, which inserts the defaults only when a user has
  no categories yet (with a `seeded` count), fully unit-tested with the Supabase
  client mocked.
- Day 32: app shell finalized — the header now shows the real signed-in user
  via a `UserChip` (animated avatar initials + display name, links to the
  Account page, loading skeleton while the session settles, hidden when signed
  out), with render tests.
- Day 33: dashboard widgets wired to real data — a pure, unit-tested
  `buildDashboardData` in `lib/finance/dashboard.ts` derives the summary, recent
  transactions, category breakdown and budget progress for the current month
  (plus `formatMonthLabel`/`formatMonthName`/`monthKey` period helpers), rendered
  from `useUserData` with animated loading skeletons, an error state with retry
  and per-widget empty states.
- Day 34: summary cards built from real data — a pure, unit-tested `buildSummaryCards`/`percentChange` in `lib/finance/summary.ts` (plus a `previousPeriod` helper) derives the balance, income and expense cards for the current month, with a month-over-month trend badge on income/expense, rendered through a reusable animated `SummaryCards` component.
- Day 35: recent transactions from real data — a pure, unit-tested `formatDateLabel`
  (plus an `isoDate` helper) labels each row "Today" / "Yesterday" / a short absolute
  date from a caller-supplied reference day, `buildDashboardData` now carries that
  label and the true `recentTotal`, and the animated list shows "6 of 24" with a
  "View all" link to the transactions page.
- Day 36: category breakdown from real data — a pure, unit-tested
  `buildDonutBreakdown` in `lib/finance/donut.ts` shapes the month's spending into
  donut slices (biggest first, long tail merged into "Other"), and the widget now
  offers animated **bars** or an animated **donut** (SVG ring that sweeps into
  place, total in the middle, legend with amounts and shares) via a segmented
  switch.
- Day 37: budget widget from real data — pure, unit-tested `summarizeBudgets`
  and `budgetPressure` in `lib/finance/budget.ts` roll the month's budgets into
  one headline (spent vs. limits, headroom, count over) and colour each row
  on-track / warning (80%) / over; the widget leads with an animated budget
gauge (SVG ring, percentage in the middle) and each row now shows its
   remaining headroom or how far over it is.
- Day 38: dashboard polish — shared dashboard motion tokens in
  `components/dashboard/motion.ts` (house easing curve, a capped `staggerDelay`
  so long lists stop waiting to enter, one widget-card class), a staggered header
   entrance, animated cross-fades between the loading / error / ready states, and
   responsive tweaks (wrapping widget headers, smaller mobile padding, tabular
   numbers so values stop jittering as they count up).
- Day 39: transactions list from real data — pure, unit-tested `buildTransactionList`
  in `lib/finance/transaction-list.ts` resolves every transaction against the
  user's categories (placeholder note / "Uncategorized" fallbacks) and orders them
  newest first with dates labelled "Today" / "Yesterday" / "Fri, 12 Sep"; the page
  now reads the user's own rows through `useUserData` with a shimmering skeleton,
  an error card with retry, and a first-run empty state, instead of dummy data.
- Day 40: add transaction — the page header button now opens an animated modal
  form (type, amount, category, date, optional note) that writes through
  `createTransaction` and reloads the list; validation comes from pure, unit-tested
  `transaction-form.ts` (`toNewTransaction`, `validateTransactionForm`,
  `categoriesForType`, `emptyTransactionForm`) on top of the shared
  `validateTransaction`, with per-field messages, an inline save error, Escape /
  backdrop close and a scroll lock.
- Day 41: edit transaction — each row now has an animated pencil button that
  opens the same modal form prefilled with that transaction and writes the
  correction through `updateTransaction`; the dialog became one shared
  `TransactionFormModal` used for both adding and editing, and the new pure,
  unit-tested `formatAmountInput` (cents → editable decimal) plus
  `transactionToFormValues` and `toTransactionUpdate` do the prefilling and
  parsing — including clearing a note the user empties.
- Day 42: delete transaction — a trash button per row asks for confirmation in a
  new animated `ConfirmDialog` (danger tone, in-place failure, busy spinner) and
  then drops the row immediately; a new `Snackbar` says what was removed and
  offers an 8-second undo that re-inserts the row from a snapshot. Pure,
  unit-tested `lib/finance/transaction-delete.ts` (`toRestorableTransaction`,
  `restorableToNewTransaction`, `describeTransaction`,
  `describeDeletedTransaction`) holds the snapshot and the copy.
- Day 43: filter transactions by type and category — a pure, unit-tested
  `filterTransactions` / `isDefaultFilter` in `lib/finance/transaction-filter.ts`
  combines type and category criteria with AND (rows now carry their
  `categoryId` from `buildTransactionList`), and the transactions page gains an
  animated category select beside the type pills plus a "Clear filters" chip
  that resets type, category and search together.
- Day 44: search transactions — the text search logic moved out of the view into
  pure, unit-tested `lib/finance/transaction-search.ts` (`normalizeSearchQuery`,
  `matchesTransactionQuery`, `searchTransactions`): case-insensitive substring
  match over note or category name, blank query keeps everything, chained after
  `filterTransactions` so text narrows the same list as the type/category pills.
- Day 45: month selector + pagination — pure, unit-tested
  `lib/finance/transaction-month.ts` (`filterByMonth`, `monthOptions`,
  `monthKeyOf`, `formatMonthKeyLabel`, `ALL_MONTHS`) and
  `lib/finance/pagination.ts` (`countPages`, `clampPage`, `paginate`); the
  transactions page gains an animated month select (labeling each month) beside
  the other filters, plus smooth Prev/Next pagination controls (10 per page)
  with the current page highlighted and filters/search resetting to page one.
- Day 46: categories from real data — pure, unit-tested
  `buildCategorySummaries` in `lib/finance/category-summary.ts` pairs every
  category with its current-month total (zero when idle, other months ignored);
  the Categories page now reads the user's own rows through `useUserData` with a
  shimmering card skeleton, an error card with retry, a first-run empty state,
  and the real month label in its header, instead of dummy data.
- Day 47: add/edit category — the Categories page's "New category" button and a
  pencil on each card open an animated `CategoryFormModal` (name, income/expense
  type, a live colour-preview avatar and a swatch colour picker) that writes
  through `createCategory`/`updateCategory` and reloads the grid; validation
  comes from pure, unit-tested `category-form.ts` (`emptyCategoryForm`,
  `categoryToFormValues`, `toNewCategory`, `validateCategoryForm`,
  `isValidCategoryColor`, `CATEGORY_COLOR_PALETTE`).
- Day 48: delete category — a trash button on each card opens an animated
  `ConfirmDialog` that previews what happens to the category's transactions;
  any linked rows are reassigned to the first sibling of the same kind (a new
  mocked, unit-tested `reassignTransactions` bulk update) before the category is
  removed, with a `Snackbar` confirming the move. Deleting the last category of
  its kind while it is still in use is refused with an explanatory alert. The
  pure, unit-tested `category-delete.ts` (`findReassignmentTarget`,
  `countLinkedTransactions`, `planCategoryDelete`, `canDeleteCategory`,
  `describeCategoryDelete`, `describeDeletedCategory`) holds all of the logic.
- Day 49: budgets from real data — pure, unit-tested `buildBudgetSummaries` in
  `lib/finance/budget-summary.ts` pairs each of the month's budgets with its
  category and computed status (other months ignored, unknown categories fall
  back to "Uncategorized"); the Budgets page now reads the user's own rows
  through `useUserData` with a shimmering skeleton, an error card with retry, a
  first-run empty state, and the real month label, instead of dummy data.
- Day 50: set/edit budget — the Budgets page's "Set budget" button and a new
  pencil button on each card open an animated `BudgetFormModal` (expense-category
  select, month picker, and a limit amount) that writes through
  `createBudget`/`updateBudget` and reloads the grid; validation and conversion
  come from pure, unit-tested `budget-form.ts` (`emptyBudgetForm`,
  `budgetToFormValues`, `toNewBudget`, `toBudgetUpdate`, `validateBudgetForm`,
  `budgetableCategories`, `buildMonthOptions`).
- Day 51: budget alerts — pure, unit-tested `budget-alert.ts` (`budgetAlerts`,
  `budgetAlertMessage`) ranks the month's over-budget and near-limit categories;
  the Budgets page adds a warning "Near limit" badge/colour for budgets at or
  past the warning mark and raises an animated `Snackbar` summarising the alerts.
- Day 52: categories and budgets polish — consistent staggered motion with capped delay, shared widget-card styling, and responsive tweaks for cleaner motion across both pages.
- Day 53: trend line chart — pure, unit-tested `trend.ts` (`buildSpendingTrend`, `trendWindow`, `trendTotals`, `trendAverage`, `trendPeak`) buckets spending into day/week/month points; the Reports page gains an animated "Spending over time" line chart with a range toggle, drawn from the user's own transactions.
- Day 54: income vs expense chart — pure, unit-tested `income-expense.ts` (`buildIncomeExpenseSeries`) groups income/expense into six-month grouped bars (keeps empty months, spans years) and the Reports page renders them from real transactions.
- Day 55: category donut — Reports spending shares use the pure buildDonutBreakdown with the animated CategoryDonut (shared with dashboard), showing per-category shares with smooth transitions.
- Day 56: monthly report page — pure, unit-tested `monthly-report.ts` composes one month's income/expense/net, month-over-month change, category shares, a day-by-day trend and budget performance; the new animated `/dashboard/reports/monthly` page steps through months and is linked from Reports.
- Day 57: add yearly overview — pure, unit-tested 12-month summary in lib/finance/yearly.ts with a new /dashboard/reports/yearly page and navigation from Reports.
- Day 58: custom date-range report — pure, unit-tested range helpers in lib/finance/date-range.ts (validation, filtering, adaptive trend granularity, labels) and a new /dashboard/reports/range page with start/end date filters, summary cards, trend and category shares, linked from Reports.
- Day 59: chart animations — line charts redraw smoothly when data changes, donut arcs morph between breakdowns with a hover-linked legend and count-up total, and bar/point hover and entrance motion are polished across the report charts.
- Day 60: recurring transaction schedule logic — new `RecurringTransaction`/`NewRecurringTransaction` model and pure, unit-tested `lib/finance/recurring.ts` (`nextOccurrence`, `occurrencesBetween`, `upcomingOccurrences`, `isOccurrenceOn`) supporting daily/weekly/monthly/yearly intervals, month-end clamping, end dates and invalid-input handling.
- Day 61: recurring UI — pure, unit-tested `recurring-form.ts` helpers and a new `/dashboard/recurring` page to create, edit and delete recurring income/expense plans, persisted per user on this device until a recurring table lands.
- Day 62: accounts/wallets model and data — new `Account`/`NewAccount` types, pure, unit-tested `accountBalance`/`accountBalances` (opening balance + income − expenses per account), and mocked `listAccounts`/`createAccount`/`updateAccount`/`deleteAccount` helpers for the future `accounts` table.
- Day 63: accounts UI + transfers — a new `/dashboard/accounts` page lists real Supabase accounts with per-account and total balances, add/edit/delete modals, and an animated transfer flow that moves money between wallets (persisted on this device until an account-linked transfers table lands), backed by pure, unit-tested account-form and transfer logic.
- Day 64: tags model and logic — a new `Tag`/`NewTag` model, pure, unit-tested tag-name normalization/validation and any/all multi-tag transaction filtering in `lib/finance/tags.ts`, plus mocked `listTags`/`createTag`/`updateTag`/`deleteTag` helpers for the future `tags` table.
- Day 65: tags UI — a new `/dashboard/tags` page to create, edit and delete tags, per-transaction tag assignment from the transactions list, and any/all tag filtering, backed by pure, unit-tested assignment helpers and per-device persistence.
- Day 66: receipts — upload, preview and remove image receipts for a transaction in the `receipts` Supabase Storage bucket, with pure, unit-tested validation/pathing helpers and an animated receipts modal on the transactions list (Storage fully mocked in tests).
- Day 67: savings goals logic — new `SavingsGoal`/`NewSavingsGoal` model plus pure, unit-tested `goalProgress` and `summarizeGoals` in `lib/finance/goals.ts` (saved/remaining/percent/completed with over-saving and invalid-amount handling).
- Day 68: savings goals UI — a new `/dashboard/goals` page with an overall animated progress summary, per-goal animated bars, and add/edit/delete forms, backed by pure, unit-tested goal-form validation and per-device persistence.
- Day 69: multi-currency logic — pure, unit-tested `lib/finance/currency.ts` with supported currencies, reference exchange rates, `convertCurrency`, `formatConvertedAmount` and `conversionLabel` for original and converted amounts.
- Day 70: currency settings — a persisted per-user display currency chosen in Settings, applied app-wide through a currency provider that converts base amounts and formats every dashboard, transaction, budget, goal and report value in the selected currency, with pure, unit-tested settings helpers.
- Day 71: export CSV — pure, unit-tested transaction serializer in `lib/finance/export-csv.ts` (quoted fields, CRLF rows, decimal amounts, dated filename) plus an Export CSV button on the transactions page that downloads the currently filtered list.
- Day 72: export PDF — pure, unit-tested monthly-report PDF builder in `lib/finance/export-pdf.ts` (ASCII-safe text, automatic pagination, xref offsets, currency-aware amounts, dated filename) plus an Export PDF button on the monthly report page that downloads the current month.
- Day 73: import CSV — pure, unit-tested parser/validator in `lib/finance/import-csv.ts` (quoted fields, CRLF safe, header mapping, category resolution) plus a bulk `createTransactions` insert and an animated Import CSV dialog on the transactions page that previews valid rows and lists skipped ones by line.
- Day 74: insights from real data — pure, unit-tested `lib/finance/insights.ts` computes the month's average daily spend, savings rate, month-over-month trends, top categories, biggest expense and plain-language notes; the Insights page now reads the user's own rows through `useUserData` with a skeleton, error/retry, empty state and animated charts instead of dummy data.
- Day 75: budget recommendations — pure, unit-tested `lib/finance/budget-recommendation.ts` (`recommendBudgets`) averages each expense category over the last three completed months, rounds suggestions up to a whole currency unit, skips categories already budgeted for the month, and sorts them biggest first.
- Day 76: in-app notifications — a header bell opens an animated notification center that derives over-budget/near-limit alerts and the next seven days of recurring plans from real data, with badge count, per-item links and "Clear all"; backed by pure, unit-tested `lib/finance/notifications.ts`.
- Day 77: first-run onboarding — an animated, numbered setup guide overlays the dashboard for brand-new accounts, optionally seeds eight starter categories, and remembers completion per user; backed by pure, unit-tested step logic and user-scoped storage.
- Day 78: command palette — Ctrl/⌘+K opens an animated palette in the app shell that filters actions and page links by keyboard, and "Add transaction" turns it into a validated quick-entry form that saves with Supabase, confirms in a snackbar and refreshes loaded data; backed by pure, unit-tested filter, shortcut and selection helpers.
- Day 79: keyboard shortcuts — `G` then a letter jumps between dashboard pages, `N` opens quick add, `?` shows an animated shortcut guide, and Ctrl/⌘+K opens the palette; matching/formatting logic is pure and unit-tested, and typing in form fields never triggers shortcuts.
- Day 80: shared animated skeleton, empty and error state panels with reduced-motion support, now used consistently on savings goals, recurring plans and notifications.
- Day 81: Settings now persist display name, currency and theme to Supabase auth metadata, with a save state and user-facing feedback; saved preferences apply app-wide on sign-in.
- Day 82: accent-colour customization — five tested palettes applied through CSS variables (including 3D accents), remembered locally and saved with the user's settings.
- Day 83: installable PWA — web manifest and 192/512px icons, root-scoped service worker that precaches the public shell and serves an animated offline fallback, with tested cache policies and registration.
- Day 84: performance — the command palette is now lazy-loaded from the app shell in a separate client-only chunk, trimming the initial dashboard bundle; lint, typecheck and all tests pass.
- Day 85: accessibility — a global keyboard focus ring, a skip link to main content, hidden decorative icons, and WCAG-AA muted text tokens in both themes.
- Day 86: animated 404 and 500 fallbacks — a shared reduced-motion-aware error view with decorative motifs and home/dashboard links, wired to Next.js's `not-found` and route error boundary with a working retry.
- Fixed `/_not-found` prerendering by rendering the 404 fallback in the client boundary, preventing icon components from crossing the server/client prop boundary.
- Day 87: landing SEO metadata with canonical/OG/Twitter tags, indexable robots rules, a generated branded Open Graph image, and `NEXT_PUBLIC_SITE_URL`-driven metadata base with a localhost fallback (pure helpers unit-tested).
- Day 88: responsive audit — compact app-shell header on phones (collapsible brand, keyboard tools deferred to larger screens) and full-width page-header actions on mobile, with render tests.
- Day 89: micro-interaction sweep — one 200ms/ease transition default across Tailwind utilities, a shared press offset on every button/link, and a reduced-motion guard, with CSS contract tests.
- Day 90: 3D/animation refinement — a lazy-loaded floating-coin accent now greets the dashboard overview header, with an idle-deferred canvas, dark-mode-aware colours, a static fallback and `prefers-reduced-motion` support.
- Day 91: test coverage pass — added unit tests for the remaining finance edge cases (unchanged/overspent months, income-only years, missing categories, generic reminder labels, same-day transfer ordering) and per-device storage fallbacks (blocked browser storage, read/write failures, change events).
- Day 92: documentation — added a full README feature list covering every area of the app and a screenshot placeholder section pointing at `docs/screenshots/`.
- Day 93: deployment — added a Vercel + Supabase deploy checklist (`docs/DEPLOYMENT.md`) covering environment variables, auth redirects, pre-deploy validation, a post-deploy smoke test, rollback and troubleshooting, linked from the README.
- Day 94: bugfix pass — the Reports overview now shows this month's category shares and a running balance trend from the user's real transactions (new pure, unit-tested `buildBalanceTrend`) instead of leftover dummy data, its header uses the current month, the Settings header no longer claims a stale month, and a garbled duplicate Progress entry was removed.
- Day 95 RLS audit: added a manifest of the required owner-scoped RLS policies for every user table and the receipts bucket, plus unit tests that flag missing/unsafe policies and assert cross-user reads/writes are denied (and filtered) by Supabase RLS.
- Server-side write validation: normalize and validate all Supabase create/update inputs (and receipt uploads) before DB/storage writes, with unit tests.
- Day 97 rate limiting: a pure, unit-tested sliding-window limiter in `lib/finance/rate-limit.ts` now throttles auth actions (sign up / sign in / password reset) and every Supabase write (transactions, categories, budgets, accounts, tags, receipts), returning a friendly retry message when a burst exceeds the limit.
- Day 98 secrets/env audit: pure, unit-tested `lib/security/secrets.ts` flags service-role/privileged env vars (including `NEXT_PUBLIC_*` leaks), decodes JWTs to catch `service_role` tokens, and scans bundle text; tests also assert the source tree and `.env.example` only use public Supabase vars.
- Day 99 injection review: pure, unit-tested `lib/security/injection.ts` detects raw SQL executors, SQL tagged templates, raw statement literals and interpolated table names; a source-tree test confirms every Supabase query uses the parameterized builder with a static, allow-listed table name.
- Day 100 least privilege: pure, unit-tested `lib/security/least-privilege.ts` records the narrowest table write allowlists (server-managed `id`/`user_id`/timestamps are never client-writable) and an immutable, owner-scoped, image-only, size-capped receipts bucket, auditing both the policy manifest and its RLS sync.
- Day 101 DB security docs: added `SECURITY.md` documenting the trust boundaries, database threat model (RLS, least-privilege writes, validation, injection, rate limiting, secrets) and the owner-scoped table/storage coverage.
- Day 102 auth hardening: documented the Supabase **Confirm email** setting and added a pure 12-character mixed-case/number/symbol password policy enforced in sign-up validation, the auth wrapper and an animated requirements checklist, with tests.
- Day 103 session security: auth cookies now use explicit secure/lax options in both browser and proxy Supabase clients, session refresh keeps the same cookie policy, and the account page adds a "Log out everywhere" action (global sign-out) backed by session-security tests.

- Day 104 route guard audit: the dashboard layout now enforces auth server-side
  via a Supabase server client (`getUser`) that redirects unauthenticated
  requests to `/login`, backed by server-guard unit tests (complements the
  existing proxy redirect).

- Day 105 sensitive-op re-auth: Settings adds a password change flow that
  re-authenticates with the current password, enforces the password policy and
  confirmation match, then updates the password with clear success/error
  feedback (pure validation + mocked client/UI tests).

- Day 106 brute-force protection: sign-in uses a stricter per-email limit with
  progressive lockout backoff after repeated failed passwords (cleared on
  successful login), returning a retry hint instead of calling Supabase; pure
  rule logic is unit-tested alongside mocked client tests.

- Day 107 CSRF protection: the Next.js proxy now rejects cross-site mutating
  requests (POST/PUT/PATCH/DELETE) unless Origin/Referer matches an allowed
  same-site origin, with pure helpers and proxy tests.

- Day 108 auth security tests: added mocked coverage for sign-up/reset/password-
  change throttling and case-insensitive sign-in rate-limit keys in the Supabase
  auth client.
- Day 111 upload security: receipt uploads now verify real image magic bytes
  against the declared MIME type and enforce a canonical safe extension in the
  stored path, with pure and mocked Storage tests.

- Day 113 safe errors: added a safe-error sanitizer so DB/auth failures shown to
  users are generic or explicitly safe (no stack traces, SQL, schema, or secrets
  leaked), wired into data hooks and auth/dashboard error surfaces, with unit
  tests.
- Added security audit logging for auth and blocked CSRF/rate-limit events, with redaction tests.
- Day 115: reviewed API surface/CORS (only `/sw` route) and added explicit CORS policy + source audit tests.
- Day 116 cross-user pen tests: added automated cross-user pen tests running all
  data-layer CRUD, raw PostgREST and Storage calls through an in-memory RLS-
  enforcing backend (bulk reads, IDOR by id, mass assignment, ownership spoofing,
  receipt path/signed-URL/delete/upload attacks, anonymous access), backed by a
  pure leak/tamper detector (`lib/security/cross-user.ts`).
- Day 117 auth abuse tests: added automated auth-abuse coverage for sign-in
  lockout/backoff, sign-up/reset flooding, password-change re-auth/validation,
  and rate-limit audit redaction using the mocked Supabase client.
- Day 118 fix: password reset now validates and normalizes emails before calling
  Supabase, rejecting malformed requests and aligning rate-limit handling.
- Day 119 fix: normalized sign-up/sign-in emails and added server-side login
  validation so malformed or mixed-case auth attempts fail safely on the same
  guarded path.
- Day 120: added a focused security regression suite (mocked/pure) covering auth
  guard rails, safe-error redaction, secret/CORS/CSRF/header hardening, and
  injection protections.
