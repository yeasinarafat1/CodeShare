# Task 5: Home gets two tabs — Snippets and Codebase (explorer + editor)

Status: waiting for approval

## Request

`/` splits into two tabs. **Snippets** = files with no folder, plus saved snippets. **Codebase** = VS
Code-style explorer + Monaco editor. Rules, as dictated:

- Top level holds **folders only**; files live inside folders.
- **New file / New folder** buttons, **inline naming**; nesting up to the current limit
  (`MAX_FOLDER_DEPTH` = 10, enforced in `lib/actions/folders.ts:287`).
- **Rename and delete** from right-click or the `…` menu.
- **Deleting a folder deletes everything inside it** — every file and every nested folder at any depth, all
  the way down — after a confirmation that shows the counts.
- **Language comes from the file extension**; unknown extensions get a new `plaintext` language. **File names
  are unique per folder, ignoring case.** **Tree loads without file contents**; code is fetched on open.
- Editor **saves** (Save + Ctrl+S) and **warns before losing unsaved changes**.
- **On phones the sidebar is a drawer.**
- **The Codebase tab replaces the current folder pages** (`/snippets` root, `/folders/<id>`), reusing the
  existing actions and tables. *Assumption to confirm:* duplicate titles in one folder are refused on save too;
  the Snippets tab's empty state is just a link to the Codebase tab (no move action).

## Current state

- `app/page.tsx`: hero + "My Snippets" (all rows, first 6) + "Saved Snippets" (first 6); has `auth.protect()`
  + `force-dynamic` (Task 4).
- Reusable, ownership-scoped actions: `listFolders()` (`folders.ts:119`, `snippetCount`/`folderCount`),
  `createFolder` (`:248`, depth + parent validated), `renameFolder` (`:333`), `deleteFolder` (`:384`),
  `moveSnippet` (`:459`), `createSnippet` (`snipets.ts:154`), `updateSnippet` (`:363`), `deleteSnippet` (`:331`),
  `getSnippetForEdit` (`:267`, full row incl. `code`), `getAllSnippets` (`:302`), `getSavedSnippetsWithDetails`.
- **`deleteFolder` unfiles instead of deleting** (`folders.ts:415` sets `folder_id = null`) → the spec needs a
  separate action, not a change to this one. `revalidateFolderViews` (`folders.ts:110`) revalidates `/`,
  `/snippets`, `/new`, `/folders/<id>`; two of those routes go away.
- Pages to replace: `app/snippets/page.tsx`, `app/folders/[id]/{page,loading,not-found}.tsx` —
  `components/LibraryList.tsx` is imported by those two only; `/snippets/[id]` (public) and
  `/snippets/edit/[id]` **stay**.
- `components/NavBar.tsx` (client): browse pill → `/snippets`, active via `usePathname`. `RowActionsMenu.tsx`
  has `…` → Rename/`FolderDialog`, Move/`FolderPicker`, Delete for both kinds; `EditorWrapper.tsx` is client
  Monaco (`code`, `language`, `onChange`, `readOnly`, `height`).
- `constant/languages.ts` (20 languages), `constant/index.ts` (`LANGUAGE_SNIPPETS`, exhaustive),
  `db/schema.ts:17` pg enum `language` from `migrations/0000_volatile_whirlwind.sql:1` → a new value is a
  **migration**. `lib/folders.ts` has `byName`, `getDepth`, `getDescendantIds`, `MAX_FOLDER_DEPTH`.

## Decisions

- **Tabs in the URL**: `/?tab=snippets` (default), `/?tab=codebase&file=<slug>`; a bad `tab` falls back, `file`
  is validated against `SLUG_PATTERN`.
- **Replacement, not duplication**: `/snippets` and `/folders/<id>` become `permanentRedirect` to
  `/?tab=codebase`; `LibraryList.tsx` + the folder `loading`/`not-found` are deleted with their pages, every
  action and dialog stays.
- **No `code` in the tree**: new `listSnippetTree()` selects only `{ id, slug, title, folder_id, language }`;
  `getSnippetForEdit(slug)` runs only for the opened file (server-side for a `?file=` deep link, by action
  otherwise). `getAllSnippets` is untouched.
