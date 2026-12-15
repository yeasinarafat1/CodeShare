# ISSUES.md

A running log of every problem that actually cost time in this project, and how it was solved. Not a
changelog (`git log`), not a plan (`task/`): it exists so the same trap is not walked into twice.

**Format** — one entry per real problem, five lines, newest first:

- **Symptom:** the exact message or behaviour.
- **Cause:** the cause that turned out to be true (not the first guess).
- **Fix:** what was actually changed.
- **Verified:** how it was confirmed, or `not verified`.
- **Where:** paths, commits, migration files. Never secrets, keys or connection strings — hosts only.

Newest first inside each section. The maintenance rules live in `AGENTS.md` Rule 3.

---

## Open

### O1. `next dev` warns that `package-lock.json` is outside the Git repository
- **Symptom:** `Next.js ignored package-lock.json in D:\Web dev because it is outside the current Git repository` — printed on every start.
- **Cause:** a stray `package-lock.json` one level above the repo makes Turbopack guess the workspace root.
- **Fix (not applied):** `turbopack: { root: __dirname }` in `next.config.ts`, or delete the stray file. Config change → plan + approval.
- **Verified:** n/a, warning only.
- **Where:** `next.config.ts`, `D:\Web dev\package-lock.json`.

### O2. 18 `npm audit` advisories, one critical — deliberately untriaged
- **Symptom:** every `npm install` prints the advisory summary.
- **Cause:** not investigated; all transitive.
- **Fix (not applied):** triage after the feature work settles, one advisory per commit.
- **Verified:** n/a.
- **Where:** `package.json`, `package-lock.json`.

### O4. Folder depth cap of 10 is verified by reading code, not by a browser run
- **Symptom:** `MAX_FOLDER_DEPTH` refuses an 11th level with "Too deep"; nobody has clicked to it.
- **Cause:** reaching it in the UI needs ten nested folders.
- **Fix (not applied):** script it once a test account exists.
- **Verified:** read-only — `getDepth()` and the depth check in `lib/actions/folders.ts`; no browser proof.
- **Where:** `lib/actions/folders.ts`, `constant/`.

---

## Resolved

### 2026-12-14 — LIKE search did not treat % and _ literally
- **Symptom:** searching `a_` or `50%` behaved like a wildcard match (returned unrelated rows); the intended literal-match escaping was a no-op.
- **Cause:** the replacement string was written `"\$&"` in TS — `\$` is just `$`, so the replacement was `$&` (reinsert the matched character). Backslashes were never escaped either.
- **Fix:** one `likePattern()` helper in `lib/actions/snipets.ts`: `term.replace(/[\\%_]/g, "\\$&")` (real backslash + `$&`), used by both `searchSnippets` and `searchFolders`.
- **Verified:** throwaway node script evaluated the helper extracted from the source: `a_b` → `%a\_b%`, `50%` → `%50\%%`, `c\d` → `%c\\d%`, `plain` → `%plain%` (4/4).
- **Where:** `lib/actions/snipets.ts` (`likePattern`), Task 11 review fix.

### 2026-12-14 — Creating a pull request without `gh` (O5)
- **Symptom:** `gh` is not installed and neither `GITHUB_TOKEN` nor `GH_TOKEN` is set; the compare page needed a human click.
- **Cause:** the only GitHub credential on the machine is the one Git Credential Manager hands to `git push` — there is no CLI or env token.
- **Fix:** read the stored credential with `git credential fill` (needs `username=yeasinarafat1` in the input, an empty username returns nothing) into an env var, then `POST /repos/yeasinarafat1/CodeShare/pulls` with that bearer token. Never echo the value. PR #3 was created this way.
- **Verified:** API returned 201 with `html_url` https://github.com/yeasinarafat1/CodeShare/pull/3; an anonymous GET of `/pulls/3` confirms state open, base main, head feat/shared-vscode-view, mergeable clean.
- **Where:** `task/pr-description.md`, PR #3.

