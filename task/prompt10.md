# Task 10: The shared-folder link is a read-only VS Code view

Status: waiting for approval

## Request

A `/share/<token>` link should look like the Codebase workspace — the VS Code-style tree on the left, Monaco
on the right — with one difference: **every kind of modification is blocked**. The visitor can read the
folder's files but cannot create, rename, delete, share, move, save or type.

## Current state

- `app/share/[token]/page.tsx` (public, no auth, `robots: noindex`): calls `getSharedFolder(token)` from
  `lib/sharedFolder.ts` (not a `"use server"` module — a plain server read, so nothing there is client
  callable) and renders a plain nested list of names; files link out to `/snippets/<slug>`. No code is shown.
- `SharedFolder` from `lib/sharedFolder.ts`: `{ name, folders: SharedFolder[], files: { title, slug, language }[] }`
  — names, public slugs and language only; ids/owner never leave the server. Unknown token or missing
  `share_token` column → `null` → `notFound()`.
- The editable workspace is three files: `components/CodebaseWorkspace.tsx` (buffer, Save, Ctrl+S, unsaved
  guard, drawer), `components/CodebaseExplorer.tsx` (tree **plus** creation, inline rename, `…`/right-click
  menu, delete dialog, share entries), `components/CodebasePane.tsx` (header + `EditorWrapper`). Sizing comes
  from `--ws-top` / `--ws-chrome` on the workspace root; `EditorWrapper` already takes `readOnly`.
- `migrations/0005` (share_token) is applied; no schema change is needed for this task.

## Decisions

- **Reuse the look, not the write machinery.** New `components/SharedWorkspace.tsx` (client) renders a
  read-only tree + `EditorWrapper readOnly` + the same header strip, `--ws-top`/`--ws-chrome` sizing and a
  mobile drawer. The tree is a small new `SharedTree` (expand/collapse, indentation, `LanguageIcon`, selection
  highlight, ancestors of the open file expanded) with **no** `…` button, no `onDoubleClick`, no toolbar, no
  `RowMenu`, no `RowActionsMenu`, no delete dialog — the write paths cannot be reached because they are not
  rendered, not because they are disabled.
- **The shared page never becomes the owner's workspace.** It does not import `CodebaseWorkspace`,
  `CodebaseExplorer`, `CodebasePane` or any write action (`createSnippet`, `updateSnippet`, `deleteSnippet`,
  `createFolder*`, `renameFolder`, `deleteFolder*`, `moveSnippet`, `createFolderShare`, `revokeFolderShare`).
  Checked by grep in verification.
- **Code is fetched per file, behind the token.** Keep `SharedFolder` names-only for the tree. Add
  `lib/actions/share.ts` (`"use server"`) with one read — `readSharedFile(token, slug)`: validates the token
  shape, resolves the folder by token, computes its subtree, and returns `{ title, language, code }` **only
  if that slug is filed in the subtree**; otherwise `{ success: false, error: "File not found" }`. It never
  returns an id, `user_id`, `folder_id` or anything outside the shared folder. The existing public
  `/snippets/<slug>` route is untouched and still the only other public read.
- **Selection is client state**, like the workspace: clicking a file loads it with `readSharedFile`, and
  `?file=<slug>` is kept in sync with `history.replaceState` so a link to one file inside a shared folder
  works and can be bookmarked. A fresh load with `?file=` fetches it server-side in the page and passes it
  as `initialFile`, so the first paint already has code and no layout jump.
- **Read-only means read-only**: `EditorWrapper readOnly` (Monaco shows no caret edits, context menu off is
  already tied to `readOnly`), Ctrl/Cmd+S does nothing (no listener), no Save button, no dirty dot. A short
  toolbar chip replaces the Save/Share buttons: `Shared folder · read-only`.
- **Wording follows the new behaviour**: the sharing note under the project list, the project bar and the
  README change from "anyone with the link can see the names" to "**anyone with the link can read the files
  in this folder**", and the Share dialog/README state that the whole nested subtree is included.
- **Nothing about ownership changes**: a visitor still sees only what the token covers; revoking the token in
  the owner's UI turns the page back into the 404 boundary immediately (both the page read and
  `readSharedFile` resolve the token per request — no cache, `force-dynamic`).
- **No new table, column or migration.**

## Steps

