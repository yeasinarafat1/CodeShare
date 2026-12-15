# Task 9: Language logos, universal search, sharing for files and folders

Status: waiting for approval

## Request

1. **Proper logo per language** — a JavaScript file should show a JS logo, not a generic file icon.
2. **Universal search on the home page** — one search box that finds anything the user owns.
3. **A share option in the Codebase view**, and
4. **a Share entry in the `…` menu of both a file and a folder.**

## Current state

- **Icons**: `components/CodebaseExplorer.tsx` renders a lucide `FileCode` for every file and
  `Folder`/`FolderOpen` for folders; `components/SnipetCard.tsx:74` also uses `FileCode` and only shows the
  language as text + a coloured dot (`getLanguageColor`, `lib/utils.ts`). `constant/languages.ts` has 35
  values (20 + `plaintext` + 14 from Task 8). No icon library beyond `lucide-react`.
- **Search**: nothing exists. `app/page.tsx` has two tabs (`?tab=snippets`, `?tab=codebase`) and reads
  `project`/`file`; data comes from `getAllSnippets(folderId?)`, `listSnippetTree()`, `listFolders()`,
  `getSavedSnippetsWithDetails()`. `snippets` has `title` + `code` (searchable) and `language`; `folders` has
  `id, user_id, parent_id, name, name_key, createdAt`.
- **Sharing today**: only snippets are shareable — `/snippets/<slug>` is public (no auth) and returns an
  explicit `PUBLIC_COLUMNS` projection (`lib/actions/snipets.ts:272`, never `user_id`/`folder_id`). The pane
  has a "Public page" link (`components/CodebasePane.tsx`). Folders/projects have **no** shareable surface:
  `folders` has no token column, and `/?tab=codebase&project=…` needs a session.
- Public routes work because `proxy.ts` is a bare `clerkMiddleware()`; each protected page calls
  `auth.protect()` itself, so a new public page simply must not.
- `db/schema.ts` `folders`: `id, user_id, parent_id, name, name_key (generated), createdAt`.

## Decisions

- **Logos — no new dependency.** The SVGs are already downloaded into `public/asset/icon/*.svg` from
  svgrepo (30 files: `js`, `typescript`, `python`, `java`, `cpp`, `csharp`, `go`, `rust`, `php`, `ruby`,
  `swift`, `kotlin`, `html`, `css`, `sql`, `bash`, `json`, `markdown`, `yaml`, `lua`, `scala`, `perl`,
  `clojure`, `fsharp`, `xml`, `scss`, `less`, `powershell`, `dockerfile`, `graphql`). New
  `components/LanguageIcon.tsx` renders `<img src="/asset/icon/<file>.svg">` for those and a small coloured
  monogram tile for the languages svgrepo has no logo for — `c`, `dart`, `r`, `elixir`, `plaintext` (plus any
  unknown value). `js` is the file name for `javascript`, `markdown` for both `.md` and `.mdx`, `scss` uses the
  Sass logo, `dockerfile` the Docker logo. Plain `<img>` rather than `next/image` (SVG needs
  `dangerouslyAllowSVG` there), `alt=""` with `aria-hidden` since the file name is right next to it.
  Used in the tree rows, the pane header, and `SnipetCard` (replacing `FileCode` there).
- **Universal search is URL-driven and server-side.** `/?q=<text>` (any tab) shows a results view:
  `searchLibrary(q)` — one owner-scoped action running three `ilike` queries:
  - **Snippets** matching `title` *or* `code` (limit 50), each with its folder path (`project / sub`),
  - **Folders/projects** matching `name`,
  - results grouped in that order, `q` escaped for `%`/`_` and empty/1-char queries ignored.
  The box (`components/SearchBox.tsx`, client) sits in the home header on both tabs, submits on Enter, and
  pushes `/?q=…` with a 300ms debounce; clearing it returns to the previous tab. No new table, no index in this
  pass (a `pg_trgm` index is noted under Not included).
- **Sharing a file** = its existing public URL `/snippets/<slug>`. The `…` menu's **Share** copies that link
  (with a fallback `prompt` when the clipboard API is unavailable) and shows a short "copied" toast; the
  pane's "Public page" link stays.
- **Sharing a folder needs a capability token**, because folder URLs are private and `/folders/<id>` is gone.
  Add `folders.share_token varchar(64) unique` (nullable). First Share click generates one
  (`crypto.randomUUID()` without dashes, 32 hex chars), stores it, and copies
  `/share/<token>`. A second click copies the existing link. **Revoke** (in the same menu) sets the token back
  to `null`, killing the link.
  - New public page `app/share/[token]/page.tsx`: **no `auth.protect()`**; looks the folder up by token only
    (token = the secret), renders a read-only list of that folder's subtree — subfolder names and file names,
    each file linking to its own `/snippets/<slug>` public page. No code is shown inline, and no `user_id`,
    email or folder id leaves the server. Unknown/revoked token → `notFound()`.
  - The folder share includes everything nested inside it (same subtree rule as delete), so the plan says so
    in the share dialog: "N files in M folders will be readable by anyone with this link."
  - **Share entry in both `…` menus**: file → Copy link (public page); folder → Share (create/copy link) and
    Revoke link when one exists. The Codebase view's compact bar gets a **Share** button for the open project
    (same action) next to the sharing note.
  - Actions (all server-side, ownership-checked, `auth()` first): `createFolderShare(id)` → `{ token }`,
    `revokeFolderShare(id)`, `getFolderShare(id)` → `{ token | null }`; all under `lib/actions/folders.ts`.
