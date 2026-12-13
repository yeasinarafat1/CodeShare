# Progress

## Current status

Plan `task/prompt1.md` written and **waiting for approval**. No project code has been changed.

Scope, in order: (A) security hardening as its own commit, (B) bug fixes, (C) dependency upgrades
one group at a time, (D) README correction, then the required report (version table, code changes,
verification output). Your 23 rules are listed verbatim at the top of the plan.

## Next step

Wait for "approve prompt1". On approval: create branch `fix/security-hardening`, set the plan
status to `approved`, execute Phase A, commit, then continue phase by phase.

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

- (today) Task 1 plan created and refined through 20 user rules. Read all of `app/`, `components/`,
  `lib/`, `db/`, `services/`, `constant/`, config files and `README.md`; ran `npx tsc --noEmit` (pass),
  `npm outdated` and `npm view ... peerDependencies engines` twice against the live registry.
  Not verified: lint, build, dev-server behaviour, migration state.
