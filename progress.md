# Progress

## Current status

**Task 11 done — CodeRabbit findings on PR #3 fixed (24 of 25; F20 skipped).** Branch
`feat/shared-vscode-view`, no schema change, no new dependency. Every finding was verified against the
code first; F20 (atomic sibling-name uniqueness) is skipped because it needs a DB unique constraint and a
migration (separate approval). Fixes: repeated-query normalization + failure states with retry, the
`SearchBox` → `CodebaseWorkspace` unsaved guard via `lib/navigation.ts`, folder↔file name clashes both
ways, safe save/load with try/catch/finally, code-only saves, read-only editor while loading, keyed share
status, `…` double-click, re-armed name input, menu remeasure, URL→input sync, one-char search, atomic
share token, `updateSnippet` check only on real changes, LIKE escaping, prompt copy returns false,
own-property language lookups, shared-folder DB errors rethrown. `tsc` 0, `lint` 0, `build` 0,
helper script 14/14, signed-out curl smoke ok. Details: `task/prompt11.md`.

**PR #3 is open: https://github.com/yeasinarafat1/CodeShare/pull/3** — base `main` ←
`feat/shared-vscode-view`, mergeable clean. `feat/nested-folders` was merged to `main` as PR #2, so this
PR carries only the work above it. All migrations (`0003`–`0005`) are applied to the live database
(enum `language` = 35 values).

**Verified for the branch:** tsc/lint/build, signed-out curl checks (redirects, public `/snippets/<slug>`,
share tree names only until a file is opened, out-of-subtree `?file=` ignored, cleared token → 404
boundary). **Not verified:** the signed-in browser walk of Tasks 5, 7, 8, 9, 10, 11. Dev server on
`:3000`, logs `.dev-server.log` / `.build.log` (untracked).

## Next step

1. **Signed-in browser walk** of PR #3: (a) Codebase → open a project → new folder → new file, edit, Ctrl+S,
   reload; rename by double-click, folder delete; (b) `…` menu near edges and in the 390px drawer;
   (c) `/?q=` search (1 char, 2+ chars, tab click, and with an unsaved buffer); (d) Share a project, open
   the link signed-out, confirm read-only Monaco, then Revoke; (e) Task 11 interactions: folder named like a
   sibling file is rejected, editor read-only while a file loads, search dialog when dirty.
2. Then decide whether to merge PR #3 and deploy, and whether F20 gets its own plan + migration.
3. Housekeeping: untracked `.dev-server.log` / `.build.log`, two old stashes.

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
- 35 languages are defined once, in `constant/languages.ts`, and feed both the `pgEnum` in
  `db/schema.ts` and the editor/validator. Do not re-declare the list anywhere else.
- `auth()` must stay **outside** the `try/catch` in server actions: Next uses its dynamic-usage signal,
  and catching it makes the build log a bogus "Error fetching snippets" stack.
  `/`, `/saved`, `/snippets` are `force-dynamic` for the same reason.
- `createSnippet`/`updateSnippet` share `parseSnippetInput`, which rejects unknown keys — a client
  object can never reach `.values()`/`.set()`.
- npm is the only package manager (`packageManager` pinned, `bun.lock` deleted). Do not add one back.
- `npm install` prints advisories from transitive deps; not triaged on purpose.
- Auth is resource-based: `proxy.ts` is a bare `clerkMiddleware()` and each protected page calls
  `await auth.protect()` itself. Public routes: `/sign-in`, `/sign-up`, `/snippets/<slug>`, `/share/<token>`.
- Dev-server browser errors are appended to `.next/dev/logs/next-development.log` with a component
  stack — that is how the extension-caused hydration mismatch was identified. Check it before
  believing any "it's the framework" report. `shots/` holds uncommitted verification screenshots.
- `.env.local` must keep the **test** Clerk key for localhost; a `pk_live_…` key is rejected with
  "Production Keys are only allowed for domain codeshare.arafatlab.bond".

## Done

### 2026-12-14 — Task 11: CodeRabbit review fixes on PR #3
24 of 25 PR review comments fixed (F20 atomic uniqueness skipped — needs a migration). New
`lib/navigation.ts` guard so search cannot drop a dirty buffer; `app/page.tsx` param normalization +
load-error states with retry; `CodebaseWorkspace/Pane/Explorer` save/load hardening, read-only while
loading, code-only saves, keyed share status, re-armed name input, dblclick/expand fixes; `ShareButton` and
`SharedWorkspace` rejection + generation guards; `folders.ts` sibling-file clash + atomic share token;
`snipets.ts` changed-only name check + fixed LIKE escaping; own-property language lookups; shared-folder DB
errors rethrown. Verified: tsc/lint/build 0, helper script 14/14, signed-out curl smoke.
`coderabbit` CLI not installed.

### 2026-12-14 — PR #3 opened (whole task stack)
Branch `feat/shared-vscode-view` pushed; PR created through the GitHub API with the credential Git Credential
Manager stores for `git push` (`git credential fill` with an explicit username; no `gh`, no env token).
Base `main` ← `feat/shared-vscode-view`, 33 commits, 83 files, mergeable clean. `main` had moved: PR #2
merged `feat/nested-folders` (`b3fb0f2`), so local `main` was fast-forwarded and the PR body describes only
the work above it. PR body lives in `task/pr-description.md`.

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
