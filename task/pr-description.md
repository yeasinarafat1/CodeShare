# Pull request

Base `main` ← head `feat/nested-folders`. Compare page (opens with the form prefilled):

https://github.com/yeasinarafat1/CodeShare/compare/main...feat/nested-folders?expand=1

Prefer stacked review? Then push `fix/security-hardening` first:

- PR 1: `main` ← `fix/security-hardening` — https://github.com/yeasinarafat1/CodeShare/compare/main...fix/security-hardening?expand=1
- PR 2: `fix/security-hardening` ← `feat/nested-folders` — https://github.com/yeasinarafat1/CodeShare/compare/fix/security-hardening...feat/nested-folders?expand=1

---

## Title

`feat: nested snippet folders, plus the security/dependency hardening underneath`

## Body

### Summary

Three stacked pieces of work, 15 commits:

1. **Security + bug hardening** (`84e7e72`, `3e7c33f`) — every Server Action now calls `auth()` itself,
   filters ownership inside the database query, and validates input through `parseSnippetInput` (unknown
   keys rejected). No user ID ever comes from the client. Also: dead `/explore` CTAs removed, navbar
   highlight fixed, unsave wording corrected, one language list in `constant/languages.ts`, duplicate
   `saved_snippets` rows made impossible, `auth()` kept outside `try/catch` so `next build` stops logging
   a bogus dynamic-usage stack.
2. **Dependency + docs pass** (`c4cc0a1` … `f60284c`) — Next 16.5.1, React 19.3.1, `@clerk/nextjs` 7.15.0,
   `lucide-react` 1.91.0, `eslint` 10.17.0, `dotenv` 18.0.10 (this is what made `drizzle.config.ts` read
   `.env.local` at all). npm as the only package manager. README corrected against the code.
   `typescript` stays 5.9.3 and `@types/node` stays 22.20.8 deliberately (peer and runtime bounds).
3. **Nested folders** (`5a66080`, `2ccda9e`) — new `folders` table + `snippets.folder_id`, composite
   `(…, user_id)` foreign keys `ON DELETE RESTRICT` so the database itself blocks cross-user filing and
   deleting a non-empty folder; names unique per parent ignoring case via a generated `name_key`;
   `/snippets` becomes "My Library", new `/folders/[id]` with recursive-CTE breadcrumbs, depth cap 10,
   move picker, two-step delete. Public shared reads stay folder-free (`PublicSnippet`).
4. **Docs** (`737ee1d`) — new `ISSUES.md` (running log of real problems and fixes), `AGENTS.md` Rule 3
   that keeps it current, and `task/` plans/results.

### Verification

- `npx tsc --noEmit` exit 0 · `npm run lint` 0 problems · `npm run build` exit 0, route table includes
  `/folders/[id]`.
- Migrations rehearsed on a throwaway Neon branch first, then applied to **production**: baseline
  `0000` history row (hash `c38ebb08…68a2`, `created_at 1797174953085`), then
  `0001_saved_snippets_unique` + `0002_folders`. `snippets` stayed at 34 rows, `saved_snippets` at 0;
  a second `migrate` was a no-op. Both migrations are additive only — no `DROP`, no type change.
- Browser walk on the branch: 3-level tree, breadcrumbs, case-only duplicate refused inline, move in/out,
  rename, non-empty delete refused then confirmed, snippet survives as Unfiled.
- Signed-out: old `/snippets/<slug>` links still render and their HTML contains no folder data;
  protected routes redirect to `/sign-in`.

### Deploy notes

- The database migrations are **already applied to production**; a deploy of this branch therefore needs
  no migration step. Rolling the app back to `main` is safe — that code simply ignores `folder_id`.
- No new environment variables.

### Known follow-ups (tracked in `ISSUES.md`)

`turbopack.root` warning from a stray `package-lock.json` outside the repo, 18 `npm audit` advisories
(1 critical, untriaged on purpose), Clerk's `createRouteMatcher` deprecation in `proxy.ts`, and the folder
depth cap being verified by reading code rather than clicking to it.
