# Task 7: Projects — Codebase opens on a project list, then the editor

Status: approved

Approved with four changes (folded in below):
1. deleting a project requires **typing its name** to confirm;
2. `projectTree` / `listProjects` are checked with a **throwaway node script**, not a temporary route;
3. a **note in the UI and README** that a project's files are viewable by anyone with the link;
4. the title number matches the file name (`task/prompt7.md` → Task 7).

## Request

There should be a **parent folder that is the project name**. Clicking the **Codebase** tab shows the
**list of projects**; clicking a project activates the VS Code-style layout (explorer + Monaco) inside it.

Read alongside what is already built (Task 5): today the Codebase tab opens straight into one tree whose root
holds folders, and a file can only live inside a folder.

## Current state

- No new table is needed: a **project is an existing root folder** (`folders.parent_id === null`). Everything
  the user has at the top level today already becomes a project — no data migration, no backfill.
- `app/page.tsx:114` `CodebaseTab({ slug })`: `listFolders()` + `listSnippetTree()` → `buildTree(...)` →
  `<CodebaseWorkspace tree folders initialFile>`; `?tab=` and `?file=` are read in `HomePage` (`:41`).
- `lib/codebase.ts`: `buildTree(folders, files)` (roots = `parent_id === null`, unfiled files excluded),
  `pathTo`, `subtreeTotals`, `hasSibling`, `languageForName`, `toOpenFile`, `CodebaseFile`/`CodebaseNode`/
  `OpenFile` types.
- `components/CodebaseWorkspace.tsx` (`tree`, `folders`, `initialFile`): selection, buffer, Save + Ctrl/Cmd+S,
  unsaved guard (`beforeunload` + intercepted internal links), mobile drawer.
- `components/CodebaseExplorer.tsx`: toolbar **New file** (needs an open file's folder) / **New folder** (root
  only), inline naming, inline rename, right-click and `…` menu, counted delete dialog calling
  `deleteFolderWithFiles`.
- `components/CodebasePane.tsx`: path header (`pathTo` names), Save, dirty dot, "Open page", Monaco.
- `components/HomeTabs.tsx`: two links, `/?tab=snippets` and `/?tab=codebase`.
- `components/FolderDialog.tsx` already does new / rename / delete with inline errors and a two-step
  delete confirmation (via `deleteFolder`, which unfiles).
- Actions: `listFolders()` (`FolderWithCounts`, direct counts), `listSnippetTree()` (no `code`),
  `getSnippetForEdit(slug)` (owner-scoped, full row), `createFolder({name, parentId})`,
  `renameFolder(id, name)`, `deleteFolderWithFiles(id)` (whole subtree), `createSnippet`, `updateSnippet`,
  `deleteSnippet`.

## Decisions

- **URL drives the three states**, all inside the Codebase tab:
  `/?tab=codebase` → project list · `/?tab=codebase&project=<uuid>` → workspace for that project ·
  `&file=<slug>` → that file open. A missing/foreign/deleted project id falls back to the project list with a
  one-line notice; it is not a 404 and does not confirm that the id existed.
- **The project row is the workspace root, not a tree row.** Inside a project the explorer lists its children
  at depth 0 and its own files at the root, so **a file may now live directly in a project** (that is the one
  rule Task 5 forbade at the top level). Depth is unchanged: project = 0, `MAX_FOLDER_DEPTH` still caps folders.
- **The project list is the new top level.** Cards, one per root folder: name, `N files · M folders`
  (recursive, from `buildTree` + `subtreeTotals`), click anywhere to open, `…` for rename/delete, and a
  **New project** tile. Rename and delete reuse the existing actions; delete uses the counted
  `deleteFolderWithFiles` **and needs the project name typed into the dialog** — Delete stays disabled until
  the typed text matches the name (trimmed, case-insensitive).
- **Header/breadcrumb inside a project**: the pane shows `project / sub / file.ts`; the explorer header shows
  the project name with a "← Projects" link back to the list (guarded while dirty).
- **Snippets tab is untouched** (unfiled + saved). `NavBar`'s Browse pill keeps pointing at
  `/?tab=codebase`, which now means "the project list".
- **Guard across states**: leaving a project with an unsaved buffer (Back to projects, tab switch, navbar) uses
  the existing Save / Discard / Cancel prompt; no new guard mechanism.
- **Files in a project are not a new kind of row**: the explorer's file rows, rename, delete and language
  mapping are all reused as they are.

