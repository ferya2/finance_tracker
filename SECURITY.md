# Security

This document describes the security model for Finance Tracker, with emphasis on
the database threat model (Day 101).

## Scope and trust boundaries

- **Client (browser):** untrusted. Runs the Next.js UI and holds only the public
  Supabase anon key (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- **Supabase (Postgres + Auth + Storage):** the enforcement boundary for data.
  Row Level Security (RLS) and Storage policies decide what an authenticated user
  can read or write.
- **Vercel:** serves the app. No server-side secret store is required for data
  access; the app uses the anon key with RLS.
- **Database schema:** human-owned and fixed. The app reads/writes rows only via
  the `@supabase/supabase-js` query builder (`.from(...).select/insert/update/
  delete()` and `supabase.auth.*`). It never runs DDL or raw SQL and never uses a
  Supabase service-role key.

## Assets

- **User account identity** (Supabase Auth user id / email / session).
- **Personal finance data** owned by a user: `accounts`, `budgets`, `categories`,
  `tags`, and `transactions` rows.
- **Receipt images** stored in the `receipts` Storage bucket, scoped per user.
- **Secrets/config:** Supabase anon key (public), and any privileged keys (which
  must never exist in this repo, the client bundle, or Vercel env for this app).

## Database threat model

### 1. Cross-user data access (primary risk)

**Threat:** an authenticated (or anonymous) caller reads, modifies, or deletes
another user's rows by guessing IDs or changing filters.

**Controls:**
- Every user-owned table includes a `user_id` owner column.
- RLS is required on every table with owner-only policies for `select`, `insert`,
  `update`, and `delete` using `user_id = auth.uid()`.
- Anonymous access is denied.
- The app always scopes queries by the current user (`.eq("user_id", user.id)`) as
  defense in depth; RLS remains the authoritative boundary.
- Storage objects live under the owner's first path segment (`userId/...`) and the
  `receipts` bucket policies allow only the owner to `select`/`insert`/`delete`.

**Evidence in code:** `src/lib/supabase/rls.ts` (manifest) and
`src/lib/supabase/rls*.test.ts` / `src/lib/supabase/rls-access.test.ts`
(cross-user access denied/filtered, policy completeness).

### 2. Privilege escalation via writable columns

**Threat:** a client writes server-managed columns (`id`, `user_id`, timestamps)
to reassign ownership or corrupt records.

**Controls:**
- Client write allowlists permit only domain fields per table (no `id`, no
  `user_id`, no timestamps). See `src/lib/security/least-privilege.ts`.
- Row mappers in `src/lib/supabase/*` construct inserts/updates from validated
  domain objects, not arbitrary client payloads.

**Evidence in code:** `src/lib/security/least-privilege*.test.ts`.

### 3. Malformed or hostile input

**Threat:** invalid types, oversized strings, NaN/Infinity amounts, bad dates, or
unexpected fields cause bad data or unsafe behavior.

**Controls:**
- Every write is normalized and validated before hitting Supabase/Storage
  (`src/lib/finance/validate-write.ts` and per-domain validators such as
  `transaction.ts`, `account-form.ts`, `budget-form.ts`, `category-form.ts`,
  `tag-form.ts`, `receipt.ts`).
- Receipt uploads are restricted to allowed image types and a maximum size.

**Evidence in code:** `*.test.ts` beside validators and `src/lib/supabase/*`
write paths returning validation errors.

### 4. Injection / raw SQL

**Threat:** user input is interpolated into SQL, enabling injection.

**Controls:**
- The app uses only the supabase-js parameterized query builder; no raw SQL
  executors, no SQL tagged templates, no dynamic table-name interpolation.
- Table names are static literals in the data layer.

**Evidence in code:** `src/lib/security/injection.ts` and
`src/lib/security/injection*.test.ts` (source scan).

### 5. Abuse / brute-force / write flooding

**Threat:** repeated auth attempts or write bursts degrade availability or enable
credential stuffing.

**Controls:**
- A sliding-window rate limiter throttles auth actions (sign up, sign in,
  password reset) and write actions per scope, returning a retry hint.
- Implemented in-memory in `src/lib/finance/rate-limit.ts` and
  `src/lib/security/rate-limit.ts` (per-process; complements Supabase/platform
  limits).

**Evidence in code:** `src/lib/security/rate-limit.test.ts` and finance
rate-limit tests.

### 6. Secret leakage

**Threat:** a service-role or other privileged key is exposed to the browser or
committed to the repo.

**Controls:**
- Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are used.
- No service-role key, JWT secret, DB password, or `NEXT_PUBLIC_*` secret is
  allowed; env and source are audited by tests.
- `.env.local` and credential notes are gitignored.

**Evidence in code:** `src/lib/security/secrets.ts`,
`src/lib/security/secrets*.test.ts`, `.env.example`.

## Auth hardening (Day 102)

**Threat:** an account is used before the owner proves control of the email
address, or a weak password is accepted at sign-up.

**Controls:**
- Supabase Auth must have **Confirm email** enabled for the Email provider, with
  unverified sign-ups disabled. This is a project setting configured by a human;
  the app cannot toggle it from code.
- The sign-up form interprets a missing session as "check your email" and does
  not enter the app until confirmation succeeds.
- A strong password policy (12+ characters with uppercase, lowercase, a number
  and a symbol) is enforced in `src/lib/auth/password-policy.ts` and checked
  again in the `signUp` wrapper before any Auth call. Login does not revalidate
  existing accounts.

**Evidence in code:** `src/lib/auth/password-policy*.test.ts`,
`src/lib/auth/validate.test.ts`, `src/components/auth/sign-up-form.test.tsx` and
`src/lib/supabase/client.test.ts`; the Supabase setting is documented in
`docs/DEPLOYMENT.md`.

## Data-layer coverage (owner-scoped resources)

| Resource | Kind | Owner scope | Allowed operations |
| --- | --- | --- | --- |
| `accounts` | table | `user_id = auth.uid()` | select, insert, update, delete |
| `budgets` | table | `user_id = auth.uid()` | select, insert, update, delete |
| `categories` | table | `user_id = auth.uid()` | select, insert, update, delete |
| `tags` | table | `user_id = auth.uid()` | select, insert, update, delete |
| `transactions` | table | `user_id = auth.uid()` | select, insert, update, delete |
| `receipts` | storage bucket | first path segment = user id | select, insert, delete (no update/upsert) |

## API surface and CORS (Day 115)

**Threat:** an accidental public API endpoint or permissive CORS policy exposes
user data to another origin.

**Controls:**
- The app exposes no public data API route handlers. The only Next.js route
  handler is `/sw` (service worker script, same-origin asset).
- Data access goes directly from the browser to Supabase via `supabase-js` with
  the anon key; Supabase enforces RLS and its own CORS/project URL settings.
- Cross-origin requests must never receive wildcard CORS headers. The CORS
  helper (`src/lib/security/cors.ts`) emits explicit-origin headers only for an
  allowlisted origin and returns no CORS headers otherwise.
- Browser credentialed CORS is never paired with `*`; credentials require an
  explicit allowed origin.
- A source audit test fails if a new `app/**/route.ts` handler is added without
  being reviewed in the allowlist.

**Evidence in code:** `src/lib/security/cors*.test.ts`,
`src/lib/security/cors-source.test.ts`, `src/app/sw/route.ts`.


## Cross-user pen tests (Day 116)

Automated adversarial attempts to read or tamper with another user's data run
against the real data-layer wrappers and raw query-builder calls backed by an
in-memory, RLS-enforcing Postgres/Storage simulator (`user_id = auth.uid()`
`USING` and `WITH CHECK`, owner-folder Storage policies, and PostgREST
`.single()` semantics). They never contact a live Supabase project.

**Scenarios covered:**
- Bulk reads via `list*` wrappers and `loadUserData`, plus raw `select("*")`, as
  another user and as an anonymous (`auth.uid() = null`) caller — zero victim
  rows, notes, or identifiers leak while own rows are still returned.
- Targeted IDOR attempts by victim row id (`update*`, `delete*`,
  `reassignTransactions`, primary-key collision `insert`) — no victim row is
  returned, modified, reassigned, or deleted.
- Mass-assignment / ownership spoofing through create and update wrappers
  (`user_id`, `userId`, `id`, timestamps) — server-managed columns are stripped
  or rejected, and writes only ever contain allowlisted columns.
- Receipt Storage attacks: listing victim folders (including `..` traversal
  segments), signing victim URLs alone or in a mixed batch, deleting victim
  objects, and uploading into victim folders.
- Responses (including error strings and map keys) and backend state snapshots
  are checked with the pure detector in `src/lib/security/cross-user.ts`.

**Evidence in code:** `src/lib/supabase/cross-user-pentest.test.ts`,
`src/lib/security/cross-user*.ts`.

## Auth abuse tests (Day 117)

Automated auth abuse cases exercise the real Supabase auth wrapper with a
mocked client (no network). They confirm abusive flows fail closed and do not
leak secrets.

**Scenarios covered:**
- Repeated bad passwords trigger per-account sign-in lockout (429 with a generic
  retry message) and stop further Supabase calls; lockout normalizes email case/
  whitespace and does not block other accounts.
- Sign-up and password-reset flooding is rate-limited per normalized email and
  malformed sign-up payloads are rejected before calling Supabase.
- Password change requires current-password re-authentication, rejects wrong
  current password / weak or mismatched new passwords before re-auth, and is
  rate-limited per account.
- Rate-limited/denied attempts emit audit events whose serialized payload
  contains no passwords or reset secrets.

**Evidence in code:** `src/lib/security/auth-abuse.test.ts`,
`src/lib/security/rate-limit.test.ts`, `src/lib/supabase/client.test.ts`.

## Assumptions and limits

- RLS policies are configured in Supabase by a human; this repo asserts the
  expected contract with tests/manifests but cannot apply DDL.
- Offline cross-user pen tests simulate the documented RLS contract with a
  mocked client. Live pen testing against a deployed Supabase project must be
  run by a human using two test accounts (never a service-role key).
- The anon key is intentionally public; security relies on RLS, not key secrecy.
- Rate limiting is per-process/in-memory (best-effort on serverless) and is not a
  substitute for Supabase Auth protections or edge/WAF limits.
- The app has no service-role backend; any future privileged operation must be
  designed so secrets never reach the client.
- Email confirmation and the strong password policy are covered above; session,
  CSRF, lockout and header controls are tracked in later security tasks.

## Reporting

This is a personal project. If you notice a security issue, open a private report
to the repository owner rather than filing a public issue with exploit details.