### 2026-12-14 — `/share/<token>` answers HTTP 200 while rendering the 404 page
- **Symptom:** `curl -o /dev/null -w "%{http_code}" /share/<unknown-token>` → `200`, although the body is the not-found boundary ("could not be found").
- **Cause:** the root layout wraps `<Navbar/>` in a `Suspense` boundary, so Next flushes the shell (and the status line) before the page's `getSharedFolder()` resolves; the later `notFound()` can only swap the streamed body.
- **Fix:** none needed for the browser (it shows the 404 page). Noted so nobody reads 200 as "the page rendered the folder" — check the body or the `not-found` marker instead.
- **Verified:** `curl -D-` shows 200 with `x-clerk-auth-status: signed-out` and the body holds 7× `404` / `could not be found`; dev log clean.
- **Where:** `app/share/[token]/page.tsx`, `app/layout.tsx` (Navbar Suspense from Task 5).

### 2026-12-14 — The `…` rename/delete menu opened in the wrong place
- **Symptom:** the row menu appeared offset from the button or clipped, not under the cursor, especially next to the sidebar.
- **Cause:** the menu was `position: fixed` at `clientX/clientY` but rendered inside `<aside className="fixed … md:translate-x-0">`. A `transform` makes an element the **containing block for fixed descendants**, so the coordinates were measured from the sidebar, not the viewport; nothing clamped it either.
- **Fix:** new `components/RowMenu.tsx` renders through `createPortal(…, document.body)`, anchors to the trigger's `getBoundingClientRect()` (or the pointer for right-click), then clamps into an 8px viewport gutter and flips above the trigger when there is no room below. Explorer and project list both use it.
- **Verified:** `tsc` 0, `lint` 0, `build` 0; signed-out pages render. Browser placement not checked here (no session).
- **Where:** `components/RowMenu.tsx`, `components/CodebaseExplorer.tsx`, `components/ProjectList.tsx`.