- **Selection is client state after first load** (an editable pane cannot re-render per click); `?file=` follows
  with `history.replaceState`. **New `deleteFolderWithFiles(id)`**: ownership check; `subtreeIds` = the folder
  **plus every descendant folder** (`getDescendantIds`), one `db.batch` that deletes **every snippet filed
  anywhere in that subtree** and then the folders deepest-first, so nested content goes too and nothing is
  unfiled; returns `{ folders, snippets }` where both counts cover the whole subtree.
- **Uniqueness in the write path**, not a DB index: case-insensitive, same folder, same owner, ignoring the row
  being updated.
- **`plaintext` is a real enum value**: the migration adds only
  `ALTER TYPE "public"."language" ADD VALUE IF NOT EXISTS 'plaintext'`, nothing using it. **Generating it is in
## Steps

- [ ] 1. `lib/codebase.ts` (pure, no DB import): `LANGUAGE_BY_EXTENSION` + `languageForName()` (`plaintext`
      fallback), `CodebaseFile { id, slug, title, folder_id, language }`, `CodebaseNode`, `buildTree()` (roots =
      `parent_id === null`, both groups by `byName`, orphans dropped, bounded by `MAX_FOLDER_DEPTH`),
      `pathTo()`, `subtreeTotals()`.
- [ ] 2. `constant/languages.ts`: `"plaintext"` (the exhaustive `LANGUAGE_SNIPPETS` record then forces a starter
      in `constant/index.ts`). `npx drizzle-kit generate` → `migrations/0003_*.sql` holding only
      `ALTER TYPE … ADD VALUE IF NOT EXISTS` + journal entry. **Not applied**; SQL quoted in Result.
- [ ] 3. `lib/actions/snipets.ts`: `listSnippetTree()` (slim select) + `assertNameAvailable(userId, folderId,
      title, ignoreId?)` used by `createSnippet` and `updateSnippet` (`ne(…, ignoreId)` on rename).
- [ ] 4. `lib/actions/folders.ts`: `deleteFolderWithFiles(id)` (whole subtree, files included, no unfiling);
      `revalidateFolderViews` → `/` + `/?tab=codebase` + `/new`, dropping `/snippets` + `/folders/<id>`;
      `deleteFolder` unchanged.
- [ ] 5. Replacement: the two pages become `permanentRedirect('/?tab=codebase')`; delete
      `app/folders/[id]/{loading,not-found}.tsx` and `components/LibraryList.tsx`.
- [ ] 6. `app/page.tsx`: keep `auth.protect()`/`force-dynamic`, read `searchParams`, render `<HomeTabs>` plus
      Snippets (`getAllSnippets(null)` + `getSavedSnippetsWithDetails()`, **all** rows, `SnipetCard`) or Codebase
      (`listFolders()` + `listSnippetTree()`, one file only when `?file=` is set).
- [ ] 7. `components/HomeTabs.tsx` (server): two `<Link>` pills like `NavBar`, built with `URLSearchParams`
      (switching drops `file`), click guarded while dirty.
- [ ] 8. `components/CodebaseExplorer.tsx` (client): recursive rows — chevron, indent, `Folder`/`FolderOpen`/
      `FileCode`, selection highlight, ancestors expanded, counts muted. Toolbar **New file** / **New folder**
      (disabled at `MAX_FOLDER_DEPTH`, explaining title). Inline naming: Enter submits, Esc cancels, a bad or
      duplicate name keeps the input open with the server message. Each row: `…` button + `onContextMenu`
      opening the same menu at the pointer (outside click/Esc closes).
- [ ] 9. Row menu: Rename (inline), Delete (dialog); folders show recursive `subtreeTotals` — "Delete **X**? This
      deletes **N files** and **M folders**, including everything nested inside." — then
      `deleteFolderWithFiles`; files use `deleteSnippet`; file move stays via the existing `RowActionsMenu`.
- [ ] 10. `components/CodebaseWorkspace.tsx` (client): owns `selected`, `buffer`, `dirty`, `saving`, drawer;
      `useUnsavedGuard` (`beforeunload` + Save/Discard/Cancel before switching file or following a tab/nav link).
      Save → `updateSnippet(...)` → `router.refresh()`; Ctrl/Cmd+S with `preventDefault`, ignored while saving.