## Steps

- [x] 1. `lib/codebase.ts`: add `projectTree(folders, files, projectId)` — the project's own files + its
      descendant folders, as a `CodebaseNode[]` rooted at depth 0 (returns `null` when the id is not one of the
      user's root folders); `listProjects(folders, files)` → `ProjectSummary[]`
      (`{ id, name, files, folders }` via `subtreeTotals`); `projectOfFile(folders, file)` for the file's
      project id. Keep `buildTree` for the old call site until step 4 replaces it, then remove it if unused.
- [x] 2. `app/page.tsx`: `HomePage` reads `project` from `searchParams` and validates it as a UUID before use.
      `CodebaseTab({ project, slug })`: no project → `<ProjectList>`; with a project →
      `listFolders()` + `listSnippetTree()`, `projectTree(...)`, and `initialFile` **only** when `?file=`
      resolves and belongs to that project.
- [x] 3. `components/ProjectList.tsx` (new, client): grid of cards from `ProjectSummary`, "New project" tile
      that turns into an inline name input (`createFolder({ name, parentId: null })`, Enter/Esc, server error
      shown in place), card `…` menu → Rename (inline) / Delete (counted dialog that also asks for the project
      name to be typed; Delete disabled until it matches), empty state pointing at the tile,
      `router.refresh()` after each write. Reuse the `MenuItem`/dialog patterns already in
      `CodebaseExplorer` rather than `FolderDialog` (its delete unfiles).
- [x] 3b. Sharing note: a muted line under the project grid and in the workspace header — "Anyone with a
      file's link can view it." — plus a short "Sharing and visibility" section in `README.md` explaining
      that `/snippets/<slug>` is public by design.
- [x] 4. `components/CodebaseWorkspace.tsx`: take `project: FolderNode` alongside `tree`/`folders`/`initialFile`;
      render the project header ("← Projects", name) above the split; the drawer/guard/save logic is unchanged.
      `pathTo` for the pane header becomes `project name + folders below it`.
- [x] 5. `components/CodebaseExplorer.tsx`: the root level here is the project, so the toolbar **New file**
      works at depth 0 (parent = project id) instead of requiring an open file; **New folder** creates inside
      the project; the `…` menu and inline naming stay as they are.
- [x] 6. `components/CodebasePane.tsx`: header path starts with the project name; everything else unchanged.
- [x] 7. `components/HomeTabs.tsx`: unchanged links; the Codebase tab keeps its active state for `?project=`
      too (it already keys off `?tab=`).
- [x] 8. `progress.md`, `ISSUES.md` only for real problems, `## Result` here. Commits on `feat/projects`
      (off `feat/home-tabs`): (a) `lib/codebase.ts` helpers, (b) project list + page wiring, (c) workspace /
      explorer / pane scoping. No push, no migration.

## Files that will change

New: `components/ProjectList.tsx`.
Changed: `lib/codebase.ts`, `app/page.tsx`, `components/CodebaseWorkspace.tsx`,
`components/CodebaseExplorer.tsx`, `components/CodebasePane.tsx`, `progress.md`, `task/prompt7.md`.
Untouched: schema, migrations, every server action, `HomeTabs`, `SnipetCard`, the Snippets tab, `/saved`,
`/new`, `/snippets/[id]`, `/snippets/edit/[id]`, `NavBar`.

## Risks and breaking changes

- **Every existing root folder becomes a project** — the change is visible on first load (the old single tree is
  gone), but it is a re-interpretation of the same rows, so nothing is renamed, moved or lost.
- **Deep links**: `/?tab=codebase` now lands on the project list, and a `?file=` link without `?project=`
  cannot know its project — it falls back to the list. Acceptable, and no stored link exists yet.
- **Rule change**: files may sit directly in a project root. `buildTree`'s old exclusion is what the list needs,
  so the two behaviours must not be confused — `projectTree` is a separate function, not a flag.
- **The list must not be a tree leak**: a foreign or deleted `project` id is treated exactly like "no project";
  the tree is only ever built for a root folder owned by the session user.
- **`?file=` from another project** must not load: the resolved file is checked against the open project before
  it is passed to the workspace, so a hand-edited URL cannot pull a file across projects.
- **No unsaved-guard regression**: leaving the workspace for the project list goes through the same intercept
  path as the tabs; the Back link is a normal internal link precisely so the existing guard catches it.

## How it will be verified

1. `npx tsc --noEmit`, `npm run lint`, `npm run build` — all three reported.
2. Signed out (`curl`): `/?tab=codebase`, `/?tab=codebase&project=<uuid>`, `/?tab=codebase&project=<uuid>&file=<slug>`
   all carry the sign-in redirect, with no project names, file names or code in the body.
3. Signed in, browser: `?tab=codebase` shows only projects; a card opens the workspace with that project as the
   root; New project / rename / delete work and the counts in the delete dialog match what disappears; a file
   created at the project root opens and saves; Back to projects with unsaved edits prompts; `?project=` for
   another user's id or a random UUID shows the list, not an error page; `?file=` from a different project is
   ignored.
4. Existing data: the user's current top-level folders appear as projects with the same contents, nothing
   missing, and the unfiled snippets still show in the Snippets tab only.
5. `projectTree` and `listProjects` checked with a throwaway node script (not a Next route): `tsc` compiles
   `lib/codebase.ts` + the script to a temp dir, `node` runs it, then both are deleted. Cases: files at the
   project root, nested folders, an orphan folder, a file in a different project, per-project totals.

## Not included

- Moving a file or folder **between projects**, drag and drop, multi-tab editor, project settings/rename from
  inside the workspace beyond the list's menu.
- A `projects` table, a project slug/URL name, per-project language or colour, or any schema/migration change.
- Auth changes (the page still starts with `auth.protect()`; every action keeps its own session check).
- Applying `0003` (`plaintext`), pushing branches, touching the pending PR.

## Result

Status: done. Branch `feat/projects` (off `feat/home-tabs`), not pushed. No schema or migration change — a
project is a root folder.

**What changed**

- `lib/codebase.ts`: `buildTree` is gone; `projectTree(folders, files, projectId)` returns the project as one
  root node (`node.files` = files at the project root, `node.children` = subfolders) or `null` when the id is
  not one of the user's root folders; `listProjects()` gives every root folder with recursive
  `{ files, folders }`; `projectOfFile()` maps a file to its project. The value import from `lib/folders`
  is relative (`./folders`) so tsc-emitted JS runs under plain node for the check script.
- `app/page.tsx`: `?project=<uuid>` (UUID-validated) picks the workspace; no project, a non-UUID, a foreign or
  a deleted one all render `<ProjectList>` (with a neutral notice in the last case). `?file=` is only honoured
  when `projectOfFile(...)` matches the open project.
- `components/ProjectList.tsx` (new): cards with `N files · M folders`, click to open, `…` → Rename (inline) /
  Delete; **New project** tile with inline naming; delete dialog shows the counts, asks the user to **type the
  project name**, and keeps Delete disabled until the trimmed text matches (case-insensitive) before calling
  `deleteFolderWithFiles`. Muted sharing line under the grid.
- `components/CodebaseWorkspace.tsx`: takes `project` + `root`; new project bar with “← Projects”
  (an ordinary internal link, so the unsaved guard catches it) and the project name, plus the sharing note.
- `components/CodebaseExplorer.tsx`: scoped to the project — its own files render at the top of the tree and
  **New file** works with nothing open (lands in the open file's folder, else the project root); **New folder**
  creates inside the project.
- `README.md`: Projects bullet, and the Security model now describes the per-page `auth.protect()` reality
  plus a **Sharing and visibility** section: anyone with a file's link can view it.

**Verified**

- `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0 (routes unchanged; `/_not-found` still static).
- `projectTree` / `listProjects` / `projectOfFile` / `hasSibling` / `languageForName` checked with a throwaway
  node script (`tsc` → temp dir → `node`, then deleted): files at the project root included, nested folders at
  depths 2–3 attached, loose and orphan rows excluded, a non-root or unknown id returns `null`,
  `listProjects` totals = `[{ alpha: 0 files / 1 folder }, { DSA: 3 files / 2 folders }]` — 15/15 assertions
  passed.
- Signed out (`curl`): `/?tab=codebase`, `&project=<uuid>` and `&project=<uuid>&file=<slug>` all carry the
  sign-in redirect and leak no project or file name.

**Not verified**

- The signed-in browser walk: project cards, opening a project, New project / rename / typed-delete, a file
  at the project root, Back to projects with unsaved edits, `?project=` from another user and `?file=` from a
  different project. No credentials in this session.
- `0003` (`plaintext`) is still generated but **not applied**, as before.