- **Migration** `migrations/0005_*.sql`: `ALTER TABLE "folders" ADD COLUMN "share_token" varchar(64);` +
  `ALTER TABLE "folders" ADD CONSTRAINT "folders_share_token_unique" UNIQUE("share_token");` — nullable, so
  existing rows are unaffected. Generated by `drizzle-kit generate`; **applying is a separate approval**, and
  the folder-share code paths will fail cleanly ("Sharing is not available yet") until it runs.

## Steps

- [x] 1. `components/LanguageIcon.tsx`: colour + mark map for all 35 languages, real SVG glyphs for
      javascript/typescript/python/html, `size` prop, `plaintext` fallback. Swap it in at
      `CodebaseExplorer.tsx` (file rows), `CodebasePane.tsx` (header next to the file name) and
      `SnipetCard.tsx` (card icon).
- [x] 2. `db/schema.ts`: add `share_token` to `folders` (+ unique constraint). `npx drizzle-kit generate` →
      `migrations/0005_*.sql`; **do not migrate**; quote the SQL in Result.
- [x] 3. `lib/actions/folders.ts`: `createFolderShare(id)`, `getFolderShare(id)`, `revokeFolderShare(id)` —
      `auth()` first, `isUuid` + ownership in the WHERE, `revalidatePath("/", "/?tab=codebase")`; and a
      read-only `getSharedFolder(token)` used by the public page: returns the folder's subtree as plain
      `{ name, folders: [...], files: [{ title, slug }] }` — no ids, no user data. Treats a missing
      `share_token` column (migration not applied) as "not found" instead of throwing.
- [x] 4. `app/share/[token]/page.tsx` (public, no auth call): heading with the folder name, nested list, each
      file a `<Link href={/snippets/<slug>}>`; `notFound()` for an unknown token; `generateMetadata` with the
      folder name.
- [x] 5. `lib/actions/snipets.ts`: `searchSnippets(q)` (title/code `ilike`, limit 50, owner-scoped, with the
      folder path) and `searchFolders(q)` (name `ilike`, owner-scoped). `%` and `_` in `q` are escaped.
- [x] 6. `components/SearchBox.tsx` (client) + `app/page.tsx`: box in the header; `?q=` renders the grouped
      results instead of the active tab's body; a "Clear" link returns to `?tab=`.
- [x] 7. Share UI: `components/ShareButton.tsx` (client) used by the compact bar (project) — copies
      `/share/<token>`, shows "copied", and offers Revoke; the explorer `…` menus get `Share` for files
      (copies `/snippets/<slug>`) and `Share` / `Revoke link` for folders (the menu needs the current token,
      fetched by `getFolderShare` when the menu opens).
- [x] 8. `README.md` sharing section: files are public by link; a **shared folder** exposes every file name
      (not code inline) to anyone with the token; revoking kills the link.
- [x] 9. `progress.md`, `ISSUES.md` (only real problems), `## Result`. Branch `feat/share-and-search` (off
      `fix/codebase-ux`), commits: (a) LanguageIcon, (b) schema + migration + share actions + public page,
      (c) share UI, (d) search. No push.

## Files that will change

New: `components/LanguageIcon.tsx`, `components/SearchBox.tsx`, `components/ShareButton.tsx`,
`app/share/[token]/page.tsx`, `migrations/0005_*.sql` + journal.
Changed: `components/CodebaseExplorer.tsx`, `components/CodebasePane.tsx`, `components/SnipetCard.tsx`,
`components/RowMenu.tsx` (only if the item type needs a variant), `app/page.tsx`, `app/layout.tsx` (nothing
unless the share page needs metadata), `db/schema.ts`, `lib/actions/folders.ts`,
`lib/actions/snipets.ts`, `README.md`, `progress.md`, `task/prompt9.md`.
Untouched: the Snippets tab's queries, `/saved`, `/new`, `/snippets/[id]` and its edit page, `proxy.ts`,
`HomeTabs`, `NavBar`.

## Risks and breaking changes

- **A shared folder is readable by anyone with the token** — that is the point, but it exposes the folder
  tree (names only) to a bearer of the link; the dialog states the counts first, and Revoke removes the
  token. Tokens are 128-bit random, not guessable.
- **Migration gate**: until `0005` is applied, Share on a folder returns a readable error and `/share/<token>`
  is a 404; nothing else breaks (snippets sharing is unchanged).
- **Search reads `code`**, which can be large: `ilike` over `code` on a big table is slow — fine at 40 rows,
  and the plan caps results and escapes wildcards; an index is noted as future work, not part of this task.
- **Icons by monogram**: recognisable colour + letters, but not the official logo artwork except for the four
  drawn glyphs. No trademark text is added anywhere.
