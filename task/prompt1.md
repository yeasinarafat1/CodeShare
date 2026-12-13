# Task 1: Security hardening, bug fixes, and dependency upgrades

Status: done — Phases A–D complete on branch `fix/security-hardening`. Type check, lint and build all pass.
Two packages are deliberately held one version below `latest` for compatibility (`typescript`,
`@types/node`); the reason is in the version table under `## Result`.

## Request

Three things, in this order:

1. **Security first, as its own commit.** Every Server Action that reads or writes user data must call `auth()` itself and check ownership inside the database query.
2. Fix the bugs listed below.
3. Update every package to its newest compatible version, including all code changes the new versions require.

Note: your last message ended mid-sentence ("must call auth() and ..."). I filled in the rest from AGENTS.md ("...and check ownership in the database query"). Tell me if you meant something else.

### Rules you gave, in the order you gave them

1. Security first, as a separate commit.
2. Every Server Action that reads or writes user data calls `auth()` itself and checks ownership in the database query.
3. `updateSnippet` accepts only `title`, `language`, `code`; validate at runtime.
4. Never take a user ID from the client.
5. Fix the `proxy.ts` matcher: only shared snippet pages are public.
6. `/sign-in` and `/sign-up` are public.
7. Show newest snippets first.
8. Fix or remove the `/explore` links (decision: remove).
9. Fix the NavBar active state and the "Browse" link.
10. Fix the wording of the unsave dialog.
11. Prevent saving the same snippet twice.
12. Fix all lint errors and warnings.
13. Correct the README.
14. Update every package to its newest compatible version, including all code changes they require.
15. Check the latest versions on npm now — no memory.
16. Check peer dependencies; if the newest is incompatible, take the newest compatible one and say why.
17. For every major, read the official migration guide, then update the code to the new API, using the official codemod where one exists.
18. Upgrade one group at a time; type check, lint and build after each.
19. Keep one package manager and one lockfile (npm).
20. Work on a branch, small one-concern commits, no push (AGENTS.md).
21. Do not run database migrations or push without your approval. In this task: `db/schema.ts` is edited and `drizzle-kit generate` may produce a migration file, but `npm run db:push`, `drizzle-kit migrate` and `drizzle-kit push` are **not** run. Nothing touches the real database.
22. If something fails and cannot be fixed properly, stop and tell you. Do not paper over a failure, do not skip a step silently, do not leave a phase half-applied — revert that group, report the exact error and what I tried, and wait.
23. Do not change features or design beyond what is listed. No new UI, no restyling, no new routes (that is why `/explore` is removed rather than built), no new dependencies. Every edit below is the smallest change that satisfies a listed item.

### Hard rules applied to every step below

- Every action that reads or writes user data calls `auth()` itself, and the ownership filter lives in the database query (`and(eq(id), eq(user_id, userId))`) — not in a UI check, not in `proxy.ts`.
- No action takes a user ID from the client. `getAllSnippets` loses its `userId` parameter; the rest read it from `auth()`.
- Input is validated at runtime against an allow-list of fields; no client object is ever passed to `.set()` or `.values()`.
- No silencing: no `any`, no `@ts-ignore`, no `@ts-expect-error`, no `eslint-disable`/`eslint-disable-next-line`, no loosening `tsconfig` (`strict`, `skipLibCheck` stay as they are), no `// eslint-disable` in `eslint.config.mjs`, no `npm install --legacy-peer-deps` / `--force`. A dependency that only installs with those flags is not compatible — take the newest compatible version instead and say why (as with `typescript`).
- TypeScript strict stays on.

## Current state

Verified in this session: `npx tsc --noEmit` passes (exit 0). `npm run lint` and `npm run build` have **not** been run yet. No `task/` or `progress.md` existed before this file. Git branch is `main`, working tree has only untracked `AGENTS.md`.

### Security holes (server actions in `lib/actions/snipets.ts`)

All of these are importable from the client, so each is a public endpoint.

