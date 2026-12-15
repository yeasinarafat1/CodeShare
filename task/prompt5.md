# Task 4: Replace `createRouteMatcher` with resource-based auth checks

Status: waiting for approval

## Request

Boot prints:

```
Clerk - DEPRECATION WARNING: "createRouteMatcher" is deprecated and will be removed in the next major release.
Use resource-based auth checks instead. Move auth checks into each page, layout, API route, or Server Function that accesses protected data. Middleware-based auth checks rely on path matching, which can diverge from how Next.js routes requests and leave protected resources reachable.
```

Stop using `createRouteMatcher`, put the session check on each protected resource (`auth.protect()`), and
decide what to do about the second banner line (`Attention: Clerk collects telemetry data from its SDKs
when connected to development instances…`) — it is informational, not an error, and can be silenced.

## Current state (read this session, nothing changed)

- **`proxy.ts`** is the only file using the deprecated API:
  `createRouteMatcher([/^\/sign-in(?:\/.*)?$/, /^\/sign-up(?:\/.*)?$/, /^\/snippets\/[^/]+\/?$/])`, then
  `clerkMiddleware(async (auth, req) => { if (!isPublicRoute(req)) await auth.protect() })`. Its
  `config.matcher` only controls *where clerkMiddleware runs* and stays as is.
- **Every page currently relies on that middleware check** — no page calls `auth.protect()` or `auth()`:
  - protected today only by the matcher: `app/page.tsx`, `app/new/page.tsx`, `app/saved/page.tsx`,
    `app/snippets/page.tsx`, `app/folders/[id]/page.tsx`, `app/snippets/edit/[id]/page.tsx`.
  - deliberately public: `app/snippets/[id]/page.tsx` (shared view; already calls `auth()` and treats a
    missing session as "signed out", lines 52–68), `app/sign-in/[[...sign-in]]/page.tsx`,
    `app/sign-up/[[...sign-up]]/page.tsx`.
- **Server Actions are already resource-based** and need no change: `lib/actions/snipets.ts:149`,
  `lib/actions/folders.ts:44`, `lib/actions/user.ts:24` all call `auth()` themselves; every action calls
  `currentUserId()` and returns `{ success: false }` without a session. There are no Route Handlers and no
  `app/api` directory.
- Versions: `@clerk/nextjs ^7.15.0`, `next ^16.5.1` (so `proxy.ts` is the current file convention; Next
  docs `node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md` confirm `config.matcher`
  is unaffected by what the proxy does).
- Clerk docs, `migrate-from-create-route-matcher` + `protect-content`: `await auth.protect()` in a Server
  Component redirects an unauthenticated request to the sign-in route and returns `{ userId }`; it is the
  documented replacement for the middleware check. Telemetry: `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED=1` or
  `telemetry={false}` on `<ClerkProvider>`.
- Working tree clean, branch `feat/nested-folders`.

## Steps

- [x] 1. `proxy.ts`: delete the `createRouteMatcher` import, the `isPublicRoute` constant and the
      `if (!isPublicRoute(req))` block. Export `clerkMiddleware()` with no handler
      (`export default clerkMiddleware()`), keep `config.matcher` byte-identical.
- [x] 2. Rewrite the comment at the top of `proxy.ts`: it currently lists which paths are public. Replace it
      with one paragraph saying the session check now lives on each protected page (`auth.protect()`), that
      `/snippets/<slug>` is intentionally public, and that `clerkMiddleware()` stays only so Clerk's auth
      state is available.
- [x] 3. Add `import { auth } from '@clerk/nextjs/server'` and `await auth.protect()` as the **first
      statement** of each page component, before any data fetch:
      - [x] `app/page.tsx` (`HomePage`)
      - [x] `app/new/page.tsx` (`NewSnippetPage`, before `searchParams`/`listFolders`)
      - [x] `app/saved/page.tsx` (`SavedSnippetsPage`)
      - [x] `app/snippets/page.tsx` (`SnippetsPage`)
      - [x] `app/folders/[id]/page.tsx` (`FolderPage`)
      - [x] `app/snippets/edit/[id]/page.tsx` (`EditSnippetPage`, before `getSnippetForEdit`)
- [x] 4. `app/snippets/[id]/page.tsx`: no `protect()` call — add a one-line comment above the existing
      `const { userId } = await auth()` explaining that this page is public on purpose and the session is
      only used to decide owner/save state.
- [x] 5. `app/folders/[id]/generateMetadata`: leave as is (`getFolderById` is ownership-scoped, so it
      returns `Folder not found` without a session); add a short comment saying the metadata path leaks
      nothing.
- [x] 6. Telemetry banner — pick one, both are config-only:
      - [x] **A (recommended, no `.env` edit):** `<ClerkProvider telemetry={false}>` in `app/layout.tsx`.
      - [x] **B:** leave it; the notice is informational and only appears in development.
      - [x] **C:** `NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED=1` in `.env.local` — needs the user to add it
            themselves; I would not write to `.env.local`.
- [x] 7. `ISSUES.md`: move **O3** from `Open` to `Resolved` with the real cause and fix; add a new entry
      only if something unexpected turns up.
- [x] 8. `progress.md`: update `Current status` / `Next step` / `Done` for this task.
- [x] 9. Branch: create `fix/clerk-resource-auth` from the current `feat/nested-folders` and commit in two
      concerns — (a) proxy + pages, (b) the telemetry choice if taken. Do not push.

## Files that will change