- [ ] 11. `components/CodebasePane.tsx`: header = path (`pathTo`), slug, dirty dot, Save, hamburger, "Open in
      page" link; body = `EditorWrapper` (`onChange`, `readOnly={false}`); loading / no-file / not-found states;
      `getEditorConfig` maps `plaintext` → Monaco `plaintext`.
- [ ] 12. Layout + chrome: `flex md:flex-row flex-col`; sidebar `md:w-72 md:shrink-0 md:border-r`, below `md` a
      drawer (`fixed inset-y-0 left-0 w-72 -translate-x-full` + backdrop); pane `flex-1 min-w-0`; editor
      `height="calc(100vh-18rem)"`. No new dependency. NavBar browse pill → `/?tab=codebase` (active via
      `useSearchParams`). `progress.md`; `ISSUES.md` only for real problems; `## Result` here. Branch
      `feat/home-tabs`, four commits, no push.

## Files that will change

New: `lib/codebase.ts`, `components/{HomeTabs,CodebaseExplorer,CodebaseWorkspace,CodebasePane}.tsx`,
`migrations/0003_*.sql` + journal. Changed: `app/page.tsx`, `app/snippets/page.tsx`,
`app/folders/[id]/page.tsx`, `components/NavBar.tsx`, `components/EditorWrapper.tsx`, `constant/languages.ts`,
`constant/index.ts`, `lib/actions/snipets.ts`, `lib/actions/folders.ts`, `progress.md`, `task/prompt6.md`.
Deleted: `components/LibraryList.tsx`, `app/folders/[id]/loading.tsx`, `app/folders/[id]/not-found.tsx`.

## Risks and breaking changes

- **Public URLs change meaning**: `/snippets` and `/folders/<id>` redirect and a folder's identity leaves the
  URL; bookmarks still resolve, to the tree. **`LibraryList` deletion** removes the only non-tree folder
  browser, so the revert is a git revert. **Destroying a subtree is irreversible** from the UI — the counts in
  the dialog are the only guard (no trash, no undo), and the old unfiling behaviour of `/snippets` deletes now
  diverges from what the explorer does.
- **Two folder-delete semantics** (unfile vs delete-with-files) exist — separate action, dialog states the
  counts. **`plaintext` needs the migration first**: until applied, an unknown extension fails at the DB. Order:
  generate → approve → migrate → deploy. **Uniqueness touches old data**: `updateSnippet` starts refusing
  duplicate titles in a folder; existing duplicates stay readable until their next save.
- **Edits can be lost** — hence the guard; a failed Save must keep the buffer dirty and show the error.
  **Home changes meaning**: "My Snippets" (everything) becomes unfiled-only.