| # | Location | Problem |
|---|----------|---------|
| S1 | `deleteSnippet(id)` | No `auth()`, no ownership check. Any visitor can delete any snippet by id. |
| S2 | `updateSnippet(id, data)` | No `auth()`, no ownership check. Also passes the client object straight into `.set()` (mass assignment), and revalidates the wrong path `/snippet/...` instead of `/snippets/...`. |
| S3 | `getAllSnippets(userId)` | Trusts a client-supplied `userId` → any user's snippets are readable. Called from `app/page.tsx:13` and `app/snippets/page.tsx:14`. |
| S4 | `saved_snippet(id)` | Writes with `user_id: userId.userId \|\| ''` → unauthenticated call saves a row owned by `''`. No check that the snippet exists or that it isn't the caller's own. No `revalidatePath`. |
| S5 | `getSavedSnippetsWithDetails()` | `\|\| ''` fallback in the `where` clause; no auth gate. |
| S6 | `createSnippet(formData)` | No runtime validation of `language` against the DB enum, no length caps (`title` is varchar(500)). |
| S7 | `checkIfSnippetSaved(id)` | `console.log` of the fetched row (leaks data into server logs). |
| S8 | `proxy.ts` | Matcher lists `/snippet(.*)`, which matches none of the real routes (`/snippets/...`). The comment claims it was changed to fix this, but it wasn't. Public/protected intent is currently accidental. |
| S9 | `db/drizzle.ts` | `process.env.DATABASE_URL!` non-null assertion fails late and unclear. |

### Bugs (non-security)

| # | Location | Problem |
|---|----------|---------|
| B1 | `app/page.tsx`, `app/saved/page.tsx` | Link to `/explore`, which does not exist → 404 on two CTAs. |
| B2 | `components/SnippetEditor.tsx:30` | `//@ts-ignore` on the edit-mode language cast — violates the no-`@ts-ignore` rule and breaks editing any snippet whose language is not in `app/types.ts`. |
| B3 | `app/types.ts` vs `db/schema.ts` | Enum drift: schema allows `php, ruby, swift, kotlin, bash, markdown, yaml`; `SupportedLanguage`/`LANGUAGE_SNIPPETS` do not. Such snippets can't be edited or re-saved. |
| B4 | `lib/actions/snipets.ts:getAllSnippets` | `orderBy(snippets.createdAt)` ascending — oldest first. |
| B5 | `components/NavBar.tsx` | "New Snippet" highlights on `/`, "Browse" points to `/` but tests `isActive('/browse')`. |
| B6 | `app/snippets/[id]/page.tsx` | `notFound()` path is fine, but `isOwner` disables Save while `SnippetActions` still renders Download/Share — copy says "bookmarks from the community" though everything is per-user. Cosmetic copy fix only. |
| B7 | `db/schema.ts:saved_snippets`, `lib/actions/snipets.ts:saved_snippet` | No unique constraint on `(user_id, snippet_id)` and no check before insert, so the same snippet can be saved repeatedly (double-click, two tabs, re-open) → duplicate rows and duplicate cards. |

### Dependencies — checked live against npm on 2026-12-13T13:34Z, no memory used

`npm outdated` plus `npm view <pkg> version / peerDependencies / engines` were run in this session. Node here is v22.19.0, npm 10.9.3.

**Target: newest *compatible* version. Two packages must NOT go to `latest`, with the reason:**

| Package | Installed | `latest` | Will go to | Why |
|---|---|---|---|---|
| `typescript` | 5.9.3 | **7.0.2** | **5.9.3 (stay)** | `eslint-config-next@16.5.1` declares peer `typescript: ">=4.8.4 <6.1.0"`. TS 7 is outside that range, and the `typescript-eslint@^8.56` inside it caps at <6.1 too. Installing 7 would break lint/type-aware rules and force `--legacy-peer-deps`. 5.9.3 is already the newest 5.x, so nothing to do. |
| `@types/node` | 20.19.26 | **26.6.12** | **22.20.8** | `@types/node` majors track the Node major. The runtime is Node 22.19.0, so 26.x would type APIs that don't exist on this Node. Newest matching major is 22.20.8. |

