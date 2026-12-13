# Progress

## Current status

**Task 2 (nested folders) — code and migrations written, database steps BLOCKED.** Branch
`feat/nested-folders` (from `fix/hydration-warning-extensions`). `npx tsc --noEmit` clean,
`npm run lint` 0 problems, `npm run build` exit 0 with `/folders/[id]` in the route table. Nothing has
been applied to the database: no baseline row written, no `migrate` run.

**Task 1 is done** on branch `fix/security-hardening` (not merged, not pushed). Phases A (security),
B (bugs + lint), C (dependencies) and D (README) are complete. `npx tsc --noEmit` clean,
`npm run lint` 0 problems, `npm run build` exit 0. No database was touched and no migration was applied.

## Next step

**Reported "error while creating snippets" — diagnosed, no code change made.** The checkout is on
`feat/nested-folders` and the dev server on `:3000` serves it, but production Neon still has **no
`folders` table and no `snippets.folder_id`** (re-checked read-only today: `folders` 0, `folder_id` 0,
`snippets` 33). So every insert/select that names `folder_id` or `folders` fails — this is issue 7 in
`task/issues-nested-folders.md`, not a new bug. Unblock without touching the DB by switching to
`fix/security-hardening` (or `main`) and restarting `npm run dev`; a real fix means approving the
production `migrate` below.

**Waiting for the user on three things before the database is touched:**
1. **No branch tooling**: `neonctl`, `pg_dump`, `psql`, `pg_restore` are all missing and `NEON_API_KEY`
   is unset, so step 4 (Neon-branch rehearsal) and S3 (one `pg_dump`) cannot run as planned. Either
   create a branch in the Neon console / supply an API key, or approve an alternative.
2. **The migration history is not empty — it is stale.** `drizzle.__drizzle_migrations` already exists
   with two rows (`id` 4 and 5, `created_at` 1765541788854 and 1765560790742), both **older** than
   `0000`'s journal `when` (1797174953085). So the migrator would treat `0000` as pending and replay
   `CREATE TYPE language` / `CREATE TABLE snippets` over live data. The baseline row must be inserted
   with hash `c38ebb08…68a2` and `created_at` **exactly** `1797174953085`.
3. Production `migrate` still needs its own explicit approval.

Measured facts (read-only, no writes): Postgres **17.12**, `snippets` **33** rows, `saved_snippets`
**0** rows, duplicate `saved_snippets` **0**, duplicate `snippets.slug` **0**,
`saved_snippets_user_snippet_unique` **absent**, `public.folders` **absent**. 17.12 covers
`NULLS NOT DISTINCT`, so the fallback index is not needed.

Previous next-step list follows.

Waiting for the user on earlier work too: merge `fix/hydration-warning-extensions`, and confirm in

**`task/prompt3.md` — "Task 2: Nested folders for snippets" is written and waiting for approval.**
571 lines, 45 steps, revised five times in this session. Final shape after the user's corrections:
- **One migration path:** `migrate` **only, never `push`.** Baseline `0000` with its real hash *and* the
  journal `when` timestamp (`1797174953085`), verify with a second `migrate` reporting nothing pending.
  Two files: `0001_saved_snippets_unique` (**hand-written**, `generate --custom`, guarded by
  `pg_constraint`, after the duplicate check) then `0002_folders` (generated).
- **Order:** code → `generate` SQL + review → `pg_dump` backup → Neon-branch rehearsal (drift,
  duplicates, baseline+migrate, browser walk) → **user approval** → production `migrate` → E1–E5.
- **Driver:** `drizzle-orm/neon-http` has **no interactive transactions** (`db.transaction()` throws) —
  multi-statement work uses `db.batch()`, which is atomic. Delete unfiles snippets, then deletes
  folders **deepest first**.
- **Removed:** `moveFolder` (so cycles are impossible by construction), the `FolderTree` sidebar,
  `scripts/backup.ts`/`restore.ts`, server-side backup tables, `db:backup`/`db:restore`. Recovery is
  **one `pg_dump` + a Neon branch**.
