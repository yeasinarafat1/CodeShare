# Progress

## Current status

**Task 1 is done** on branch `fix/security-hardening` (not merged, not pushed). Phases A (security),
B (bugs + lint), C (dependencies) and D (README) are complete. `npx tsc --noEmit` clean,
`npm run lint` 0 problems, `npm run build` exit 0. No database was touched and no migration was applied.

## Next step

**Task 2 is done** on branch `fix/hydration-warning-extensions` (branched from `fix/security-hardening`,
not merged, not pushed). Waiting on the user: merge, and/or confirm in their own Chrome that the
hydration warning is gone (they must disable the CRX-emulator and ColorZilla extensions, or test in a
clean profile — the app-side change only stops React logging it).

Open items the user can pick up:
- review the branch and merge it (`fix/security-hardening` → `main`);
- approve applying the `saved_snippets` unique constraint to the live database (`drizzle-kit push`,
  never `migrate` — the DB predates the baseline migration);
- a browser pass on the auth/ownership and save flows, which was never run;
- triage the 18 `npm audit` advisories (1 critical) — deliberately untouched.

## Important context

- Two packages are intentionally **not** on `latest`:
  `typescript` stays 5.9.3 (`eslint-config-next@16.5.1` peer is `>=4.8.4 <6.1.0`) and
  `@types/node` stays 22.20.8 (matches the Node 22 runtime; latest is 26.x).
  `npm outdated` showing exactly these two is the expected end state.
- `migrations/0000_volatile_whirlwind.sql` is a **generated baseline only**. A database created with
  `drizzle-kit push` has no migration history, so `migrate` would try to re-run it and fail — use `push`.
- `DATABASE_URL` lives in `.env.local`, not `.env`. `drizzle.config.ts` now reads both
  (`['.env.local', '.env']`); before this task it read only `.env` and resolved nothing. This was the
  root of the earlier "neon driver issues" commit.
- 20 languages are defined once, in `constant/languages.ts`, and feed both the `pgEnum` in
  `db/schema.ts` and the editor/validator. Do not re-declare the list anywhere else.
- `auth()` must stay **outside** the `try/catch` in server actions: Next uses its dynamic-usage signal,
  and catching it makes the build log a bogus "Error fetching snippets" stack.
  `/`, `/saved`, `/snippets` are `force-dynamic` for the same reason.
- `createSnippet`/`updateSnippet` share `parseSnippetInput`, which rejects unknown keys — a client
  object can never reach `.values()`/`.set()`.
- npm is the only package manager (`packageManager` pinned, `bun.lock` deleted). Do not add one back.
- `npm install` prints advisories from transitive deps; not triaged on purpose.
- Verified route matcher: public = `/sign-in(.*)`, `/sign-up(.*)`, `/snippets/<one segment>`;
  everything else protected.
- Dev-server browser errors are appended to `.next/dev/logs/next-development.log` with a component
  stack — that is how the extension-caused hydration mismatch was identified. Check it before
  believing any "it's the framework" report. `shots/` holds uncommitted verification screenshots.
- `.env.local` must keep the **test** Clerk key for localhost; a `pk_live_…` key is rejected with
  "Production Keys are only allowed for domain codeshare.arafatlab.bond".

## Done

- (today) **Task 2 — hydration warning** (`task/prompt2.md`): the "Clerk sign-in hydration error" was
  not the app — `.next/dev/logs/next-development.log` showed a CRX-emulator extension adding
  `crxemulator*` to `<html>` and ColorZilla adding `cz-shortcut-listen` to `<body>` before hydration;
  the error stack only *looked* like Clerk because `<html>`/`<body>` sit inside `<ClerkProvider>`. A
  clean headless Chrome on `/sign-in` and `/sign-up` showed zero errors both before and after. Fix:
  `suppressHydrationWarning` on `<html>` and `<body>` in `app/layout.tsx` (React scopes it one level
  deep). tsc / lint / build all clean; headless pass clean; no new log entries.
- (today) **Task 1 / Phase D — README** (this commit): duplicated feature list and tech-stack table
  removed; "Next.js 14" → 16.5.1; route tree corrected (no `(auth)` group, no `app/api` webhooks) and
  extended with `constant/`, `services/`, `proxy.ts`, `migrations/`; env block now lists the four
  Clerk redirect vars alongside the keys and `DATABASE_URL`; `db:push` documented with a warning; the
  inaccurate script `npx drizzle-kit push` replaced; added a security-model section, scripts table and
  licence. Verified against the code and `package.json`.
- (today) **Task 1 / Phase C — dependencies** (`c4cc0a1`, `8206b5f`, `73e43f1`, `b3937ff`, `41e0ac4`),
  one group per commit, tsc/lint/build after each: next 16.5.1, react 19.3.1, @clerk/nextjs 7.15.0
  (official `@clerk/upgrade` codemod run; `appearance.baseTheme` → `theme`), lucide-react 1.91.0 (no
  code change needed), eslint 10.17.0 (flat config already; codemods not applicable), dotenv 18.0.10
  (+ `drizzle.config.ts` now loads `.env.local`). `typescript` and `@types/node` held deliberately.
- (today) **Task 1 / Phase B — bugs** (`3e7c33f`): `/explore` CTAs removed, NavBar targets/highlight,
  unsave dialog wording, one language list (20 languages, starter snippets for the 7 missing), unique
  `(user_id, snippet_id)` + idempotent save, `auth()` out of `try/catch`, lint 3 errors + 11 warnings
  → 0.
- (today) **Task 1 / Phase A — security** (`84e7e72`): `auth()` + ownership filter in the DB query in
  every snippet action, no client user id anywhere, shared runtime validator, `proxy.ts` matcher fixed,
  clear error when `DATABASE_URL` is missing.
- (today) Plan created (`task/prompt1.md`) with the user's 23 rules; read the whole codebase; checked
  versions, peers and engines against the live npm registry rather than memory.