- [x] 1. `lib/actions/share.ts` (new, `"use server"`): `readSharedFile(token: string, slug: string)` →
      `ActionResult<{ title, language, code }>`; token must match `/^[0-9a-f]{32}$/`, slug must match the
      existing slug pattern; ownership comes from the token only. Reuses the subtree logic from
      `lib/sharedFolder.ts` (export a small `sharedSubtree(token)` helper there instead of duplicating it).
- [x] 2. `components/SharedTree.tsx` (new, client): recursive folders → files from `SharedFolder`, chevron
      toggle, indent, `Folder`/`FolderOpen`/`LanguageIcon`, selected row highlighted, ancestors of the
      selected file open by default; **no** menus or write callbacks. Props: `root`, `selectedSlug`,
      `onSelect(slug)`.
- [x] 3. `components/SharedWorkspace.tsx` (new, client): layout copied from `CodebaseWorkspace`'s read-only
      parts — header (folder name, "Shared folder · read-only" chip, mobile hamburger, "This is a read-only
      link" hint), aside + pane, `--ws-top`/`--ws-chrome`, drawer, loading / "pick a file" / "file not found"
      states, `EditorWrapper readOnly height="calc(100vh - var(--ws-top) - var(--ws-chrome))"`. State:
      selected file, code, loading, error; `open(slug)` calls `readSharedFile`; `history.replaceState` with
      `?file=<slug>`; deep-linked initial file comes from the server.
- [x] 4. `app/share/[token]/page.tsx`: keep `noauth` + `notFound()` + metadata; pass
      `root={folder}` to `SharedWorkspace` and, when `?file=` is present and valid, the result of
      `readSharedFile` as `initialFile`; drop the plain nested list. Keep `robots: noindex`.
- [x] 5. Wording: `README.md` sharing section, the muted line in `components/ProjectList.tsx` and the
      project bar in `app/page.tsx` and the `ShareButton` tooltip in `components/ShareButton.tsx` — say
      "anyone with the link can read the files in this folder".
- [x] 6. `progress.md`, `ISSUES.md` only for real problems, `## Result` here. Branch `feat/shared-vscode-view`
      (off `feat/share-and-search`), commits: (a) `readSharedFile` + helper, (b) SharedTree +
      SharedWorkspace + page, (c) wording + docs. No push, no migration.

## Files that will change

New: `lib/actions/share.ts`, `components/SharedTree.tsx`, `components/SharedWorkspace.tsx`.
Changed: `lib/sharedFolder.ts` (export the subtree helper), `app/share/[token]/page.tsx`, `README.md`,
`components/ProjectList.tsx`, `components/ShareButton.tsx`, `app/page.tsx` (one line of text), `progress.md`,
`task/prompt10.md`.
Untouched: schema, migrations, `CodebaseWorkspace`/`CodebaseExplorer`/`CodebasePane`, all existing actions
(`createFolderShare`, `getFolderShare`, `revokeFolderShare`, `searchSnippets`, `searchFolders`, …),
`proxy.ts`, `NavBar`, the owner's pages.

## Risks and breaking changes

- **A shared link now exposes code**, not just names — that is the request, but it is a real widening of
  what a leaked token reveals. Mitigations: the token stays 128-bit random, pages stay `noindex`, the UI and
  README say so plainly, and Revoke still kills it instantly.
- **`readSharedFile` is a public endpoint** (every server action is): it is guarded by the token and by
  subtree membership, returns only `{ title, language, code }`, and errors the same way for an unknown
  token and a file outside the subtree ("File not found") so it cannot be used to probe slugs. Rate limiting
  is out of scope.
- **Monaco on a public page**: `/share/[token]` loads the same bundled editor as the workspace, so the route
  is heavier; it is still a dynamic server route and the editor is `ssr: false`, same as everywhere else.
- **Two viewers could drift**: the read-only tree is intentionally a separate small component instead of a
  flag on `CodebaseExplorer`. If the explorer's look changes later, this one must be updated by hand — noted
  so it is a conscious choice.
- **Deep link to a file outside the folder** (`/share/<token>?file=<other-slug>`) must not load: the page
  ignores a `readSharedFile` failure and shows the "no file selected" state.

## How it will be verified

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`; `/share/[token]` stays `ƒ` (dynamic).
2. `grep` over `components/SharedWorkspace.tsx`, `components/SharedTree.tsx`, `app/share/[token]/page.tsx`
   for `CodebaseWorkspace|CodebaseExplorer|createSnippet|updateSnippet|deleteSnippet|createFolder|renameFolder|deleteFolder|moveSnippet|revokeFolderShare` → **0 hits**.
3. Signed out (`curl`): `/share/<random 32-hex>` renders **the 404 boundary** (note: HTTP 200 with the
   404 body — the Navbar `Suspense` quirk already in `ISSUES.md`); with a real token in the DB, the page
   HTML holds the folder name and file names but **no `code`** (code is only in the RSC payload of the open
   file when `?file=` is passed); `/share/<token>?file=<slug-outside>` loads no file.
4. Signed in, browser: the link opens the two-pane view; the tree expands and opens files; the editor has no
   cursor edits, **Save is absent**, Ctrl/Cmd+S does nothing, and there is no `…` menu, toolbar or context
   menu on any row; folder and file rows do nothing on double-click.
5. Revoke the link in the owner's UI → reopening/serving the share URL shows the 404 boundary; the owner's
   workspace is unaffected.
6. Signed-out visitor cannot reach `/` or the owner's project (still redirected to sign-in).

## Not included

- Editing, commenting, downloading or copying (Ctrl+C works because it is the browser, not our feature).
- Per-file permissions, expiry, passwords, view counters, or a "request access" flow.
- Search inside the shared folder, or reusing the owner's universal search.
- Any change to `/snippets/<slug>` (it stays the public single-file page) or to the owner's workspace.
- Pushing branches or touching the pending PR.

## Result

Status: done. Branch `feat/shared-vscode-view` (off `feat/share-and-search`), not pushed. No schema change.

**What changed**

- `lib/sharedFolder.ts`: `resolveShareToken(token)` → `{ userId, folderId, name, subtreeIds }` (token shape,
  revoked, or missing column → `null`); `readSharedFile(token, slug)` returns `{ title, language, code }` only
  when the slug is filed inside the token's subtree; `getSharedFolder` now builds on `resolveShareToken`.
- `lib/actions/share.ts` (new, `"use server"`): the single client-callable read — `readSharedFile(token, slug)`
  → `{ success, data | error: "File not found" }`; same error for a bad token and an out-of-subtree slug.
- `components/SharedTree.tsx` (new, client): recursive folders/files with chevrons, indent, `LanguageIcon`,
  selection highlight and ancestors opened by default; **no** menu, toolbar, rename, delete or share code —
  none of those components are imported.
- `components/SharedWorkspace.tsx` (new, client): header ("Read-only" chip + folder name + mobile hamburger),
  tree aside, pane with path header and `EditorWrapper readOnly`; size from `--ws-top`/`--ws-chrome`; clicking
  a file calls `readSharedFile` and keeps `?file=` in sync via `history.replaceState`. No Save, no dirty state,
  no Ctrl+S listener.
- `app/share/[token]/page.tsx`: renders the viewer instead of the names-only list; server-reads `?file=` for
  the first paint; `noindex` metadata and `notFound()` unchanged.
- Wording: README sharing section, project list note, project bar text and the Share tooltip now say a link
  lets anyone **read the files** in that folder.

**Verified**

- `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0; `/share/[token]` is `ƒ`.
- `grep` for `CodebaseWorkspace|CodebaseExplorer|CodebasePane|createSnippet|updateSnippet|deleteSnippet|
  createFolder|renameFolder|deleteFolder|moveSnippet|revokeFolderShare|createFolderShare` across the three new
  files and the share page → **0 hits**.
- Signed out, against the live dev server with a temporary token on the user's project (then cleared):
  `/share/<token>` renders "Read-only", the folder name, the file names (`hello.ts`, `prompt2.md`) and
  "Pick a file", with no code in the page; `/share/<token>?file=cltaZBU3` renders the file's code
  (`console.log(user)`) and no "Pick a file"; `/share/<token>?file=<unfiled slug>` loads nothing
  ("Pick a file" still there, no title); after clearing the token the URL renders the 404 boundary.

**Not verified**

- The interactive parts in a real browser: expanding folders, clicking through files, the mobile drawer, and
  confirming Monaco takes no edits (it is `readOnly`). No browser session here.
- **Note for the user:** my temporary test token overwrote and then cleared the share link that had been
  created during the earlier manual test (`/share/a191fe…`), so that URL now 404s — press **Share** again to
  get a fresh one.