- **`?q=` is a new URL state**: the existing tabs must keep working when `q` is present (the results view
  takes over and the tab links drop `q`).

## How it will be verified

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`; `drizzle-kit generate` output quoted, NOT applied.
2. Signed out (`curl`): `/?q=test` still redirects to sign-in; `/share/<random-token>` returns **404** (not a
   redirect and not an error page); a token created in the DB for a test folder renders the folder name and
   file list, and contains no `user_id`, folder id or code.
3. Signed in: the tree shows JS/TS/Python/etc. icons with the right colours and the pane header matches;
   `…` on a file copies `/snippets/<slug>`; `…` on a folder creates a link the first time and copies the same
   link afterwards; Revoke kills it (page 404s); the Codebase bar's Share button does the same for the project.
4. Search: typing `graph` finds a snippet by title, a snippet by code, and a folder named `Graphs`; `%` and
   `_` in the query do not wildcard; an empty query shows the tab again; the tab links clear `q`.
5. DB untouched by the walk except the new `share_token` column writes.

## Not included

- Applying `0005`, pushing branches, touching the pending PR.
- `pg_trgm`/full-text search, search ranking or highlighting, searching other users' data.
- Sharing a folder with per-file grants, passwords, expiry dates, or a download/zip export.
- Official logo SVG art beyond the four drawn glyphs; dark/light theme switching for logos.
- Share links for the Snippets tab cards (`SnipetCard` already links to the public page).

## Result

Status: code done; branch `feat/share-and-search` (off `fix/codebase-ux`), not pushed. **`0005` is generated,
not applied** — folder sharing and the public share page stay inert until `migrate` runs (they fail with
"Sharing is not available yet" / a 404, never a crash).

**What changed**

- **Icons**: `components/LanguageIcon.tsx` — the 30 svgrepo SVGs from `public/asset/icon` (`javascript` → `js`,
  `markdown` for `.md`/`.mdx`, `scss` Sass logo, `dockerfile` Docker logo) via plain `<img>`, and a coloured
  monogram tile for `c`, `dart`, `r`, `elixir`, `plaintext` (and unknown values). Wired into the explorer file
  rows, the root files and `SnipetCard` (the card's `FileCode` is gone).
- **Schema**: `folders.share_token varchar(64)` + `folders_share_token_unique`;
  `migrations/0005_elite_thena.sql` is those two statements.
- **Sharing backend**: `createFolderShare`, `getFolderShare`, `revokeFolderShare` in `lib/actions/folders.ts`
  (auth first, `isUuid`, ownership in the WHERE, 32-hex token from `crypto.randomUUID()`). Public read is
  `lib/sharedFolder.ts` — **not** a `"use server"` module, imported only by the page; returns names + public
  slugs + language, never ids/user ids/code; unknown token, or SQLSTATE 42703 (column not migrated) → `null`.
- **Public page**: `app/share/[token]/page.tsx` (`ƒ` dynamic, no auth), nested folder list, files link to
  `/snippets/<slug>`, `notFound()` for a bad token, `robots: noindex`.
- **Share UI**: `components/ShareButton.tsx` in the project bar (create/copy, "Copied", Revoke);
  `lib/clipboard.ts` with a prompt fallback; explorer `…`/right-click menus gained **Share** on files (copies
  `/snippets/<slug>`) and **Share / Copy share link / Revoke link** on folders (token probed with
  `getFolderShare` when the menu opens), with a green notice line in the tree.
- **Search**: `searchSnippets(q)` (title or code `ilike`, 50 max) and `searchFolders(q)` (name) in
  `lib/actions/snipets.ts`, wildcard-escaped, owner-scoped; `components/SearchBox.tsx` (debounced 300 ms,
  Enter submits, clear returns to the tab) in the home header on both tabs and in the project bar;
  `/?q=` renders `SearchResults` (folders as links to their project with the full path, snippets as
  `SnipetCard`s, "nothing matches" state, "type at least two characters" for a 1-char query).
- `README.md` sharing section documents folder links, revoke and search scope.

**Verified**

- `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0 — `/share/[token]` shows up as a dynamic route,
  `/_not-found` stays static.
- `drizzle-kit generate` emitted only the two `folders` statements; **not applied**.
- Signed out (`curl`): `/?q=…` redirects to sign-in; `/share/<32-hex>` and `/share/not-a-token` render the
  404 boundary (body says "could not be found"); no errors in the dev log.

**Not verified**

- The signed-in walk: icons in the tree, Share on a file/folder colliding with the clipboard, Revoke killing
  the link, search results.
- The success path of `/share/<token>` needs `0005` applied first; today the missing column correctly makes
  the page a 404.

**Follow-up (same day):** `0005` was applied to the production database after the user approved `migrate`.
Verified: `folders.share_token varchar(64)` (nullable) exists, `folders_share_token_unique` is present,
`drizzle.__drizzle_migrations` has 11 rows (newest `1797364661690`), a second `migrate` applied nothing, and
the data is intact (41 snippets, 3 folders, 0 shared folders). Folder sharing and `/share/<token>` are live.
