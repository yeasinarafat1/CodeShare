# Progress

## Current status

**Task 3 done — the folder migrations are applied to the production database.** Branch
`feat/nested-folders` is checked out and the dev server on `:3000` (PID 19216) serves it against
production. Baseline history row (id 6, `c38ebb08…68a2`, `created_at 1797174953085`) inserted, then
`npx drizzle-kit migrate` applied `0001_saved_snippets_unique` + `0002_folders`. `snippets` stayed
**34**, `saved_snippets` **0**, `folders` 0, `folder_id` non-null 0, history 8 rows. `tsc` exit 0,
`lint` clean, `build` exit 0 with `/folders/[id]`. Pre-write data export (no `pg_dump`/`neonctl` here):
`D:\Web dev\codeshare-db-backup-20261214-005404.json`, outside the repo.

**New: `ISSUES.md`** is now the running log of real problems and their fixes (5 open, 17 resolved,
backfilled from this whole project up to today). `AGENTS.md` gained **Rule 3**, which makes maintaining it
mandatory during a session, and the session-start line now reads `progress.md` → `ISSUES.md` → newest
`task/` file.

**Task 4 done — the `createRouteMatcher` deprecation warning is gone.** Branch `fix/clerk-resource-auth`
(off `feat/nested-folders`). `proxy.ts` is now a bare `clerkMiddleware()`; the session check moved onto the
six pages that used to rely on the matcher, as `await auth.protect()` before any fetch. `telemetry={false}`
added to `<ClerkProvider>` — it does **not** silence the boot notice, `CLERK_TELEMETRY_DISABLED=1` does
(`ISSUES.md`). Dev server running on `:3000`, log `.dev-server.log`. `tsc` 0, `lint` 0, `build` 0, all
routes dynamic.

**A 200 is not a failure here:** a protected page streams the layout shell and then puts the sign-in
redirect inside the RSC body, so `curl` sees 200 with `NEXT_REDIRECT;replace;…/sign-in?redirect_url=…`.
Grep for that, not the status code.

**Task 5 done — Home has the two tabs, and the folder pages are gone.** Branch `feat/home-tabs` (off
`fix/clerk-resource-auth`), four commits, not pushed. `/?tab=snippets` lists unfiled + saved snippets;
`/?tab=codebase` is the tree + Monaco (inline new file/folder, inline rename, right-click/`…` menu, counted
subtree delete, Save + Ctrl/Cmd+S, unsaved guard, mobile drawer). `/snippets` and `/folders/<id>` are now
`permanentRedirect` stubs; `LibraryList` is deleted. `tsc` 0, `lint` 0, `build` 0.

**One gate before deploying:** `migrations/0003_sticky_glorian.sql` (`ALTER TYPE language ADD VALUE
'plaintext'`) is generated but **not applied** — any file with an unknown extension fails until it is.
Applying it needs its own approval.

