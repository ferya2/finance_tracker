# Deployment (Vercel + Supabase)

Finance Tracker is a standard Next.js App Router app. Vercel runs the build and
serves the app; Supabase provides Postgres, Auth and Storage. There is no local
filesystem database, so the app runs fully serverless.

## Prerequisites

- A Vercel account with access to this repository.
- A Supabase project with the `transactions`, `categories` and `budgets` tables
  (plus any tables added by later tasks) and row-level security enabled.
- The project's **Project URL** and **anon public key** from
  Supabase → Project Settings → API.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables. Apply them to
**Production**, **Preview** and **Development** as appropriate.

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | `https://abcd.supabase.co` | Supabase Project URL. Public, safe to expose. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | `eyJhbGci...` | Supabase anon/public key. Public, safe to expose. |
| `NEXT_PUBLIC_SITE_URL` | Recommended | `https://your-app.vercel.app` | Used for `metadataBase`, canonical links and Open Graph. Falls back to localhost when unset. |

Never add a Supabase **service-role** key to the client or to Vercel. The app only
uses the anon key with RLS; the database schema is managed outside this app.

`NEXT_PUBLIC_*` values are embedded in the browser bundle at build time. Changing
one requires a new deployment.

## Supabase configuration

1. **Auth providers & hardening** — enable Email in Supabase → Authentication →
   Providers, turn **Confirm email** on, and keep unverified sign-ups disabled.
   Set the Auth password policy to a 12-character minimum requiring uppercase,
   lowercase, a number and a symbol to match the app's
   `src/lib/auth/password-policy.ts`. These are Supabase project settings; the
   app cannot toggle them from code.
2. **Site URL / redirects** — in Authentication → URL Configuration set:
   - Site URL: your production URL (`https://your-app.vercel.app`).
   - Redirect URLs: the production URL plus `http://localhost:3000/**` for local
     development and your Vercel preview pattern if you test previews, e.g.
     `https://*-your-team.vercel.app/**`.
3. **Row-level security** — confirm RLS is enabled on every table and that users
   can only read/write rows whose `user_id` matches their auth id.
4. **Storage** — receipt uploads use the `receipts` Storage bucket. Create it and
   add user-scoped policies if receipts are in use.
5. **Categories** — starter categories are seeded on first run through the app;
   no SQL or DDL is required.

## Vercel project setup

1. Import this GitHub repository into Vercel.
2. Framework preset: **Next.js** (auto-detected).
3. Install command: `npm ci` (the default).
4. Build command: `npm run build`.
5. Output: leave the default (`.next`); no static export.
6. Node.js version: **22.x** to match CI and `package.json` expectations.
7. Add the environment variables above, then deploy.

> Preview deployments point at the same Supabase project unless you add separate
> preview credentials. Use test data on previews and keep the production
> Supabase project private.

## Pre-deploy validation

Run the same checks CI runs before merging or promoting a deployment:

```bash
npm ci
npm run lint
npm run typecheck
npm test
```

Optionally run a production build locally to catch build-only issues:

```bash
npm run build
```

All commands must pass. The test suite is fully offline and never touches a real
Supabase project.

## Post-deploy smoke test

After the first production deployment (and after any large change):

- [ ] Landing page loads, sections animate, and the 3D hero renders (or degrades
      gracefully when reduced motion is enabled).
- [ ] Dark mode toggle works and the choice persists.
- [ ] Sign up with a new email, confirm the account if confirmation is enabled,
      then log in and log out.
- [ ] Visiting `/dashboard` while logged out redirects to `/login`; visiting
      `/login` while logged in redirects to `/dashboard`.
- [ ] Create, edit and delete a transaction; categories and budgets still load.
- [ ] Set a budget and confirm progress/alerts update.
- [ ] Reports, yearly/monthly/range views and insights render from real data.
- [ ] Settings persist display name, currency and theme after reload.
- [ ] The app is installable as a PWA and shows the offline fallback when the
      network is disabled.
- [ ] Share preview: the Open Graph image and canonical URL use
      `NEXT_PUBLIC_SITE_URL`, not localhost.
- [ ] Mobile layout is usable and there are no console errors.

## Rollback

Vercel keeps every deployment. To roll back, open the project's **Deployments**
tab, choose the last known-good production deployment, and **Promote to
Production**. Rotate any exposed Supabase keys if a bad deploy leaked them (the
anon key is public, but a service-role key must never ship).

## Troubleshooting

- **"Missing Supabase environment variables"** — the build or runtime does not
  have `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Re-check the
  Vercel environment scope and redeploy.
- **Login loops or redirect loops** — the Supabase Site URL / Redirect URLs do
  not include the deployed domain. Update Authentication → URL Configuration.
- **Stale PWA shell** — the service worker caches the public shell. Bump
  `PWA_CACHE_NAME` in `src/lib/pwa/shell.ts` when the shell changes, or hard
  reload; the worker cleans old caches on activation.
- **Wrong social preview** — set `NEXT_PUBLIC_SITE_URL` to the production origin
  and redeploy so `metadataBase` resolves correctly.