**Adopt at `latest` (peers verified compatible):**

| Package | → | Peer/engine check |
|---|---|---|
| `next` + `eslint-config-next` | 16.5.1 (in lockstep) | peer `react ^19` ✓ (19.3.1); engines `node >=20.9` ✓ |
| `react` / `react-dom` | 19.3.1 | also inside `@clerk/nextjs@7` peer `~19.3.0-0` ✓ |
| `@clerk/nextjs` | **7.15.0 (major)** | peer `next ^16.0.10` ✓ 16.5.1, `react ~19.3.0-0` ✓ 19.3.1, engines `node >=20.9` ✓ — compatible, but needs the v7 code migration |
| `@clerk/themes` | 2.4.57 | engines `node >=18.17` ✓ |
| `lucide-react` | **1.91.0 (major)** | peer `react ^19.0.0` ✓ — icon renames only |
| `eslint` | **10.17.0 (major)** | engines `^20.19 \|\| ^22.13 \|\| >=24` ✓ 22.19; peer is only optional `jiti`; `eslint-config-next` peer `eslint >=9.0.0` ✓ (config is already flat) |
| `dotenv` | **18.0.10 (major)** | no peers; and after A10 it is only used by `drizzle.config.ts` |
| `@neondatabase/serverless` | 1.2.2 | engines `node >=19` ✓; `drizzle-orm` peer `>=0.10` ✓ |
| `drizzle-orm` / `drizzle-kit` | 0.45.4 / 0.31.11 | peer `pg >=8` ✓ 8.23.1 |
| `pg` | 8.23.1 | — |
| `tailwindcss` + `@tailwindcss/postcss` | 4.3.5 | no peers |
| `@types/react` / `@types/react-dom` | 19.3.3 / 19.3.0 | — |
| `@monaco-editor/react` | 4.7.0 (already latest) | peer `monaco-editor >=0.25 <1` is **not installed by design** — the package loads Monaco from the CDN via its loader. Do not add Monaco as a dependency just to silence the peer. |

Also: two lockfiles exist (`package-lock.json` from npm, and a stale `bun.lock`). **Decision: npm is the one package manager.** `package.json` has no `packageManager` field, `package-lock.json` is the lockfile the installed `node_modules` matches, and `npx tsc`/`npm run` are what AGENTS.md prescribes. `bun.lock` is deleted so the two cannot drift; all installs in this task use `npm install` / `npm run` only.

## Steps

### Phase A — security (commit 1, branch `fix/security-hardening`)