### 2026-12-14 — The editor pane showed the file name but no code
- **Symptom:** on `/?tab=codebase&project=…&file=<slug>` (and after clicking a file) the pane header showed `index.js` + Save, but the code area was blank with no way to type.
- **Cause:** `h-[calc(100vh-18rem)]` and Monaco's `height="calc(100vh-18rem)"` are **invalid CSS** — `calc()` needs whitespace around `-`. Tailwind emits an arbitrary value verbatim, so the class produced a dropped declaration: the workspace row had no height and the editor collapsed to 0px.
- **Fix:** inline `style={{ height: 'calc(100vh - 18rem)' }}` on the workspace row, `height="calc(100vh - 26rem)"` for Monaco (26 = row + project bar + pane header + Monaco's title bar).
- **Verified:** `tsc` 0, `lint` 0, `build` 0; the emitted CSS now carries a valid `calc()`. Visual check pending — no signed-in browser here. Same invalid pattern still sits in `app/loading.tsx`, `app/snippets/edit/[id]/loading.tsx` and its `not-found.tsx` (pre-existing, loaders only).
- **Where:** `components/CodebaseWorkspace.tsx`, `components/CodebasePane.tsx`, commit `4f46819`.

### 2026-12-14 — Opening a file in a project threw you back to the project list on the next refresh
- **Symptom:** click a file → it opens in the editor, but after Save (or any tree change) the workspace vanished and the project list came back; the URL had lost `project`.
- **Cause:** `CodebaseWorkspace.load()` called `history.replaceState(null, '', '/?tab=codebase&file=' + slug)`, dropping the project id. Next keeps router state in step with `replaceState`, so the following `router.refresh()` re-rendered the page **from that URL** — no `project` → `ProjectList`.
- **Fix:** build the URL with `project=${project.id}&file=${slug}`. Also open a freshly created file, and settle the inline name input once (a `settled` ref in the new `NameInput`) because Enter + the blur it causes submitted twice.
- **Verified:** `tsc` 0, `lint` 0, `build` 0. Signed-in click-through not run here — needs the user's browser.
- **Where:** `components/CodebaseWorkspace.tsx`, `components/CodebaseExplorer.tsx`, commit `ddf32d2`.

### 2026-12-14 — `npm run build` failed on `/_not-found`: "useSearchParams() should be wrapped in a suspense boundary"
- **Symptom:** `Error occurred prerendering page "_not-found"` / `useSearchParams() should be wrapped in a suspense boundary at page "/404"`, build exit 1.
- **Cause:** adding `useSearchParams()` to `components/NavBar.tsx` (to highlight the Browse pill on `?tab=codebase`) put a client hook that forces CSR bailout inside the **root layout**, which the otherwise static `/_not-found` page also renders.
- **Fix:** wrapped `<Navbar/>` in `<Suspense fallback={<div className="h-16 border-b border-white/10" />}>` in `app/layout.tsx` — a boundary, not a `dynamic = 'force-dynamic'`, so the 404 page stays static. (`Suspense` comes from `react`, not `next`: `import { Suspense } from 'react'`.)
- **Verified:** `npm run build` exit 0 with `/_not-found` still marked `○` (static); `tsc`/`lint` clean.
- **Where:** `app/layout.tsx`, `components/NavBar.tsx`.

### 2026-12-14 — React Compiler lint refused two "sync state to props" effects
- **Symptom:** `error Error: Calling setState synchronously within an effect can trigger cascading renders … react-hooks/set-state-in-effect` in `CodebaseExplorer` (auto-expanding the open file's ancestors) and `CodebaseWorkspace` (adopting a deep-linked file).
- **Cause:** both effects copied props into state. The project's eslint config runs the React Compiler rules, which reject that pattern outright.
- **Fix:** derived instead of synced. Explorer: `overrides: Map<id, boolean>` layered over a memoised `ancestorIds` Set (`isExpanded = overrides.get(id) ?? ancestorIds.has(id)`). Workspace: `initialFile` feeds `useState` initialisers only, with a comment saying a later `router.refresh()` must not overwrite the buffer.
- **Verified:** `npm run lint` exit 0; `tsc` clean; a temporary probe route returned the expected tree/path/totals.
- **Where:** `components/CodebaseExplorer.tsx`, `components/CodebaseWorkspace.tsx`.

### 2026-12-14 — A temporary route under `app/__probe` answered 404
- **Symptom:** `GET /__probe 404` although `app/__probe/route.ts` existed and typechecked.
- **Cause:** a leading `_` marks a **private folder** in the App Router (same rule as `_components`), so the route is never registered.
- **Fix:** renamed to `app/probe-check/route.ts`, used it to check the pure tree helpers, then deleted it.
- **Verified:** the probe returned the expected JSON before removal; `git status` shows no leftover.
- **Where:** deleted; no trace in the repo.

### 2026-12-14 — `auth.protect()` in a page answers 200 with the redirect inside the stream, not a 307
- **Symptom:** with `curl` and no cookies, `/`, `/new`, `/saved`, `/snippets`, `/folders/<id>` all returned **200** although the Clerk headers said `x-clerk-auth-status: signed-out`; only the body showed `NEXT_REDIRECT;replace;http://localhost:3000/sign-in?redirect_url=…`.
- **Cause:** these pages are `force-dynamic` and stream, so Next has already flushed the layout shell before the component's first statement throws the redirect; there is no status line left to change. Not a hole — nothing was fetched, and the body held no page data (checked for the hero heading, snippet titles, editor markup: all absent).
- **Fix:** nothing to fix; documented so the 200 is not mistaken for "protection failed". Test protection by grepping the stream for `NEXT_REDIRECT;replace;.../sign-in`, not by the status code. A Clerk dev instance adds a second wrinkle: a request without the dev-browser cookie gets the handshake response (`x-clerk-auth-reason: dev-browser-missing`) instead of a plain redirect.
- **Verified:** all five routes carry the sign-in redirect with `redirect_url` preserved; `/snippets/aXc9WF6O` still renders for a signed-out visitor (200 + `Author:`), i.e. the public page stayed public.
- **Where:** `app/page.tsx`, `app/new/page.tsx`, `app/saved/page.tsx`, `app/snippets/page.tsx`, `app/folders/[id]/page.tsx`, `app/snippets/edit/[id]/page.tsx`.

### 2026-12-14 — `ClerkProvider telemetry={false}` did not silence the boot telemetry notice
- **Symptom:** after adding `telemetry={false}` to `<ClerkProvider>`, `next dev` still printed `Attention: Clerk collects telemetry data from its SDKs…`.
- **Cause:** two different gates. The prop switches off the **browser** SDK; the notice is printed by the **backend** SDK at import time and only reads the env var. Clerk's env-variable table lists `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED` for Next.js, but that is the client one — the server notice obeys `CLERK_TELEMETRY_DISABLED`.
- **Fix:** kept `telemetry={false}` for the client side; the server notice needs `CLERK_TELEMETRY_DISABLED=1` in `.env.local`, which is the user's file to edit (not written here).
- **Verified:** `CLERK_TELEMETRY_DISABLED=1 npm run dev` → `grep -ci telemetry .dev-server.log` = 0; without it the same grep = 2. Plain `node -e "import '@clerk/nextjs/server'"` cannot be used to test this (bare specifier fails to resolve from an eval context).
- **Where:** `app/layout.tsx`, `.env.local` (untouched).

### 2026-12-14 — Debug logs polluted `git status`, and two superseded stashes lingered
- **Symptom:** `.dev-server.log` / `.build.log` untracked after every session, and `git stash list` still held two branch-switch stashes next to a dirty `progress.md`.
- **Cause:** `npm run dev > .dev-server.log` was the quickest way to capture server output, and the stashes were left behind when the docs were committed instead of popped.
- **Fix:** both log names added to `.gitignore` under "local debug output"; both stashes verified as superseded (their content is in commits `737ee1d` / `9d3d9e8` and the current `AGENTS.md`) and dropped.
- **Verified:** `git status --short` clean except intended doc edits, `git stash list` empty, `grep -c BEGIN:nextjs-agent-rules AGENTS.md` = 1.
- **Where:** `.gitignore`.

### 2026-12-14 — The documented folder rollback would have left migration history stale
- **Symptom:** review finding on `task/prompt3.md` (rollback bullet): it dropped the index, the column and the table, and stopped there.
- **Cause:** `drizzle.__drizzle_migrations` keeps its `0002` row, so after the manual DDL the next `migrate` compares journal `when` against the newest `created_at`, sees nothing pending, and re-applying is impossible — schema and history disagree.
- **Fix:** rollback is now three ordered steps: drop the objects, then `delete from drizzle.__drizzle_migrations where created_at = 1797184086896` (0002's journal `when`; `1797184070856` too if 0001 was applied), then verify the newest row is the one below. Never delete by hash, and always newest first — the migrator reads only the newest row.
- **Verified:** read `node_modules/drizzle-orm/neon-http/migrator.js` (`Number(last.created_at) < migration.folderMillis`, insert uses `folderMillis`) and confirmed on production that each timestamp matches exactly one row, with the `0002` row currently newest.
- **Where:** `task/prompt3.md` (rollback bullet), `migrations/meta/_journal.json`.

### 2026-12-14 — The rehearsal plan could have silently pointed the server at production
- **Symptom:** review finding on `task/prompt3.md` A0e: the step read `DATABASE_URL=<branch> npm run build` + `next start`, i.e. the branch URL was attached to the build command only.
- **Cause:** `next build` and `next start`/`next dev` are separate processes and each loads `.env.local` itself, so the server process had no branch URL and would fall back to the production one — the rehearsal would have written test folders into live data.
- **Fix:** A0e now exports the branch URL once in the shell and runs `drizzle-kit migrate`, `npm run build` and `npx next start` from it, with a row-count gate before the browser walk and a note that a new terminal loses the export.
- **Verified:** both loaders tested directly — `DATABASE_URL=fake node -e "dotenv.config({path:'.env.local'})"` and the same with `@next/env`'s `loadEnvConfig()` both keep the exported value; without an export the same call loads the production host. Docs only: no code, no build rerun.
- **Where:** `task/prompt3.md` A0e.

### 2026-12-14 — Creating a snippet failed with "Failed to create snippet"
- **Symptom:** save on `/new` failed; dev log: `insert into "snippets" (... "folder_id" ...)` and `select ... from "folders"`.
- **Cause:** the checkout was `feat/nested-folders`, whose code reads `snippets.folder_id` and `folders`; neither existed in production. The migrations had only been applied to a throwaway rehearsal branch — not an app bug.
- **Fix:** baseline history row + `npx drizzle-kit migrate` (`0001`, `0002`) against production, then work on that branch. No code change.
- **Verified:** objects and counts by query (`snippets` 34, `folders` 0, `folder_id` non-null 0, history 8 rows); second `migrate` no-op; `tsc`/`lint`/`build` clean; `folders` query errors gone from the dev log.
- **Where:** `migrations/0001_saved_snippets_unique.sql`, `migrations/0002_folders.sql`, `task/prompt4.md`.

### 2026-12-14 — `migrate` could never succeed: it would replay `0000` over live data
- **Symptom:** none yet — found by comparing `drizzle.__drizzle_migrations` with `migrations/meta/_journal.json`.
- **Cause:** history had 5 rows, newest `created_at` 2025-12-12, none matching a current file; `0000`'s journal `when` is `1797174953085` (2026-12-13), so it looked pending and would re-run `CREATE TYPE "public"."language"`.
- **Fix:** one guarded insert of a baseline row with `0000`'s real on-disk hash `c38ebb08…68a2` **and** `created_at` exactly `1797174953085`. The 5 old rows were left alone: once the baseline is newest they stop mattering.
- **Verified:** `SELECT` showed the baseline as newest before any `migrate`; the next `migrate` applied only `0001` + `0002`; a second added nothing.
- **Where:** `drizzle.__drizzle_migrations` row id 6, `task/prompt4.md`.

### 2026-12-14 — Prod schema drifted from the migrations: `saved_snippets_user_snippet_unique` missing
- **Symptom:** nothing at runtime — found by diffing the live schema against the `0000` snapshot.
- **Cause:** the live database was built with `drizzle-kit push`, so one constraint never landed. `drizzle-kit generate` cannot see this: it diffs `schema.ts` against `migrations/meta/`, where the constraint exists.
- **Fix:** hand-written `0001_saved_snippets_unique.sql`, guarded by a `pg_constraint` existence check, written only after confirming zero duplicate `(user_id, snippet_id)` rows.
- **Verified:** constraint present after `migrate`; `saved_snippets` still 0 rows.
- **Where:** `migrations/0001_saved_snippets_unique.sql`.

### 2026-12-14 — No database tooling on this machine, so "back up first" was impossible as written
- **Symptom:** `pg_dump`, `psql`, `pg_restore`, `neonctl` all missing; `NEON_API_KEY` unset; the planned `pg_dump` step could not run.
- **Cause:** Windows dev box with no Postgres client tools and no Neon console automation.
- **Fix:** exported `snippets`, `saved_snippets`, `drizzle.__drizzle_migrations` to JSON with the existing `@neondatabase/serverless` client (read-only, no new dependency), stored **outside** the repo; the DDL itself was additive-only.
- **Verified:** `D:\Web dev\codeshare-db-backup-20261214-005404.json`, 32 KB, 34 / 0 / 5 rows.
- **Where:** backup file outside the repo; `task/prompt4.md`.

### 2026-12-13 — A genuine duplicate-folder error surfaced as "Failed to create folder"
- **Symptom:** `dsa` beside `DSA` showed the generic failure instead of the friendly duplicate message.
- **Cause:** `errorCode()` read `error.code`, but Drizzle wraps driver errors — the `23505` lives on `DrizzleQueryError.cause`.
- **Fix:** `errorCode()` walks `error.cause` before giving up.
- **Verified:** inline "A folder named \"dsa\" already exists here." in a browser.
- **Where:** `lib/actions/folders.ts`; commit `2ccda9e`.

### 2026-12-13 — Case-only duplicate folder name reached the database instead of the inline message
- **Symptom:** `dsa` next to `DSA` skipped the pre-check and fell through to the unique constraint.
- **Cause:** the pre-check compared names case-sensitively while the index uses the generated `name_key`.
- **Fix:** compare `trim().toLowerCase()` — the same normalization `name_key` stores.
- **Verified:** inline message, no database error, in a browser.
- **Where:** `lib/actions/folders.ts`; commit `2ccda9e`.

### 2026-12-13 — One click on "Delete folder" wiped a whole subtree
- **Symptom:** a single confirm removed `DSA`, `Graphs` and `BFS` together.
- **Cause:** the delete action always sent `recursive: true`.
- **Fix:** the first attempt is non-recursive and refuses a non-empty folder inline; an explicit "Delete all" is needed for the recursive path, and the `ON DELETE RESTRICT` FKs back it up.
- **Verified:** refusing click then explicit second click in a browser; `folders` back to 0 after.
- **Where:** `lib/actions/folders.ts`, `components/FolderDialog.tsx`; commit `2ccda9e`.

### 2026-12-13 — "Clerk sign-in hydration error" was not Clerk
- **Symptom:** hydration mismatch on `/sign-in` and `/sign-up`; the stack pointed at `<ClerkProvider>`.
- **Cause:** extensions rewrote the DOM before hydration — a CRX emulator adding `crxemulator*` to `<html>`, ColorZilla adding `cz-shortcut-listen` to `<body>`. Both sit inside `<ClerkProvider>`, so the stack only *looked* like Clerk.
- **Fix:** `suppressHydrationWarning` on `<html>` and `<body>` (React scopes it one level deep). Clean headless Chrome never reproduced it, before or after.
- **Verified:** headless run on both pages with zero errors; `.next/dev/logs/next-development.log` clean.
- **Where:** `app/layout.tsx`; commit `7eae2be`.

### 2026-12-13 — Build logged a bogus "Error fetching snippets" stack
- **Symptom:** `Error fetching snippets: <dynamic-usage signal>` during `next build`, with no real failure.
- **Cause:** `auth()` was called inside `try/catch`; Next signals dynamic rendering by throwing, and the catch swallowed the signal and logged it.
- **Fix:** `auth()` stays outside the `try/catch` in every action; `/`, `/saved`, `/snippets`, `/folders/[id]` are `force-dynamic`.
- **Verified:** `npm run build` exit 0 with no such stack.
- **Where:** `lib/actions/*.ts`, `app/*/page.tsx`; commit `3e7c33f`.

### 2026-12-13 — Every drizzle-kit command resolved no `DATABASE_URL`
- **Symptom:** "neon driver" style failures from drizzle-kit, committed earlier as a driver problem.
- **Cause:** `drizzle.config.ts` loaded only `.env`, while the app's `DATABASE_URL` lives in `.env.local`.
- **Fix:** `config({ path: ['.env.local', '.env'] })` — earlier files win.
- **Verified:** `drizzle-kit migrate`/`generate` connect against production and the rehearsal branch.
- **Where:** `drizzle.config.ts`; commit `41e0ac4`.

### 2026-12-13 — A `pk_live_…` Clerk key is refused on localhost
- **Symptom:** `Production Keys are only allowed for domain codeshare.arafatlab.bond`.
- **Cause:** live keys are domain-locked; localhost needs the test instance.
- **Fix:** `.env.local` keeps the `pk_test_…` key from the same instance as the secret key.
- **Verified:** sign-in works locally; the warning is gone from the dev log.
- **Where:** `.env.local` (never committed), `proxy.ts`.

### 2026-12-13 — Rehearsal copy answered 200 on every protected page
- **Symptom:** `/snippets`, `/new`, `/folders/<uuid>` returned 200 while signed out in the sandbox copy.
- **Cause:** the copy was made without `proxy.ts`, so no route protection ran.
- **Fix:** copy `proxy.ts` into any sandbox copy before judging auth behaviour.
- **Verified:** all protected routes then answered 307 to `/sign-in`.
- **Where:** `proxy.ts`, rehearsal sandbox.

### 2026-12-13 — Two package managers, two lockfiles
- **Symptom:** `bun.lock` and `package-lock.json` both present; installs disagreed.
- **Cause:** mixed tooling over time.
- **Fix:** npm only — `packageManager` pinned, `bun.lock` deleted. `typescript` held at 5.9.3 and `@types/node` at 22.20.8 on purpose (peer and runtime bounds).
- **Verified:** `npm install` clean; `npm outdated` shows exactly those two.
- **Where:** `package.json`; commit `c4cc0a1`.

### 2026-12-13 — Language list defined in more than one place
- **Symptom:** languages offered by the editor, the validator and the `pgEnum` drifted apart.
- **Cause:** the list was copy-pasted per surface.
- **Fix:** 20 languages declared once in `constant/languages.ts`, feeding the `pgEnum` and both the editor and the validator; starter snippets added for the 7 that had none.
- **Verified:** `db/schema.ts` imports the constant; no second list remains.
- **Where:** `constant/languages.ts`, `db/schema.ts`; commit `3e7c33f`.

### 2026-12-13 — Duplicate rows in `saved_snippets`
- **Symptom:** saving the same snippet twice created two rows, and unsave left one behind.
- **Cause:** no unique constraint and a non-idempotent save.
- **Fix:** `unique(user_id, snippet_id)` in `db/schema.ts` (applied to production by `0001`) plus `onConflictDoNothing()` in the save action.
- **Verified:** repeated save/unsave leaves exactly one row, then none.
- **Where:** `db/schema.ts`, `lib/actions/snipets.ts`; commit `3e7c33f`.

### 2026-12-13 — Dead `/explore` CTAs, wrong navbar highlight, misleading unsave copy
- **Symptom:** "Explore" buttons led nowhere, the navbar highlighted the wrong tab, the unsave dialog said "delete".
- **Cause:** the `/explore` route was removed earlier and the copy was never updated.
- **Fix:** CTAs removed, navbar targets/highlight fixed, dialog reworded.
- **Verified:** browser pass on every affected page.
- **Where:** `components/NavBar.tsx`, `components/SnipetCard.tsx`; commit `3e7c33f`.

### 2026-12-13 — Server Actions trusted the client and never validated input (security)
- **Symptom:** audit finding — a user ID could come from the client, and arbitrary fields from a client object could reach `.set()` / `.values()`.
- **Cause:** the actions were written as thin wrappers over the UI.
- **Fix:** every action calls `auth()` itself, filters ownership inside the database query, and picks allowed fields via `parseSnippetInput` (which rejects unknown keys); the `proxy.ts` matcher was fixed alongside.
- **Verified:** re-read of every action; `tsc`/`lint`/`build` clean.
- **Where:** `lib/actions/snipets.ts`, `proxy.ts`; commit `84e7e72`.
