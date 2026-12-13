# Progress

## Current status

Executing on branch `fix/security-hardening`. **Phase A (security, `84e7e72`) and Phase B (bugs,
`3e7c33f`) are done.** Both verified: `npx tsc --noEmit` clean, `npm run lint` 0 problems,
`npm run build` exit 0. Currently in Phase C (dependency upgrades), group C1.

Scope, in order: (A) security hardening as its own commit, (B) bug fixes, (C) dependency upgrades
one group at a time, (D) README correction, then the required report (version table, code changes,
verification output). Your 23 rules are listed verbatim at the top of the plan.

## Next step

**Paused, waiting for your go-ahead.** C0/C1 are installed and verified but not committed (the working
tree holds `package.json`, `package-lock.json`, deleted `bun.lock`). Next when you approve: commit C1,
then C2 majors one package per commit (Clerk 7 with its upgrade CLI, lucide 1.x, ESLint 10, dotenv 18),
then Phase D (README), then the final report and version table.

## Important context

- Session start had no `progress.md` and no `task/` directory; both now exist. Last real work in git
  was "fixed neon driver issues" (`8499217`) on `main`.
- `npx tsc --noEmit` passes as of this session. `npm run lint` and `npm run build` have **never** been
  run in this session — expect real lint findings (there is at least one `@ts-ignore` in
  `components/SnippetEditor.tsx`).
- Security holes (details in `task/prompt1.md`): `deleteSnippet`/`updateSnippet` have no `auth()` or
  ownership check; `getAllSnippets` trusts a client-supplied `userId`; `saved_snippet` and
  `getSavedSnippetsWithDetails` fall back to `user_id = ''`; `createSnippet` has no runtime validation;
  `proxy.ts` matcher `/snippet(.*)` matches no real route (routes are `/snippets/...`).
- `/explore` is linked twice but does not exist. Decision: remove the links, do not build a feed.
- Duplicate saves are possible: no unique `(user_id, snippet_id)`, no pre-insert check.
  Plan generates the migration but never applies it (that needs separate approval).
- Enum drift: `db/schema.ts` allows 20 languages, `app/types.ts` only 14.
- Dependency facts, checked live on npm (2026-12-13T13:34Z), Node v22.19.0 / npm 10.9.3:
  - `typescript` stays **5.9.3** — `eslint-config-next@16.5.1` peer is `>=4.8.4 <6.1.0`, so `latest`
    (7.0.2) is incompatible and must not be forced.
  - `@types/node` goes to **22.20.8**, not `latest` 26.6.12, to match the Node 22 runtime.
  - Compatible at `latest`: next 16.5.1, react/react-dom 19.3.1, @clerk/nextjs 7.15.0,
    @clerk/themes 2.4.57, lucide-react 1.91.0, eslint 10.17.0, dotenv 18.0.10, drizzle-orm 0.45.4,
    drizzle-kit 0.31.11, pg 8.23.1, tailwindcss 4.3.5, @neondatabase/serverless 1.2.2.
    `@monaco-editor/react` is already latest (its `monaco-editor` peer is intentionally absent — CDN loader).
  - Two lockfiles existed; decision is npm only, `bun.lock` gets deleted.
- Env files hold Clerk + `DATABASE_URL`; names only were inspected, never values.

## Done

- (today) **Task 1 / Phase B — bugs** (`3e7c33f`): removed the two `/explore` CTAs (they 404'd) and
the community-feed copy; NavBar `href`/active state fixed (`/new` and `/snippets`); unsave dialog has
its own wording instead of "Delete … cannot be undone"; one language list in `constant/languages.ts`
now feeds the `pgEnum`, the editor and the server validator (fixes enum drift for the 7 missing
languages); `saved_snippets` unique `(user_id, snippet_id)` generated in `migrations/0000_*.sql`
(**never applied**) and `saved_snippet` is idempotent; `auth()` moved outside `try/catch` with
`force-dynamic` on session pages, so the build no longer swallows `DYNAMIC_SERVER_USAGE`; lint went
from 3 errors + 11 warnings to **0 problems**. Verified: tsc, lint, build all clean.

- (today) **Task 1 / Phase A — security** (`84e7e72`, branch `fix/security-hardening`): every snippet
  action now calls `auth()` itself and filters `and(eq(id), eq(user_id, userId))` in the query;
  `getAllSnippets` lost its client `userId` param; no more `''` owner fallback; shared
  `parseSnippetInput` validator (allow-lists title/language/code, caps title 500); `proxy.ts` public
  routes are now only sign-in, sign-up and `/snippets/<single-segment>`; `db/drizzle.ts` throws early
  on a missing `DATABASE_URL` and no longer uses dotenv (Next loads `.env.local`, which is where the
  `DATABASE_URL` actually lives — the old dotenv read `.env` and found nothing).
  Verified: `npx tsc --noEmit` passes. Lint still shows the 3 pre-existing errors (`@ts-ignore`,
  two unescaped quotes) that Phase B removes.

- (today) Task 1 plan created and refined through 20 user rules. Read all of `app/`, `components/`,
  `lib/`, `db/`, `services/`, `constant/`, config files and `README.md`; ran `npx tsc --noEmit` (pass),
  `npm outdated` and `npm view ... peerDependencies engines` twice against the live registry.
  Not verified: lint, build, dev-server behaviour, migration state.
