# Pull request

Base `main` ← head `feat/shared-vscode-view`. Compare page (opens the form prefilled):

https://github.com/yeasinarafat1/CodeShare/compare/main...feat/shared-vscode-view?expand=1

---

## Title

`feat: Codebase projects — resource-based Clerk auth, VS Code tree + editor, read-only share links, universal search`

## Body

### Summary

Everything built on top of `main` in one branch (50 commits), in the order it was done:

1. **Clerk resource-based auth** — `createRouteMatcher` is gone (deprecated by Clerk). `proxy.ts` is a bare
   `clerkMiddleware()`; each protected page calls `await auth.protect()` itself, Server Actions already call
   `auth()` themselves. `<ClerkProvider telemetry={false}>`.
2. **Home gets two tabs** — `?tab=snippets` (unfiled snippets + saved) and `?tab=codebase`.
3. **Codebase = projects → workspace** — a project is a top-level folder. `/?tab=codebase` lists projects
   (counts, inline rename, **delete after typing the project name**, New project tile);
   `?project=<uuid>` opens a VS Code-style explorer + Monaco editor for that project (`?file=<slug>` opens a
   file). Tree loads without file contents; code is read per file through an owner-scoped action.
4. **Files carry languages from their extension** — 14 new languages (`lua, dart, scala, r, perl, clojure,
   elixir, fsharp, xml, scss, less, powershell, dockerfile, graphql`) plus `plaintext` for unknown
   extensions, `Dockerfile`/`Containerfile` by whole name, `.mdx` → markdown. Language logos in the tree,
   pane and cards (`public/asset/icon`, svgrepo SVGs with brand colours, monogram fallback for c, dart, r,
   elixir, plaintext).
5. **Editing in the Codebase tab** — inline new file/folder, inline rename (also on double-click), right-click
   and `…` menus, per-folder case-insensitive unique names, **folder delete removes the whole subtree** behind
   a counted confirmation, Save + Ctrl/Cmd+S, unsaved-changes guard, mobile drawer.
6. **Sharing** — a file's `…` → Share copies its public `/snippets/<slug>` link. A folder gets a random
   `share_token`; Share copies `/share/<token>`. That page is a **read-only Codebase view** (same tree +
   Monaco, no Save, no menus, no write components imported) — code is read per file through a token-scoped
   action that only answers for slugs inside the shared subtree. Revoke clears the token and the link 404s.
7. **Universal search** — `/?q=…`, debounced box in the home header and project bar: snippets by title or
   code, folders by name, owner-scoped, wildcards escaped.
8. **Routes replaced** — `/snippets` and `/folders/<id>` are `permanentRedirect` stubs to `/?tab=codebase`;
   `LibraryList` deleted. `/snippets/<slug>` (public) and `/snippets/edit/<slug>` are unchanged.

### Migrations (all applied to the database)

| file | what |
|---|---|
| `0003_sticky_glorian.sql` | `ALTER TYPE language ADD VALUE 'plaintext'` |
| `0004_clean_gunslinger.sql` | 14 `ALTER TYPE language ADD VALUE …` |
| `0005_elite_thena.sql` | `folders.share_token varchar(64)` + `folders_share_token_unique` |

`drizzle.__drizzle_migrations` has 11 rows; enum `language` has 35 values.

### Security notes

- Every action calls `auth()` itself, scopes by `user_id` in the query, and validates input (allow-listed
  fields, UUID/slug patterns). No user id is taken from the client.
- `readSharedFile(token, slug)` is the only client-callable public read: token shape validated, subtree
  membership enforced, same "File not found" for a bad token and an out-of-subtree slug. It returns only
  `{ title, language, code }`.
- `/share/<token>` is public, `noindex`, and shows no owner, id or email.

### Verification

- `npx tsc --noEmit`, `npm run lint`, `npm run build` — all pass.
- Signed-out `curl`: `/?tab=…`, `/?q=…`, `/?project=…`, `/snippets`, `/folders/<id>` redirect to sign-in;
  `/snippets/<slug>` still public; `/share/<unknown-token>` renders the 404 boundary (HTTP 200 with the 404
  body — the Navbar `Suspense` flushes the status first, see `ISSUES.md`); with a live token the share page
  shows names only until a file is opened.
- Tree/language helpers checked with throwaway node scripts (15/15 and 27/27 assertions).
- **Not yet verified:** the full signed-in browser walk (create/edit/save/rename/delete, share/revoke,
  search). All migrations are applied, so nothing is blocked.

### Docs

`progress.md`, `ISSUES.md` (10+ real traps with causes and fixes), `task/prompt4.md` … `task/prompt10.md`
(one plan + Result per task), `README.md` (features, security model, sharing & visibility).