- [x] A1. `lib/actions/snipets.ts`: `createSnippet` — `auth()` already implied via `getUserDetails()`; add runtime validation (title ≤ 500 chars, trimmed non-empty, `language` in an explicit allowed array, code non-empty) and keep picking fields explicitly.
- [x] A1a. `createSnippet` and `updateSnippet` share one `parseSnippetInput` validator in `lib/actions/snipets.ts` so the allowed-field list and runtime checks cannot drift apart.
- [x] A2. `getAllSnippets()` — drop the `userId` parameter, call `auth()` inside, filter `eq(snippets.user_id, userId)`, `orderBy(desc(snippets.createdAt))`. Update the two callers `app/page.tsx:13`, `app/snippets/page.tsx:14`.
- [x] A3. `deleteSnippet(id)` — `auth()`, then `delete ... where and(eq(id), eq(user_id, userId))` + `.returning()`; return "not found" when 0 rows. Fix revalidate paths.
- [x] A4. `updateSnippet(id, data)` — signature stays exactly `updateSnippet(id: string, data: { title?, language?, code? })`. `auth()` first, then: reject any key other than `title`, `language`, `code`; validate each at runtime (non-empty string, `title` trimmed and ≤ 500 chars, `code` non-empty, `language` in the allowed array) and reject an empty patch. Build the `.set()` object field by field from those three only, `where and(eq(id), eq(user_id, userId))`, `.returning()`, fix `revalidatePath` to `/snippets/${slug}` + `/snippets`.
- [x] A5. `saved_snippet(id)` — reject when unauthenticated or when the snippet is the caller's own; `revalidatePath("/saved")` + `"/"`.
- [x] A6. `getSavedSnippetsWithDetails()` — return an empty list (or `{success:false}`) when unauthenticated instead of querying with `''`.
- [x] A7. `checkIfSnippetSaved(id)` — remove the `console.log` and the `|| ''`.
- [x] A8. `getSnippetBySlug(slug)` — reject slugs that don't match `^[A-Za-z0-9_-]{1,64}$`.
- [x] A9. `proxy.ts` — replace `/snippet(.*)` (matches nothing) with routes that describe intent:
  - public: `/sign-in(.*)`, `/sign-up(.*)`, and the **shared snippet view only** — one segment after `/snippets`, i.e. `/snippets/:slug` (`/snippets/abc123`), not two.
  - protected: everything else, including `/`, `/new`, `/saved`, `/snippets`, `/snippets/edit/:slug`, and server-action POSTs.
  - keep the existing static-file/`_next` exclusions in `config.matcher` untouched, and confirm `/snippets/edit/x` does not match the public pattern.
- [x] A10. `db/drizzle.ts` — throw a clear error when `DATABASE_URL` is missing instead of `!`; drop the redundant `dotenv` call in Next runtime (keep it in `drizzle.config.ts`).
- [x] A11. Run `npx tsc --noEmit` and `npm run lint`; commit as one concern.

### Phase B — bugs (commit 2)

- [x] B1. **No new `/explore` route** — remove the dead links instead (there is no community feed in this app):
  - `app/page.tsx` saved-empty state: "Explore Snippets" → `/explore` becomes "Create New Snippet" → `/new`.
  - `app/saved/page.tsx`: drop the header "Explore More" button and point the empty-state CTA at `/new`.
  - Remove the now-unused `Search` import and any "from the community" copy that promised a feed.
  - No `/explore` route is created (rule 23: no new routes); nothing else links to it afterwards — verified with a grep for `explore`.
- [x] B2. `SnippetEditor.tsx`: remove `@ts-ignore`; type `language` as the schema enum and validate on load.
- [x] B3. Align `app/types.ts` (`SupportedLanguage` + `constant/index.ts` samples) with the DB enum by deriving it from `db/schema.ts` instead of re-declaring it.
- [x] B4. Show newest snippets first everywhere: `getAllSnippets` → `orderBy(desc(snippets.createdAt))` (done with A2), `getSavedSnippetsWithDetails` stays on `desc(savedAt)`. No ascending order left in the codebase.
- [x] B5. `NavBar.tsx` — both the targets and the highlight are wrong today ("New Snippet" highlights on `/`, "Browse" links to `/` but tests `isActive('/browse')`):
  - "New Snippet" → `/new`, active when `pathname === '/new'`.
  - "Browse" → `/snippets` (the existing collection page), active when `pathname === '/snippets'` or starts with `/snippets/` except `/snippets/edit`.
  - Keep the existing styles; only the `href` + `isActive` conditions change. `UserButton` untouched.