- **Names unique ignoring case** via a stored `name_key` generated column and
  `unique(user_id, parent_id, name_key) NULLS NOT DISTINCT`.
- **Public reads exclude `folder_id`** (B10): `getSnippetBySlug` gets an explicit column list and a
  `PublicSnippet` type. No text anywhere claims it is unchanged.
- **Rule 3:** nothing queries `folders` before `0002` creates it — first `folders` query in the plan is
  S5's post-migration `count(*) = 0`. No sidebar, no tree component, no backup table, no
  `scripts/backup.ts`/`restore.ts` left in any section.
Nothing has been implemented; the only writes so far are `task/prompt3.md`, `task/prompt2.md` (a
numbering note only) and this file. **Approvals still needed:** (1) the plan, (2) the production
`migrate`, (3) deleting any duplicate `saved_snippets` rows.

Waiting on the user for earlier work too: merge `fix/hydration-warning-extensions`, and confirm in
their own Chrome that the hydration warning is gone (they must disable the CRX-emulator and ColorZilla
extensions, or test in a clean profile — the app-side change only stops React logging it).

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

- (today) **Task 2 — nested folders, code complete** (`feat/nested-folders`): `folders` +
  `snippets.folder_id` in `db/schema.ts` (composite `(…, user_id)` FKs, `restrict`, `NULLS NOT
  DISTINCT`, stored `name_key`); `lib/folders.ts` pure helpers; `lib/actions/folders.ts`
  (list/get/breadcrumb via recursive CTE/create/rename/delete via `db.batch()` deepest-first/
  moveSnippet) with `23505`/`23503` mapped to readable messages; `getSnippetBySlug` narrowed to
  `PublicSnippet` (+ `isSnippetOwnedByViewer`, `getSnippetForEdit`); `LibraryList`, `RowActionsMenu`,
  `FolderDialog`, `FolderPicker`; `/snippets` = "My Library", new `/folders/[id]` with breadcrumbs,
  loading and not-found; editor folder field; home gets "Browse My Library". Migrations written and
  reviewed: `0001_saved_snippets_unique.sql` (hand-written, guarded) and `0002_folders.sql`
  (generated; contains only the new objects — no `DROP`, no type change).
  **Deviation:** the move control lives in `LibraryList` only; `SnipetCard` (home + `/saved`) was left
  untouched as planned, so moving is done from My Library.
- (today) **Task 2 plan — nested folders** (`task/prompt3.md`, no code): design settled with the user
  over the session — `folders(id, user_id, parent_id null = root, name varchar(100), created_at)`,
  `unique(id, user_id)` as the composite FK target, self-FK `(parent_id, user_id) -> folders(id, user_id)
  on delete restrict`, `unique(user_id, parent_id, name) NULLS NOT DISTINCT` (PG15+),
  `snippets.folder_id` with composite FK `(folder_id, user_id) on delete restrict` + index
  `(user_id, folder_id)`. So the database itself blocks cross-user filing and deleting a non-empty
  folder; the app deletes subtrees bottom-up in one transaction and unfiles snippets. Recorded why
  `set null` is impossible here (composite SET NULL would null the NOT NULL `user_id`; PG15's column
  list is unusable because drizzle-kit cannot express it).
  Rest of the design: `/snippets` = root folders + unfiled snippets, `/folders/[id]` = one folder
  (no `?folder=`), breadcrumbs from a **recursive CTE** with `depth < 10`, `MAX_FOLDER_DEPTH = 10`
  enforced on create/move, Postgres `23505`/`23503` mapped to plain-English messages in the action
  (catch, not pre-flight `SELECT` — that would race), `scripts/backup.ts` + `scripts/restore.ts`
  (restore into an empty DB only, folders by depth → snippets → saved_snippets, tested on a throwaway
  Neon branch), `backups/` in `.gitignore`, duplicate check before the new unique constraints, and a
  post-push verification that compares row counts and opens an old shared `/snippets/<slug>` link.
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