- `proxy.ts` — matcher logic removed, `config` unchanged.
- `app/page.tsx`, `app/new/page.tsx`, `app/saved/page.tsx`, `app/snippets/page.tsx`,
  `app/folders/[id]/page.tsx`, `app/snippets/edit/[id]/page.tsx` — `auth.protect()` + import + comment.
- `app/snippets/[id]/page.tsx`, `app/folders/[id]/page.tsx` (`generateMetadata`) — comments only.
- `app/layout.tsx` — only if telemetry option A is chosen.
- `ISSUES.md`, `progress.md`, `task/prompt5.md`.

No page, route or component is created, moved or renamed. No schema, action or dependency change.

## Risks and breaking changes

- **New pages default to public.** Until now the middleware was a safety net: anything not in the public
  list required a session. After this, a future page is public unless it calls `auth.protect()`. The
  alternative (move the six pages into an `app/(protected)/` route group with a layout that calls
  `auth.protect()`) keeps the safety net but moves six files and all their import paths — bigger diff,
  offered as a follow-up option, not done here.
- **Server Action endpoints are unaffected**: they were never protected by the matcher (a POST to an
  action is a page request, and the actions check `auth()` themselves). Nothing loses its check.
- **Redirect timing shifts by one render**: previously the middleware redirected before the page ran; now
  the page component starts and `auth.protect()` redirects on its first line. `app/folders/[id]/loading.tsx`
  and `app/snippets/edit/[id]/loading.tsx` may flash for a frame on an unauthenticated request; no data is
  fetched first.
- **`generateMetadata` of a protected page can still run before the redirect** — harmless (scoped queries,
  generic titles), and noted rather than fixed.
- `auth.protect()` on a page also returns 404 for a signed-in-but-unauthorized user; we pass no role or
  permission, so no behaviour change there.

## How it will be verified

1. `npx tsc --noEmit`, `npm run lint`, `npm run build` — all three reported.
2. `grep -rn createRouteMatcher app lib services components proxy.ts` → 0 hits.
3. Fresh `npm run dev`, first boot log: the `createRouteMatcher` deprecation line is gone.
4. Browser, signed out: `/`, `/new`, `/saved`, `/snippets`, `/folders/<id>`, `/snippets/edit/<slug>` all
   redirect to `/sign-in`; `/snippets/<slug>` still renders the shared snippet; no console errors.
5. Browser, signed in: home lists snippets, library + a folder render, create, edit, save, unsave, move and
   delete still work (the actions were untouched, this is a regression check).
6. In the DB, confirm no write happened during the signed-out walk (row counts unchanged).

## Not included

- Route-group refactor (`app/(protected)/layout.tsx`) — proposed above as a follow-up.
- Role/permission authorization (`auth.protect({ role })`, `has()`), org support.
- Any `.env.local` edit.
- Removing `clerkMiddleware()` — it still has to run for Clerk to work.
- Merging the pending `feat/nested-folders` / `fix/security-hardening` branches or opening the PR.

## Result

Status: done. Branch `fix/clerk-resource-auth` (off `feat/nested-folders`), two code commits + docs.

**What changed**

- `proxy.ts`: `createRouteMatcher` and the path list are gone; it is now `export default clerkMiddleware()`
  with `config.matcher` untouched (still the only place Clerk's middleware can run). The header comment
  names the six pages that call `auth.protect()` and the three public surfaces.
- `await auth.protect()` as the first statement of: `app/page.tsx`, `app/new/page.tsx`,
  `app/saved/page.tsx`, `app/snippets/page.tsx`, `app/folders/[id]/page.tsx`,
  `app/snippets/edit/[id]/page.tsx` — before any `searchParams`/DB call.
- `app/snippets/[id]/page.tsx`: comment only — public by design, `auth()` is read for owner/saved state.
- `app/folders/[id]/page.tsx` `generateMetadata`: comment only (scoped lookup, generic title).
- `app/layout.tsx`: `<ClerkProvider telemetry={false}>` (plan option A).
- Server Actions untouched: they already call `auth()` themselves.

**Verified**

- `npx tsc --noEmit` exit 0, `npm run lint` exit 0, `npm run build` exit 0 — every app route is `ƒ`
  (dynamic); no protected page is prerendered.
- `grep -rn createRouteMatcher app lib services components proxy.ts` → 0 hits.
- Fresh `npm run dev` (port 3000 restarted twice): the `createRouteMatcher` deprecation warning is gone
  (`grep -c` = 0). The remaining boot line is the telemetry notice — the `ClerkProvider` prop does not
  silence it; `CLERK_TELEMETRY_DISABLED=1` does (tested: 0 matches, vs 2 without). `.env.local` was not
  edited.
- Signed out by `curl` (no cookies): `/`, `/new`, `/saved`, `/snippets`, `/folders/abc` each carry
  `NEXT_REDIRECT;replace;http://localhost:3000/sign-in?redirect_url=…` **in the streamed body** with status
  200 (Next flushes the shell before the redirect — see `ISSUES.md`), and none of them contains page data.
  `/snippets/aXc9WF6O` still renders for a signed-out visitor (`Author:` present, 200) — the public page
  stayed public.

**Not verified**

- The signed-in walk (create / edit / save / unsave / move / delete, folder UI): no credentials in this
  session, so it needs the user's browser. The actions were not touched, so this is a regression check only.
- `ClerkProvider` prop typing was accepted by `tsc` but has no runtime proof of its own: the observable
  notice is the server-side one.

**One trap to know about** — a protected page answers **200**, not 307, and the redirect lives inside the
RSC stream. Test protection by grepping for the sign-in redirect, not by status code.