## How it will be verified

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx drizzle-kit generate` (report SQL, no `migrate`).
2. Signed out (`curl`): the three tab URLs carry the sign-in redirect with no tree/title/code in the body;
   `/snippets/<slug>` still public; `/snippets` + `/folders/<uuid>` redirect to `/?tab=codebase`. Signed in, the
   tree payload holds no source text — code appears only when a file is opened.
4. Signed in: tab switch + back button; Snippets = unfiled + saved; root = folders only; create folder → nested
   folder → file inside it, then a third level with a file → inline `index.ts` (typescript starter) → edit →
   Ctrl+S → reload keeps it; `Index.ts` refused; rename `a.py` → `a.ts` switches language; unknown extension →
   `plaintext` (after migration); right-click and `…` match; unsaved guard fires on file switch, tab switch, nav
   link, tab close.
5. **Folder delete, deepest case**: delete a level-1 folder holding `A/file.ts`, `A/B/file.py` and `A/B/C/` — the
   dialog counts 3 files and 3 folders; afterwards all three folders and files are gone from the DB and the
   **unfiled count is unchanged** (nothing was unfiled).
6. Phone width (≈390px): drawer closed by default, opens on hamburger, closes on select; depth 10 disables "New
   folder"; `/saved`, `/new`, the public snippet view and the edit page still work. Row counts before/after the
   walk match what the UI claimed it deleted.

## Not included

- In this version: no drag and drop, no moving folders, no multiple editor tabs.
- Also out: a DB unique index for names, command palette, keyboard tree navigation, split editor, moving or
  retiring `/saved` and `/new`, changing `deleteFolder` for anything else, applying the migration, pushing.

## Result

Status: done (code + docs). Branch `feat/home-tabs` off `fix/clerk-resource-auth`, four commits, not pushed.
**The `plaintext` migration is generated but NOT applied** — see below.

**What changed**

- `lib/codebase.ts` (new, pure): `LANGUAGE_BY_EXTENSION` + `languageForName()` (`plaintext` fallback),
  `buildTree()` (folders only at the root, orphans and unfiled files excluded, sorted by `byName`, bounded by
  `MAX_FOLDER_DEPTH`), `pathTo()`, `subtreeTotals()`, `hasSibling()`, `toOpenFile()`.
- `constant/languages.ts` + `constant/index.ts`: `plaintext` added with a starter (the exhaustive record forces
  it). `migrations/0003_sticky_glorian.sql` contains exactly
  `ALTER TYPE "public"."language" ADD VALUE 'plaintext';` + its journal entry.
- `lib/actions/snipets.ts`: `listSnippetTree()` (slim select, no `code`), `nameTaken()` wired into
  `createSnippet` and `updateSnippet` (case-insensitive, same folder, same owner, ignores the row being
  renamed, and refuses shadowing a sibling folder).
- `lib/actions/folders.ts`: `deleteFolderWithFiles(id)` — deletes every snippet in the subtree, then the
  folders deepest-first, in one `db.batch`; returns the counts. `revalidateFolderViews()` now only refreshes
  `/` and `/new`; `deleteFolder` (unfiling) is untouched.
- `app/page.tsx`: two tabs driven by `?tab=` + `?file=`; Snippets tab = unfiled + saved (all rows, `SnipetCard`);
  Codebase tab = `listFolders()` + `listSnippetTree()`, code fetched only for `?file=` via
  `getSnippetForEdit` (still `auth.protect()` first).
- `components/HomeTabs.tsx`, `CodebaseExplorer.tsx`, `CodebaseWorkspace.tsx`, `CodebasePane.tsx`: tab links;
  recursive tree with inline new file/folder, inline rename, right-click and `…` menu, counted delete dialog;
  buffer + Save + Ctrl/Cmd+S + unsaved guard (`beforeunload` and intercepted internal links); Monaco pane with
  path header and mobile drawer.
- Replaced routes: `app/snippets/page.tsx` and `app/folders/[id]/page.tsx` `permanentRedirect` to
  `/?tab=codebase` (after `auth.protect()`); deleted `components/LibraryList.tsx` and the folder
  `loading`/`not-found`. `NavBar` Browse pill → `/?tab=codebase` (wrapped in `Suspense`).

**Verified**

- `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0 — `/` and the redirect stubs are `ƒ`,
  `/_not-found` stays `○` static.
- `npx drizzle-kit generate` produced one migration with only the enum line; it was **not** applied.
- Signed out (`curl`, no cookies): `/?tab=snippets`, `/?tab=codebase`, `/?tab=codebase&file=<slug>`, `/snippets`
  and `/folders/<id>` all carry the sign-in redirect; `/snippets/<slug>` still renders the shared snippet.
- Pure tree logic via a temporary probe route (deleted afterwards): roots alphabetical and folders-only,
  orphan folder and unfiled file excluded, files attached at depth 1/2/3, `subtreeTotals(DSA)` = 3 folders /
  3 files, case-insensitive sibling clash true, self-on-rename ignored, `pathTo` correct, and
  `languageForName` for `a.js`/`b.TS`/`c.py`/`d.rs`/`e.unknown`/`Makefile`/`.env`/`noext.`.

**Not verified**

- The signed-in walk (create folder, nested folder, new `index.ts`, edit, Ctrl+S, rename, folder delete with
  counts, drawer at 390px, unsaved guard): no credentials in this session — it needs a browser session.
- Any file whose extension maps to `plaintext` will fail server-side **until the migration is applied**; that is
  expected and is the one gate left before this branch can be deployed.

**Traps worth knowing** — `useSearchParams` in the root layout needed a `Suspense` boundary or the build broke on
`/_not-found`; the React Compiler lint rule forbids props→state effects. Both are written up in `ISSUES.md`.

**To apply the migration (needs separate approval)**

```sql
ALTER TYPE "public"."language" ADD VALUE 'plaintext';
```