**Task 7 done — Codebase opens on the project list.** Branch `feat/projects` (off `feat/home-tabs`), not
pushed. `/?tab=codebase` lists one card per project (a root folder: counts, rename, **delete after typing
the project name**, New project tile); `?project=<uuid>` opens the VS Code layout scoped to that project,
where a file may now sit at the project root. No schema change. `tsc` 0, `lint` 0, `build` 0, tree helpers
proved with a throwaway node script (15/15), signed-out URLs still redirect to sign-in. Sharing note added to
the project list, the workspace header and `README.md` (anyone with a file's link can view it).

**Two bugs fixed after the first signed-in tries** (both on `feat/projects`, dev server restarted on `:3000`):
`ddf32d2` — opening a file dropped `project` from the URL, so the next refresh kicked the user back to the
project list; `replaceState` now keeps `project`, a new file opens straight away, the inline name submits
once. `4f46819` — `calc(100vh-18rem)` (Tailwind arbitrary value *and* Monaco `height`) is invalid CSS, so the
workspace row lost its height and Monaco collapsed to 0 px: the file name showed, no code. Now an inline
style with real spaces and `calc(100vh - 26rem)` for the editor.

**Still open:** `0003` (`plaintext`) has **not** been applied — the enum still has 20 values, so a file with
an unknown extension (e.g. `notes.txt`) still fails. Needs "approve migrate 0003".

**Task 8 done — row menu fixed, bigger canvas, 14 more languages — and the migrations are applied.**
Branch `fix/codebase-ux` (off `feat/projects`), not pushed. `RowMenu` is a portal with viewport clamping;
project view is a compact bar + full-width workspace sized by `--ws-top` / `--ws-chrome`; double-click on a
tree row starts rename; `lua, dart, scala, r, perl, clojure, elixir, fsharp, xml, scss, less, powershell,
dockerfile, graphql` added (with `.mdx` → markdown). `tsc` 0, `lint` 0, `build` 0, language mapping 27/27
via a throwaway node script.

**`0003` + `0004` are now applied to the production database** (user approved `migrate` on 2026-12-14):
`npx drizzle-kit migrate` ran twice — the second run applied nothing. Enum `language` has **35** values
(20 + `plaintext` + the 14 new ones), `drizzle.__drizzle_migrations` has 10 rows (newest `1797362730170` =
0004), and data is intact (40 snippets, 3 folders, 0 saved). Creating `.txt` / `.lua` / `Dockerfile` files
should work now.

**Task 9 done — language icons, universal search, folder sharing.** Branch `feat/share-and-search` (off
`fix/codebase-ux`), not pushed. `LanguageIcon` shows the svgrepo SVGs (monogram fallback for c/dart/r/elixir/
plaintext) in tree rows, root files and snippet cards; `searchSnippets`/`searchFolders` behind `/?q=` with the
header `SearchBox`; `folders.share_token` + `createFolderShare`/`getFolderShare`/`revokeFolderShare`, a public
`/share/[token]` list (names only, `noindex`), Share/Revoke in the folder `…` menu, Share on files, and a
Share button in the project bar. `tsc` 0, `lint` 0, `build` 0.

**`0005` is applied** (user ran `migrate` on 2026-12-14): `folders.share_token varchar(64)` nullable +
`folders_share_token_unique`, 11 rows in `drizzle.__drizzle_migrations` (newest `1797364661690`), data
intact (41 snippets, 3 folders, 0 shared). Folder sharing and `/share/<token>` are live.

**Task 10 done — `/share/<token>` is a read-only VS Code view.** Branch `feat/shared-vscode-view` (off
`feat/share-and-search`), not pushed, no schema change. `resolveShareToken`/`readSharedFile` in
`lib/sharedFolder.ts`, one public action `readSharedFile(token, slug)` in `lib/actions/share.ts`, new
`SharedTree` + `SharedWorkspace` (read-only Monaco, no Save/Ctrl+S/menus, none of the write components
imported), share page renders the viewer and server-reads `?file=`, wording now says a link lets anyone read
the files. `tsc` 0, `lint` 0, `build` 0; verified signed-out with a temp token: names render, no code until a
file is opened, out-of-subtree `?file=` ignored, clearing the token gives the 404 boundary (that temp token
replaced the earlier manual test link — tell the user to press Share again).

## Next step

0. **Signed-in walk of Task 10**: press Share on a project, open the link signed-out, expand folders, click a
file, confirm Monaco is read-only and there is no Save / `…` menu, then Revoke.
1. **Signed-in walk of Task 9**: icons in the tree, Share a file (copies `/snippets/<slug>`), Share a folder
then open the copied `/share/<token>`, Revoke, and `/?q=` search (all migrations are applied now).
1. **Signed-in walk of Task 8**: the `…` / right-click menu near the bottom and right edges, double-click
rename, the taller editor, and a new file in one of the new languages (e.g. `main.lua`, `Dockerfile`, `notes.txt`).
1. **Signed-in walk of Task 7** (no credentials here): project cards, open a project, New project / rename /
typed delete, file at the project root, Back to projects with unsaved edits, `?file=` from another project
ignored. Then the Task 5 walk and `migrate` for `0003` (`plaintext`).
2. **Signed-in walk of Task 5** (no credentials here): create folder → nested folder → new `index.ts` → edit →
Ctrl+S → reload; rename a file so its extension changes; delete a folder and check the counts match what
vanished; open the drawer at ~390px; trigger the unsaved-changes prompt. Then decide on
`migrate` for `0003` (`plaintext`).
1. **Signed-in walk of Task 4 was not done** (no credentials here): click through create, edit, save/unsave,
move, delete and the folder UI, then push `fix/clerk-resource-auth` (not pushed) and decide whether to add
`CLERK_TELEMETRY_DISABLED=1` to `.env.local` to drop the last Clerk banner.
2. **Open the PR — one click left.** Both branches are pushed: `origin/feat/nested-folders` at `061a988`,
   `origin/fix/security-hardening` at `f2f9f1a`. `gh` is not installed and neither `GITHUB_TOKEN` nor
   `GH_TOKEN` is set, so the PR body is saved in `task/pr-description.md` and the compare page was opened
   in the browser — create it from `main...feat/nested-folders` (or use the stacked pair). Install `gh`
   if PRs should be created from here in future.
3. **User verification of the folder UI** is the last untested thing: signed in, create a snippet,
   `DSA / Graphs`, nest a third level, move in and out, old shared `/snippets/<slug>` signed out.
4. Housekeeping: untracked `.dev-server.log` / `.build.log` (see `ISSUES.md` O5), two stashes to drop,
   and merge + deploy after review.

## Session history (task 3, kept for the record)

**Switched back to `fix/security-hardening`** (commit `7820e20` on `feat/nested-folders` holds the doc
changes; `progress.md` copied over as an uncommitted doc edit). `grep -rn folder` over `app lib services
db components` = **0 hits**, schema matches the live DB, dev server restarted on `:3000` (PID 7640,
log `.dev-server.log`) — creating snippets works there again. `feat/nested-folders` still needs the
production `migrate` before it can be used.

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

### 2026-12-14 — Task 10: read-only VS Code view for shared folders
`/share/<token>` now renders `SharedTree` + `SharedWorkspace` (read-only tree + `EditorWrapper readOnly`,
same `--ws-top`/`--ws-chrome` frame and drawer), code per file via the token-scoped action `readSharedFile`
(`lib/actions/share.ts` → `lib/sharedFolder.ts`), `?file=` deep links, wording updated in README/UI. Verified:
tsc/lint/build 0, grep proves no write component/action is imported, signed-out curl checks with a temporary
token (names only on the tree, code with `?file=`, outside slug ignored, cleared token 404s). Not verified:
real browser interaction.

### 2026-12-14 — Task 9: icons, universal search, share links
`LanguageIcon` (public/asset/icon SVGs + monogram fallback) wired into explorer, pane files and `SnipetCard`;
`searchSnippets`/`searchFolders` + `SearchBox` + `?q=` results view; `folders.share_token` (+ migration 0005,
not applied), share actions, `lib/sharedFolder.ts` public read, `app/share/[token]` page, `ShareButton`, menu
Share/Revoke entries. Verified: tsc/lint/build 0, signed-out `?q` redirects and `/share/*` 404 body. Not
verified: signed-in flows; `0005` not applied.

### 2026-12-14 — Task 8: RowMenu portal, bigger canvas, 14 languages
`components/RowMenu.tsx` (portal + clamp/flip) replaces the inline fixed menus in the explorer and project
list; double-click on a folder/file row renames inline; project view got a compact bar, full width and CSS
variables `--ws-top`/`--ws-chrome` for the row and Monaco heights; `SUPPORTED_LANGUAGES` + starters + extension
and filename maps extended (Dockerfile by name, `.mdx` → markdown), `EditorWrapper` maps bash → shell and
dockerfile. Verified: tsc/lint/build 0, 27/27 language cases via a throwaway node script, signed-out URLs
redirect. Not verified: signed-in browser; `0004` (and `0003`) not applied.

### 2026-12-14 — Task 7: Projects (Codebase = project list → workspace)
A project is a root folder (no migration). `lib/codebase.ts`: `projectTree()`/`listProjects()`/`projectOfFile()`
replace `buildTree`; `app/page.tsx` gates `?project=` (UUID) and `?file=` (must belong to that project);
`components/ProjectList.tsx` is new; workspace/explorer are scoped to the project and allow files at its root;
delete asks for the typed project name; sharing note in UI + README. Verified: tsc/lint/build, throwaway node
script (15/15 assertions, deleted), signed-out redirects. Not verified: signed-in walk.

### 2026-12-14 — Task 5: Home tabs (Snippets / Codebase)
Home split into two tabs with the tree + Monaco codebase; new slim `listSnippetTree()` (no `code`), per-folder
case-insensitive file names, extension→language with a new `plaintext` value, `deleteFolderWithFiles()` for the
whole subtree, `/snippets` + `/folders/<id>` replaced by redirects, `LibraryList` deleted, `NavBar` Browse →
`/?tab=codebase`. Verified: `tsc`/`lint`/`build` 0, signed-out redirects, tree helpers through a temporary
probe (deleted), public snippet view intact. Not verified: signed-in UI walk; `0003` migration not applied.

### 2026-12-14 — Task 4: resource-based Clerk auth
Replaced the deprecated `createRouteMatcher` in `proxy.ts` with `await auth.protect()` on the six protected
pages (`/`, `/new`, `/saved`, `/snippets`, `/folders/[id]`, `/snippets/edit/[id]`); `/snippets/<slug>` stays
public by design. `telemetry={false}` on `<ClerkProvider>`. Noted in `ISSUES.md` that such a page answers
200 with an in-stream redirect (not 307) and that only `CLERK_TELEMETRY_DISABLED=1` silences the boot
notice. Verified: boot log has no deprecation line, signed-out curl gets the sign-in redirect on all six,
public shared snippet still renders, `tsc`/`lint`/`build` all exit 0. Not verified: signed-in UI walk.

- (today) **Review fix 2 — `task/prompt3.md` rollback bullet**: the documented rollback dropped objects but
  left the `0002` row in `drizzle.__drizzle_migrations`, so the next `migrate` would see nothing pending.
  It is now three ordered steps — drop objects, delete the history row by `created_at = 1797184086896`
  (plus `1797184070856` if `0001` ran), verify the newest row — with the reason (the migrator compares
  journal `when` against the newest row only). Verified against `neon-http/migrator.js` and by querying
  production: each timestamp matches exactly one row. Docs only.
- (today) **Review fix — `task/prompt3.md` A0e**: the rehearsal step attached the branch `DATABASE_URL` to
  `npm run build` only, so the separate `next start`/`next dev` process would have loaded `.env.local`
  and written into production. A0e now exports the URL once and runs `drizzle-kit migrate` → `build` →
  `start` from that shell, with a row-count gate before the browser walk. Verified empirically: both
  `@next/env`'s `loadEnvConfig()` and dotenv keep an exported value and load the production host when it
  is absent. Docs only, no code or database change, so no build was rerun. Logged in `ISSUES.md`.
- (today) **Issues log + AGENTS.md rule**: created `ISSUES.md` (open: `turbopack.root` warning, npm audit,
  `createRouteMatcher` deprecation, depth cap not browser-verified, dirty tree; resolved: 17 entries
  backfilled from `progress.md`, `task/` and `git log` — snippet-create failure, stale migration history,
  prod schema drift, missing DB tooling, `DrizzleQueryError.cause`, case-only folder duplicates,
  recursive delete, hydration warning, `auth()` in try/catch, `.env.local` in drizzle config, live Clerk
  key on localhost, missing `proxy.ts` in the sandbox, two lockfiles, duplicated language list, duplicate
  saved rows, dead CTAs, unvalidated Server Actions). Added `AGENTS.md` Rule 3 (five-line entry format,
  write it in-session, docs never need a plan) and `ISSUES.md` to the session-start reads. Docs only —
  no code, no database, so no build was rerun.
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