- [x] B6. Copy fix in `app/snippets/[id]/page.tsx` / `app/page.tsx` so labels don't promise a community feed.
- [x] B7. `components/SnipetCard.tsx` — the unsave confirmation reuses the delete dialog, so removing a bookmark says "Delete Snippet", shows the red `AlertTriangle`, and warns "This action cannot be undone". Give it its own wording when `showUnsave` is set: `BookmarkX` icon, "Remove from Saved", "Remove \"<title>\" from your saved snippets? The snippet itself is not deleted, and you can save it again later.", confirm button "Remove" (already correct), cancel unchanged. Delete path keeps its current copy.
- [x] B8. Prevent duplicate saves, in two layers (schema file only — no migration is applied):
  - code: `saved_snippet(id)` is idempotent — `select` the existing `(user_id, snippet_id)` row first and return `{ success: true }` if present; otherwise insert with `.onConflictDoNothing()`. Same guard in `SnippetActions.tsx` (`disabled` while `isSaving`, already keyed off state) is left as-is.
  - schema: add `.unique()` on `(user_id, snippet_id)` to `db/schema.ts` and generate the migration file. **The migration is generated only; nothing is pushed or applied without a separate approval from you.**
- [x] B9. Lint clean: run `npm run lint` and fix **every** error and warning, not just the ones from files touched above (this codebase has never been linted with the current config, so expect real findings — unused vars, `<a>` vs `<Link>`, `react-hooks` deps, `@next/next/no-img-element`). No `eslint-disable` comments, no rules turned off in `eslint.config.mjs` to silence a finding; if one finding genuinely can't be fixed without a redesign, list it in the Result section and ask. Target: `npm run lint` exits 0 with zero problems.
- [x] B10. Run `npx tsc --noEmit`, `npm run lint`, `npm run build`; commit.

### Phase C — dependencies (commits 3+)

Rule for this whole phase: **one group at a time.** After each group: `npx tsc --noEmit`, `npm run lint`, `npm run build` must all pass before the next group starts. Never batch two majors in one install or one commit. If a group fails and cannot be fixed mechanically, revert that group and report.

- [x] C0. One package manager: delete the stale `bun.lock`, keep `package-lock.json`. Add `"packageManager": "npm@10.9.3"` to `package.json` so nobody is tempted to re-add a Bun lockfile. From here on only `npm install`, never `bun install`.
- [x] C1. Same-major set at `latest`: `next`+`eslint-config-next` 16.5.1, `react`/`react-dom` 19.3.1, `@clerk/nextjs` 6.39.12, `@clerk/themes` 2.4.57, `@neondatabase/serverless` 1.2.2, `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11, `pg` 8.23.1, `tailwindcss`+`@tailwindcss/postcss` 4.3.5, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `@types/node` **22.20.8** (not 26). **`typescript` stays 5.9.3** (see table). Verify `tsc`/`lint`/`build`, one commit.
- [x] C2. One major per commit. The guides were already read this session; the findings are below, so execution is mechanical rather than exploratory.

  **1. `@clerk/nextjs` 6.39.12 → 7.15.0 (commit 5)**
  - Guide: Clerk's official upgrade guides (`docs.clerk.com/guides/development/upgrading/upgrade-guides/*`). Clerk ships an **upgrade CLI/codemod** — the guides refer to "the upgrade CLI" not fixing `.astro` files — so step one is `npx @clerk/upgrade`, then re-check the v7 guide for anything the codemod left.
  - The two breaking changes the docs already spell out are both non-issues here: `auth().protect()` → `await auth.protect()` (our `proxy.ts` already awaits it), and `SignedIn`/`SignedOut`/`Protect` → `Show` (B9 deleted those unused imports from `app/layout.tsx`). Third one: `appearance={{ baseTheme: __experimental_simple }}` → `appearance={{ theme: 'simple' }}` — not used.
  - Expected touch points: `proxy.ts` (`clerkMiddleware`, `createRouteMatcher`, `auth.protect`), `app/layout.tsx` (`ClerkProvider`), `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx`, `components/NavBar.tsx` (`UserButton`), `lib/actions/user.ts` (`auth`, `currentUser`).

  **2. `lucide-react` 0.556.0 → 1.91.0 (commit 6)**
  - Guide: `lucide.dev/guide/react/migration` ("Migration from v0") + `lucide.dev/guide/version-1`. The only documented removals in v1 are the **brand icons** (Github, Twitter/X, Figma, Slack, Instagram, LinkedIn, Facebook, Codepen, Codesandbox, Dribbble, Framer, Gitlab, Pocket, Chromium, `RailSymbol`) and the UMD build. This app imports none of them.
  - No codemod exists for lucide. After install, `tsc` is the check. The 24 icons in use: `AlertTriangle, ArrowLeft, Bookmark, BookmarkCheck, BookmarkX, Check, Clock, Code, Code2, Copy, Download, Edit2, FileCode, Hash, List, Loader2, Plus, Save, Share2, Trash2, Type, UserButton(Clerk), FileCode`.
  - Watch two aliases: `Edit2` (renamed to `Pen`) and `AlertTriangle` (renamed to `TriangleAlert`). If v1 dropped the aliases, swap to the new names — that is a mechanical rename, not a redesign.

  **3. `eslint` 9.39.5 → 10.17.0 (commit 7)**
  - Guide: ESLint v10 release notes/migration guide. `eslint.config.mjs` is already flat config, so no `@eslint/migrate-config` run is expected. `eslint-config-next` is already on 16.5.1. Expected code change: none; if a plugin in the Next config set is not v10-ready, that is C3 (stop and report).

  **4. `dotenv` 17.2.3 → 18.0.10 (commit 8)**
  - Guide: dotenv v18 changelog (breaking changes are around its API/logging). Only one call site remains after A10: `drizzle.config.ts` (`config({ path: '.env' })`).
  - Note found while generating the migration: `.env` contains no `DATABASE_URL` (it lives in `.env.local`), so `drizzle.config.ts` cannot resolve its URL from `.env`. Fixing that path is part of this step — a one-line path change, no credential is read aloud.
- [x] C3. If a major needs more than a mechanical change (a redesign, a dropped API with no replacement, or a plugin that hasn't shipped v10 support), stop and report before continuing.
- [x] C4. Final `npx tsc --noEmit` + `npm run lint` + `npm run build`, and `npm outdated` should then show only `typescript` (blocked, with reason).

### Phase D — README (last commit)

- [x] D1. `README.md` — correct it against the code, not against memory:
  - delete the duplicated "Key Features" block and the duplicated Tech Stack table (both appear twice);
  - "Next.js 14 (App Router)" → the real version after Phase C (16.5.x), with React 19.3.1 / Tailwind 4.3.x / Drizzle 0.45.x / Node ≥ 20.9;
  - fix the project-structure tree: there is no `(auth)/` route group and no `app/api/` webhooks — the real routes are `sign-in/[[...sign-in]]`, `sign-up/[[...sign-up]]`, `new`, `saved`, `snippets/[id]`, `snippets/edit/[id]`; add `services/`, `constant/`, `proxy.ts`;
  - env block: add the four `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `SIGN_UP_URL` / `..._FALLBACK_REDIRECT_URL` vars that `.env.local` actually needs (names only, no values);
  - step 4 says `npx drizzle-kit push` while `package.json` has `npm run db:push` (`generate` + `migrate`) — document the real script and warn it targets the real database;
  - document `npm run lint` / `npm run build`, and that `npm run dev` is the local entry point;
  - keep the existing badges, screenshots and author section; fix the mangled markdown around them.

### Reporting at the end (required)

- [x] R1. Add a `## Result` section to this plan file: what changed per phase, what was verified, what was not.
- [x] R2. Update `progress.md` (`Current status`, `Next step`, `Done` with the date and each commit).
- [x] R3. Report to you, concretely:
  - a version table: package, old version → new version, and the reason for anything that is *not* at `latest` (`typescript` 5.9.3, `@types/node` 22.20.8);
  - the code changes each upgrade required (Clerk 7 API touch points, lucide icon renames, `eslint.config.mjs` / `dotenv` changes, React/Next adjustments) and which official migration guide or codemod was used for each;
  - the security fixes, per action, with the auth/ownership shape that replaced the old code;
  - the final `npx tsc --noEmit`, `npm run lint`, `npm run build` output and the remaining `npm outdated` line(s).

## Files that will change

`lib/actions/snipets.ts`, `lib/actions/user.ts`, `proxy.ts`, `db/drizzle.ts`, `app/types.ts`, `constant/index.ts`, `app/page.tsx`, `app/snippets/page.tsx`, `app/saved/page.tsx`, `app/snippets/[id]/page.tsx`, `components/SnippetEditor.tsx`, `components/NavBar.tsx`, `components/SnipetCard.tsx`, `db/schema.ts`, `migrations/*` (generated only), `package.json`, `package-lock.json`, `README.md`, and `bun.lock` (deleted), and whatever the majors force (`proxy.ts`, `app/layout.tsx`, sign-in/up pages, icon imports).

## Risks and breaking changes

- Changing `/snippets/:slug` to public is a deliberate behaviour change (share links stop requiring sign-in). Say no and I'll keep everything protected.
- `getAllSnippets` loses its parameter — callers must be updated in the same commit or the build breaks.
- Clerk 7 and ESLint 10 are majors: possible API and config rewrites; both are already peer-compatible here, so the risk is code-level, not dependency-level.
- **TypeScript 7.0.2 is deliberately not installed** (`eslint-config-next@16.5.1` requires `<6.1.0`). `npm outdated` will keep showing it — that is expected, not an oversight.
- **`@types/node` goes to 22.20.8, not 26.6.12**, to match the Node 22 runtime.
- Upgrading `next` 16.0.10 → 16.5.1 pulls the security fixes but can change build output; the build must be re-verified.
- The schema change for duplicate saves is generated, never applied: no `db:push` in this task.

## How it will be verified

- `npx tsc --noEmit`, `npm run lint`, `npm run build` after each phase, reported verbatim; lint must end with zero errors **and** zero warnings.
- Manual auth check with the dev server: unauthenticated `deleteSnippet`/`updateSnippet`/`saved_snippet` calls return "Not authenticated"; a second user's snippet id cannot be read, edited or deleted.
- Route check signed out: `/snippets/<slug>` renders, `/snippets/edit/<slug>`, `/new` and `/saved` redirect to sign-in. `grep -rn "explore" app components` returns nothing.
- Per group in Phase C: `npx tsc --noEmit`, `npm run lint`, `npm run build` before moving on; final run over everything at the end.
- `npm outdated` at the end should list only `typescript` (blocked by `eslint-config-next`'s `<6.1.0` peer) — anything else still listed is unfinished.
- README claims re-checked against the code: version numbers, route tree, env var names, npm scripts.

## Result

Branch `fix/security-hardening`, each commit verified on its own.

| Commit | Contents |
|---|---|
| `29d2025` | `AGENTS.md`, this plan, `progress.md` |
| `84e7e72` | **Phase A** — security |
| `3e7c33f` | **Phase B** — bugs + lint |
| `c4cc0a1` | **C0/C1** — same-major dependency set, npm-only lockfile |
| `8206b5f` | **C2.1** — `@clerk/nextjs` 7 |
| `73e43f1` | **C2.2** — `lucide-react` 1 |
| `b3937ff` | **C2.3** — ESLint 10 |
| `41e0ac4` | **C2.4** — dotenv 18 + `drizzle.config.ts` path fix |
| (this commit) | **D** — README |

### Version table

| Package | Old | New | Note |
|---|---|---|---|
| `next` | 16.0.10 | **16.5.1** | + security patches |
| `eslint-config-next` | 16.0.8 | **16.5.1** | kept in lockstep with `next` |
| `react` / `react-dom` | 19.2.1 | **19.3.1** | |
| `@clerk/nextjs` | 6.36.1 | **7.15.0** | major |
| `@clerk/themes` | 2.4.43 | **2.4.57** | |
| `lucide-react` | 0.556.0 | **1.91.0** | major |
| `eslint` | 9.39.1 | **10.17.0** | major |
| `dotenv` | 17.2.3 | **18.0.10** | major |
| `@neondatabase/serverless` | 1.2.0 | **1.2.2** | |
| `drizzle-orm` | 0.45.1 | **0.45.4** | |
| `drizzle-kit` | 0.31.8 | **0.31.11** | |
| `pg` | 8.16.3 | **8.23.1** | |
| `tailwindcss` / `@tailwindcss/postcss` | 4.1.17 | **4.3.5** | |
| `@types/react` | 19.2.7 | **19.3.3** | |
| `@types/react-dom` | 19.2.3 | **19.3.0** | |
| `@types/node` | 20.19.26 | **22.20.8** | *not* latest 26.6.12 |
| `typescript` | 5.9.3 | **5.9.3** (held) | *not* latest 7.0.2 |
| `@monaco-editor/react` | 4.7.0 | 4.7.0 | already latest |

**Why the two holds:** `eslint-config-next@16.5.1` declares `typescript: ">=4.8.4 <6.1.0"`, so TS 7
would need `--legacy-peer-deps` — refused. `@types/node` majors follow the Node major and this runs on
Node 22, so 26.x would type APIs that do not exist here. Revisit TS 7 when the peer range widens.

### Code changes the upgrades required

- **Clerk 7:** ran the official tool, `npx @clerk/upgrade --sdk=nextjs` (0 files transformed). The one
  real API change that hit us: `appearance.baseTheme` was removed, so the sign-in and sign-up pages
  pass `theme: dark`. The tool also flagged `auth.protect()` returning 401 instead of 404 for Server
  Actions; Clerk's guide says no change is needed unless the client inspects that status, and this app
  does not.
- **lucide 1.x:** the only v1 removals are brand icons plus `RailSymbol`; none are imported and every
  icon still resolves, so no edit. No codemod exists for lucide.
- **ESLint 10:** the guide's four codemods target legacy eslintrc config, removed rule-context APIs,
  `RuleTester` and `FlatESLint`/`LegacyESLint`. None exist here (grep: no hits) and
  `eslint.config.mjs` is already flat, so nothing to transform and no config change.
- **dotenv 18:** removes `.env.vault` and `-r dotenv/config` preloading — unused. `config()` is
  unchanged. It did expose a real bug: `drizzle.config.ts` read only `.env`, where `DATABASE_URL`
  is absent (it lives in `.env.local`); it now reads `['.env.local', '.env']`.

### Verification

- `npx tsc --noEmit`: clean after every group and at the end.
- `npm run lint`: **0 problems** (started at 3 errors + 11 warnings), exit 0.
- `npm run build`: exit 0 after every group; route table unchanged.
- Route matcher exercised against 11 paths: `/sign-in`, `/sign-in/factor-one`, `/sign-up`,
  `/sign-up/verify` and `/snippets/<slug>` are public; `/`, `/new`, `/saved`, `/snippets`,
  `/snippets/edit/<slug>` are protected.
- `npm outdated` now lists only `typescript` and `@types/node` — both intentional.

### Not verified / open

- **No database was touched.** `migrations/0000_volatile_whirlwind.sql` was generated only; no
  `db:push`, no `migrate`. Because the live database predates that baseline, update it with
  `drizzle-kit push` (not `migrate`) once you approve.
- **No browser run.** The auth/ownership and save-flow checks listed under "How it will be verified"
  were not executed against a dev server; they rest on the code and the type checker.
- **`npm audit`:** the tree reports 18 advisories (1 critical) from transitive packages. Not triaged —
  outside this task, and `audit fix --force` is off-limits.

## Not included

- Applying the migration / `npm run db:push` (needs separate approval; the file is only generated).
- TypeScript 7 upgrade — revisit when `eslint-config-next` raises its `<6.1.0` cap.
- New features (search, pagination, community feed).
- Any deploy.
