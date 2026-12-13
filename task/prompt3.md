# Task 2: Nested folders for snippets

Status: waiting for approval
Depends on: Task 1 part A (security) being done — **it is**: `84e7e72` on `fix/security-hardening`
gives every action its own `auth()` and an ownership filter inside the DB query, which is what
makes a folder tree safe to build on. Branch off the current HEAD.

## Request

Folders inside folders, with snippets stored in them.

## Current state (with file paths)

There is **no** folder concept anywhere today — `grep -ri folder` returns nothing in `app/`,
`components/`, `db/`, `lib/`.

- `db/schema.ts` — `snippets` (id, user_id, author_name, slug, title, language, code, createdAt)
  is flat; `saved_snippets` has `unique(user_id, snippet_id)` with no relation to organisation.
- `lib/actions/snipets.ts` — the only snippet actions. Every one calls `auth()` itself, filters by
  `user_id` in the `WHERE`, and `parseSnippetInput` whitelists `SNIPPET_FIELDS = ["title",
  "language", "code"]` and **rejects unknown keys**, so `folder_id` cannot reach `.values()` until
  it is added to that whitelist with its own validation.
- `app/snippets/page.tsx` — flat 3-column grid from `getAllSnippets()`, no filtering, no sidebar.
- `app/page.tsx` — home page: "My Snippets" grid + saved grid.
- `app/new/page.tsx` → `components/SnippetEditor.tsx` (client) → `services/snippetService.ts` →
  `createSnippet`. `app/snippets/edit/[id]/page.tsx` checks ownership then reuses the same editor.
- `components/SnipetCard.tsx` — card with edit/delete (+ unsave) and a confirm dialog; reused by
  `/`, `/snippets`, `/saved`.
- `migrations/0000_volatile_whirlwind.sql` **is committed** (`5adedbb`, refreshed in `3e7c33f`),
  together with `migrations/meta/0000_snapshot.json` and `migrations/meta/_journal.json`; the working
  tree for `migrations/` is clean. It is still a **generated baseline only** in the sense that matters
  for this task: the live database was created with `drizzle-kit push` and has no
  `drizzle_migrations` history table, so `migrate` would try to replay the baseline and fail. That is
  a property of the database, not of the files being untracked.

## Steps

### Run order (authoritative — the phase bodies below follow this sequence)

1. **Code first:** A1–A4 edit `db/schema.ts`; B (actions, `db.batch()` deletions) → C (tree helpers,
   breadcrumbs) → D (UI). `npx tsc --noEmit` + `npm run build` at the end of each phase, so type errors
   surface while nothing else has changed.
2. **Generate the SQL, do not run it:** A5 → `0001_saved_snippets_unique` (custom) + `0002_folders`
   (generated). Then S4: read both and reject any `DROP`, `ALTER COLUMN … TYPE` or an unexpected
   `CREATE TABLE` for an existing table.
3. **Back up:** S1 identify the database → S2 record counts → S2b duplicate check → S3 one `pg_dump`
   into gitignored `backups/` (plus the `.gitignore` entry).
4. **Rehearse on a Neon branch:** A0a create branch → A0b measure drift → A0c duplicates on the copy →
   A0d baseline `0000` + `migrate` `0001`/`0002` → A0e build + browser walk against the branch.
5. **Get approval, then production:** A0f baseline + `migrate` on production → E1–E5 (counts, old shared
   link, folder privacy, three-level walk) → S5 (counts identical to S2).

The code does not depend on the database, so it comes first; everything from step 3 on is a gate that
production stays behind.

### Phase A0 — baseline and rehearse on a Neon branch (before any production write)

The order matters: **nothing runs against production until it has run clean on a branch.** Steps are
additive and can be repeated; a failed rehearsal costs a branch, not data.

- [ ] A0a. **Create a Neon branch** off the production database (`neonctl branches create --name
      folders-rehearsal`, or the console) and point a **temporary** `DATABASE_URL` at the branch. `.env.local`
      is not overwritten: the branch URL is passed per command (`DATABASE_URL=... npx drizzle-kit migrate`)
      and never printed. Confirm `select current_database(), version()` reports the branch.
- [ ] A0b. **Measure the drift on the branch** — this is what decides whether baselining is honest:
      does it already have `saved_snippets_user_snippet_unique`? Compare table by table against
      `migrations/meta/0000_snapshot.json` (`pg_indexes`, `information_schema.columns`, enum labels).
      Record the answer in this file.
- [ ] A0c. **Run the S2b duplicate queries on the branch.** If duplicates exist, the decision about
      deleting them is the user's, and it happens here — on a throwaway copy — before production is
      touched.
- [ ] A0d. **Baseline the branch, then `migrate` — there is only one migration path.** Create
      `drizzle.__drizzle_migrations` and insert exactly one row for `0000_volatile_whirlwind`:
      `created_at` = the journal's `when` (`1797174953085`), and `hash` = the sha256 of
      `migrations/0000_volatile_whirlwind.sql` (drizzle's own hashing, so compute it the same way and
      paste the hex — not a random value). The timestamp is what the migrator compares against
      `_journal.json`; a wrong value makes it either skip or replay the baseline. Then `npx
      drizzle-kit migrate` applies `0001` then `0002`. Verification: run `migrate` a second time and it
      must report nothing pending. **No `drizzle-kit push` anywhere in this task.**
- [ ] A0e. **Rehearse the whole feature on the branch — the branch URL must reach both processes.**
      `next build` and `next start` / `next dev` are separate processes and each loads `.env.local` on
      its own, so a URL passed only to the build command is dropped by the server, which then talks to
      **production**. Export it once in the shell that runs both, and run both from that same shell:

          export DATABASE_URL='postgresql://…'   # branch URL, never printed
          npx drizzle-kit migrate                # A0d, same shell
          npm run build
          npx next start                         # separate process, same exported env

      (PowerShell: `$env:DATABASE_URL='…'`.) An exported variable beats the file: Next's env loader only
      fills keys that are absent from `process.env`, and `drizzle.config.ts` calls dotenv without
      `override`, so `.env.local` cannot put production back. A new terminal loses the export — restart
      from the same shell, or pass `DATABASE_URL=… npx next start` inline.
      **Gate before the walk:** the running app must show the branch's own rows (the pre-migration count
      from A0a). If it shows production data the export was lost — stop and restart, do not click on.
      Then E2's walk — create the 3-level tree, move/rename/delete, open an old `/snippets/<slug>` link,
      try the depth cap and a case-only duplicate name. Counts before/after compared against the
      branch's pre-migration numbers.
- [ ] A0f. **Only then production.** Report the branch results, get the separate approval, and repeat
      A0d on production: baseline `0000` (same hash, same journal timestamp), then `migrate` applies
      `0001` + `0002`. The branch is deleted after production verifies.

### Phase A — schema (generate SQL, apply nothing)

- [ ] A1. Add `folders` to `db/schema.ts`: `id uuid pk default random`, `user_id varchar(255)
      not null`, `parent_id uuid null` (**null = root**), `name varchar(100) not null`,
      `created_at timestamp not null default now()`.
- [ ] A2. Keys:
      - `unique(id, user_id)` — redundant for uniqueness (`id` is already the PK) but required as the
        composite FK target; it exists for A2b and must not be "cleaned up" later.
      - A2b. composite FK `(parent_id, user_id) -> folders(id, user_id)` **`on delete restrict`**.
        `user_id` is part of the key, so the database itself refuses a folder whose parent belongs to
        another user — the tree cannot be cross-linked even if an action is buggy.
- [ ] A3. **Uniqueness is case-insensitive**, so "DSA" and "dsa" cannot both exist as siblings.
      `name` keeps the display casing; add `name_key varchar(100) generated always as
      (lower(btrim(name))) stored` and make the constraint
      `unique(user_id, parent_id, name_key) NULLS NOT DISTINCT` (drizzle: `unique(...).on(...)
      .nullsNotDistinct()`, generated column via `.generatedAlwaysAs(sql\`lower(btrim(name))\`)` — both
      confirmed in the drizzle docs). Two traps, both checked in A5/S4:
      - `NULLS NOT DISTINCT` is what makes the constraint bite at the **root**; a plain unique index
        treats every `NULL` parent as distinct and would allow two sibling root folders. Needs
        **Postgres 15+** — `select version()` first; on an older server, fall back to a unique index on
        `(user_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), name_key)`.
      - If drizzle's generated column does not emit valid SQL, the fallback is a plain `name_key`
        column written by the action plus a `check (name_key = lower(btrim(name)))` — never a silent
        case-sensitive constraint. The action still normalises (`trim`, then compare `lower`) so the
        error message arrives before the database has to reject anything.
- [ ] A4. Add `snippets.folder_id uuid null` with composite FK
      **`(folder_id, user_id) -> folders(id, user_id)`** — same `user_id`-in-the-key trick as A2b, so a
      snippet can never be filed into another user's folder, enforced by the database rather than only
      by B6. Plus an index on `(user_id, folder_id)` for the filtered list.
      **Delete action must be `restrict`, not `set null`:** a composite `ON DELETE SET NULL` nulls
      *every* referencing column, and `snippets.user_id` is `NOT NULL`, so a folder delete would fail
      with a not-null violation. Postgres 15 can do `ON DELETE SET NULL (folder_id)` (column list), but
      drizzle-kit's schema DSL cannot express it, which would mean hand-editing generated SQL on every
      migration. So: `on delete restrict`, and B5 unfiles the snippets explicitly inside its
      transaction. Unfiling still works normally because a composite FK is `MATCH SIMPLE` by default —
      when `folder_id` is null the constraint is not checked at all.
- [ ] A5. **Two migration files, in this order:**
      1. `0001_saved_snippets_unique` — **custom**, because `generate` cannot produce it (the constraint
         is already in `schema.ts` and the `0000` snapshot, so a diff shows no change; see Risks).
         `npx drizzle-kit generate --custom --name saved_snippets_unique` creates the empty `.sql` plus
         its journal entry and snapshot, then the SQL is written by hand and guarded so it is safe on
         an environment that already has it:
         ```sql
         alter table "saved_snippets"
           add constraint "saved_snippets_user_snippet_unique"
           unique ("user_id", "snippet_id");
         ```
         wrapped in `do $$ begin if not exists (select 1 from pg_constraint where conname =
         'saved_snippets_user_snippet_unique') then … end if; end $$;`. It runs **after** S2b, because it
         fails on duplicates.
      2. `0002_folders` — plain `npx drizzle-kit generate`: `CREATE TABLE folders`, its keys/indexes, and
         `ALTER TABLE snippets ADD COLUMN folder_id` + FK + index.
      **Stop here, show both `.sql` files, and get separate approval before `drizzle-kit migrate`.** Per
      the project rules no migration touches the real database without that separate yes — and the first
      `migrate` runs against the **branch** (A0d), never production.

### Phase B — server actions (`lib/actions/folders.ts`, new)

Each export repeats the house pattern: `auth()` outside `try/catch`, ownership inside the `WHERE`,
runtime validation of every argument, no user id from the client.

- [ ] B1. `listFolders()` → the user's folders (id, name, parent_id), plus per-folder snippet counts
      in one grouped query. Ownership filter in SQL.
- [ ] B2. `createFolder({ name, parentId })` — trim, 1–100 chars (matches the column), reject `/` and
      control characters, reject a sibling whose `lower(name)` already exists (case-insensitive, A3);
      `parentId` must be null or a folder owned by the session user, and depth must stay under C3's cap.
- [ ] B3. `renameFolder(id, name)` — same validation, ownership in `WHERE`.
- [ ] B4. **Removed by decision — there is no `moveFolder`.** A folder is created where it is created
      and stays there; only snippets are moved. This deletes a whole class of problems: with no
      reparenting, a folder's parent must already exist and a brand-new folder has no children, so a
      **cycle is impossible by construction** and the ancestor-walk guard is not needed. Only the depth
      check on create (C3) survives. Consequence to accept: fixing a wrongly nested folder means
      deleting it and recreating it (its snippets land in Unfiled), which D5's dialog must say.
- [ ] B5. `deleteFolder(id)` — **`restrict` means the cascade must be written out**. The database
      refuses to delete a folder that still has children or filed snippets, so `deleteFolder(id)`
      first counts what is inside and returns `{ success: false, error: 'Folder is not empty' }`. With
      `{ recursive: true }` (sent only from the "delete folder and its subfolders" branch of the
      dialog) it deletes the subtree in **one `db.batch()`** — see the driver note above; there is no
      interactive transaction here — with statements in this exact order:
      1. `update snippets set folder_id = null where user_id = $me and folder_id in (<subtree ids>)` —
         unfile first, so nothing references the folders we are about to delete;
      2. one `delete from folders where user_id = $me and id = <id>` per folder, **deepest first**
         (children before parents), because the self-FK is `restrict`: deleting a parent before its
         children fails, and getting this order wrong is the most likely bug in the whole feature.
      `db.batch()` is atomic — any failing statement rolls the lot back — so a partly deleted subtree
      is not possible. Returns the subfolder and unfiled-snippet counts so the dialog can state them.
- [ ] B6. `moveSnippet(snippetId, folderId)` — both must be owned by the session user.
- [ ] B7. Extend `parseSnippetInput` in `lib/actions/snipets.ts` with a `folder_id` field
      (`uuid | null`) validated against ownership; wire it through `createSnippet`/`updateSnippet`
      and `revalidatePath` the affected folder views.
- [ ] B8. **Turn database rejections into readable messages** instead of a generic failure. The
      constraints are the source of truth, so the action catches the Postgres error code and maps it:
      - `23505` on `folders_user_parent_name_*` → `A folder named "<name>" already exists here.`
      - `23503` (foreign key, `restrict`) on delete → `This folder is not empty — move or delete what
        is inside it first.`
      - `23503` on create/move parent → `That parent folder no longer exists.` Re-fetch and retry.
      Anything else keeps the existing generic message and is logged server-side. The raw database
      error text is never returned to the client (it carries table and constraint names), and the
      check is a *catch*, not a pre-flight `SELECT` — a pre-check would race with a concurrent insert.
- [ ] B10. **The public read must not return `folder_id`.** `getSnippetBySlug` currently does
      `db.select()` — every column — so once `snippets.folder_id` exists it would ship to the public
      `/snippets/<slug>` page and into that page's RSC payload. Replace the star-select with an
      explicit column list (`id, slug, title, language, code, author_name, createdAt`) and give it its
      own `PublicSnippet` type in `app/types.ts`; ownership checks that need `user_id` keep using a
      separate server-only helper (the edit page already compares `snippet.user_id`, so that comparison
      moves to the helper), and nothing folder-related is ever in the public projection. E5 greps the
      rendered HTML for exactly this.
- [ ] B9. In the same file, name validation messages explicitly: empty → `Folder name is required.`,
      over 100 chars → `Folder name must be 100 characters or fewer.`, `/` → `Folder names cannot
      contain "/".`

### Phase C — tree building

- [ ] C1. `lib/folders.ts`: **pure** `getDescendantIds(tree, id)` + `getDepth(tree, id)` + a
      `sortFolders` comparator (case-insensitive by name, matching the list order), no DB import — the
      delete path (B5) and the depth cap (C3) share one implementation that can be reasoned about
      without a database. No cycle guard is needed any more (B4 removed).
- [ ] C2. `getFolderBreadcrumb(id)` in `lib/actions/folders.ts` — **recursive query, not an in-memory
      walk**, scoped to the session user:
      `with recursive chain as (select id, parent_id, name, 0 as depth from folders where id = $1 and
      user_id = $2 union all select f.id, f.parent_id, f.name, c.depth + 1 from folders f join chain c
      on f.id = c.parent_id where f.user_id = $2 and c.depth < 10) select * from chain order by depth
      desc;` — the `depth < 10` bound is not a cycle guard any more (B4 removed, so cycles cannot form);
      it is what stops a hand-written bad row from making the database loop. Returns root → leaf.
- [ ] C3. `MAX_FOLDER_DEPTH = 10` in one exported constant; `createFolder` refuses anything deeper,
      with the error naming the limit. `/folders/[id]` breadcrumbs come from C2, and "New subfolder"
      is hidden at depth 10 rather than failing on submit.

### Phase D — UI

- [ ] D1. **Navigation is breadcrumbs and rows only.** One folder at a time, no sidebar, no tree
      component: the list already shows the same folders as rows, and a second view of them would need
      client state to stay in sync. Cost to accept: no whole-structure view at a glance, and a deep
      folder takes a few breadcrumb clicks or a bookmark.
- [ ] D2. **Routing split** — `/snippets` is the root, `/folders/<id>` is one folder:
      - `app/snippets/page.tsx` lists the **root folders plus the unfiled snippets**, single column.
        No `?folder=` param: a folder has its own URL.
      - `app/folders/[id]/page.tsx` (new, Server Component) lists that folder's **subfolders plus its
        snippets** under the same breadcrumb. `getFolderById(id)` scoped by
        `user_id` in the `WHERE`; zero rows → `notFound()`, so another user's folder id is
        indistinguishable from a deleted one (no existence leak). A malformed uuid short-circuits to
        `notFound()` before the query.
      - Both pages keep `export const dynamic = 'force-dynamic'` and are protected by `proxy.ts`
        already — `/folders/...` is not in the public matcher, so no change to `proxy.ts`.
      - The public share route `/snippets/<slug>` is untouched and must stay that way; check E3.
- [ ] D3. `components/SnippetEditor.tsx`: a folder `<select>` (flat, indented with the full path so
      nesting is readable), preselected from `?folder=<id>` when arriving from a folder page's "Create
      New Snippet" link and from the snippet's `folder_id` on edit. The param is validated
      server-side against ownership; a bad value just falls back to "Unfiled".
- [ ] D4. `components/SnipetCard.tsx`: a "move to folder" control next to edit/delete, disabled on
      `/saved` (those snippets belong to other users and are not the user's to file).
- [ ] D5. Delete-folder confirm dialog that states plainly: subfolders are deleted, snippets move to
      "Unfiled" and are **not** deleted. When B5 answers `Folder is not empty`, the dialog keeps itself
      open, shows the message inline, and offers the explicit "delete folder and its subfolders" path
      (which sends `{ recursive: true }`) — never a silent second attempt.
- [ ] D6. Inline, non-blocking error text under the folder name field and inside the delete dialog for
      the B8/B9 messages (the surrounding pages use `alert()` today; a new feature should not add more
      of it — no unrelated rewrite of the existing `alert()` calls in `SnipetCard`).
- [ ] D7. States: `app/folders/[id]/loading.tsx`, empty states on both pages, and `not-found.tsx` for a
      missing or foreign folder id.
- [ ] D8. Phone width (breadcrumbs scroll horizontally instead of wrapping to three lines, rows stay
      tappable) and keyboard reachability (visible focus ring, menu on a sibling button, no button
      nested inside an anchor).
- [ ] D9. `app/page.tsx`: keep "Recent snippets" + saved, add a `Browse My Library` link; no folder tree
      on the dashboard.

### Phase E — verify

- [ ] E1. `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- [ ] E2. Headless browser pass on the dev server: create a 3-level tree, try a 4th level at the cap
      and at 11 (must be refused with the message, not a crash), try a duplicate name in the same
      folder in different casing ("DSA" then "dsa" → refused), move a snippet, rename a folder, delete
      a folder that contains a snippet and confirm the snippet is still reachable and unfiled.
- [ ] E3. **After the migration**, compare row counts against S2 (must be identical) and **open an old
      shared link** — a `/snippets/<slug>` URL that existed before the change, in a signed-out browser
      — to prove the public share route still resolves and that nothing about `folder_id` leaked into
      the title, description or OpenGraph metadata.
- [ ] E5. **Folder privacy, asserted rather than assumed.** In the signed-out session, fetch the raw
      HTML of a shared `/snippets/<slug>` whose snippet is filed inside a folder and grep it for the
      folder name, the folder id and the string `folder`: none may appear in the body, the `<meta>`
      tags or the RSC payload. Also check that `/folders/<id>` redirects a signed-out visitor to
      sign-in (not a 404 that would confirm existence) and that a *signed-in* visitor opening another
      user's `/folders/<id>` gets `notFound()`. `getSnippetBySlug` is the narrowed projection from B10 —
      `folder_id` and `user_id` are no longer in its `select`, so there is nothing to leak.
- [ ] E4. **Confirm the production baseline** after the migration: `drizzle.__drizzle_migrations` exists,
      the `0000` hash matches the branch rehearsal, and `npx drizzle-kit migrate` reports nothing
      pending. Only from that point is `migrate` a safe command in this repo; if the production schema
      does not match `db/schema.ts` after the migration, stop — a baseline written over drift is a lie every
      later migration builds on.

## Frontend

One shared list component, two pages, no new design language: reuse the existing dark surfaces
(`bg-gray-900/40`, `border-white/5`, the blue→purple accents) so this does not look bolted on.

- **`components/LibraryList.tsx`** (new, server-rendered, no client JS) — the GitHub file-list
  layout, used by **both** `/snippets` (renamed **"My Library"** in the heading and `<title>`) and
  `/folders/[id]`, so the two pages cannot drift:
  - a single-row list, not a card grid;
  - **folders first, then snippets**; each group sorted by name (`localeCompare` on `name` / `title`,
    case-insensitive) — not by `created_at`, which is what the current grid uses;
  - **folder row**: folder icon, name, snippet count, link to `/folders/<id>`, and an actions menu —
    new subfolder, rename, delete. **No drag, no reparenting** (B4 removed): a folder's place is fixed
    once created, and the menu says so instead of offering a move that does not exist;
  - **snippet row**: `FileCode` icon, title, language (dot from the existing `getLanguageColor` + name),
    date (`timeAgo`), and the same actions menu — edit, move to folder, delete;
  - **loading / empty / not-found are three distinct states**, not one blank box: `app/folders/[id]/
    loading.tsx` (skeleton rows, mirroring the existing `app/snippets/edit/[id]/loading.tsx` pattern),
    an empty state per page ("No folders yet", "Nothing in DSA yet"), and `not-found.tsx` for a
    missing or foreign folder id.

Top-level components used by the list:

- **`components/RowActionsMenu.tsx`** (new, `'use client'`): the `…` trigger. Icon button with an
  `aria-label`, `aria-expanded`, `Escape` closes, focus returns to the trigger, one menu open at a time,
  and the menu is `absolute`-positioned — not a fixed overlay that would clip inside the list.
- **`components/FolderDialog.tsx`** (new, `'use client'`) — one dialog in three modes (**new**, **rename**,
  **delete**) so they cannot drift on validation or messaging: inline error text under the field / in
  the body, submit disabled while pending, `Escape` and backdrop close, focus trapped and restored.
  **No `alert()`** in the new feature (D6); the server's `error` string from B8/B9 is rendered as-is
  because those strings are written for humans.
- **`components/FolderPicker.tsx`** (new, `'use client'`) — **one** indented, path-labelled folder list,
  used by both the editor's folder `<select>` (D3) and the "Move to" dialog (D4) so the two cannot
  disagree: `Unfiled` at the top, full path per folder (`DSA / Graphs / BFS`), capped at
  `MAX_FOLDER_DEPTH`. It only ever chooses a destination **for a snippet** — folders are not movable,
  so there is no self/descendant exclusion to get wrong (one less way to be subtly incorrect).
- **Header actions**: `New folder` (creates in the folder currently open; at the root on `/snippets`)
  and `New snippet` → `/new?folder=<current folder id>`, so a snippet created while browsing `DSA /
  Graphs` is filed there by default (still changeable in the editor's folder select, D3).
- **Breadcrumbs**: `My Library / DSA / Graphs`, rendered by the shared list header from C2's recursive
  query — `My Library` links to `/snippets`, every ancestor folder links to its `/folders/<id>`, and
  the last segment is plain text (`aria-current="page"`). `/folders/[id]` also sets
  `generateMetadata` to `Graphs · My Library` so tab titles stay meaningful.
- **Single column:** breadcrumbs on top, then the list. Nothing to keep in sync, and the page works at
  phone width without a drawer.
- **What is deliberately given up:** the 3-column card grid on `/snippets` (a file list replaces it),
  and reuse of `components/SnipetCard.tsx` there. `SnipetCard` stays as-is for `/` and `/saved`, which
  this task does not restyle.
- **Phone width and keyboard** (D8): no sidebar to collapse, so the layout is already single-column —
  breadcrumbs scroll horizontally instead of wrapping to three lines, and every row action is reachable
  by `Tab` with a visible focus ring. The row itself is a link and the menu is a sibling button (no
  button-inside-anchor, which the current `SnipetCard` gets away with only because it disables it).
- **`app/page.tsx`** (D9): the home page stays a dashboard — "Recent snippets" (the newest handful,
  `SnipetCard` unchanged) plus a `Browse My Library` link. It does **not** gain a folder tree.
- Client boundaries: only `RowActionsMenu`, `FolderDialog`, `FolderPicker` and the editor's select
  are `'use client'`; the list itself is a Server Component fed by `listFolders()` +
  `getAllSnippets(folderId)`.

## Files that will change

**Data layer**

- `db/schema.ts` — `folders` table, `snippets.folder_id`, both keys, the index
- `migrations/0001_saved_snippets_unique.sql` — **hand-written** (`generate --custom`), guarded;
  `migrations/0002_folders.sql` + `migrations/meta/*` — generated. Both applied only after separate
  approval, and `0001` first.
- **No `scripts/`** — removed by decision; recovery is one `pg_dump` plus the Neon branch (S3)

**Server logic**

- `lib/actions/folders.ts` — **new**: `listFolders`, `getFolderById`, `getFolderBreadcrumb`,
  `createFolder`, `renameFolder`, `deleteFolder`, `moveSnippet` (**no `moveFolder`**, B4)
- `lib/actions/snipets.ts` — `folder_id` in `SNIPPET_FIELDS` + validation, folder filter on
  `getAllSnippets`, folder counts, revalidation of `/folders/<id>`
- `lib/folders.ts` — new, pure helpers (descendants, depth, case-insensitive sort)
- `services/snippetService.ts` — **needs updating too**: it wraps `createSnippet` behind
  `CreateSnippetDTO` and currently drops anything beyond title/language/code, so the editor's folder
  choice would be lost silently without this
- `app/types.ts` — `CreateSnippetDTO` gains `folderId: string | null`

**UI — new**

- `components/LibraryList.tsx`, `components/RowActionsMenu.tsx`,
  `components/FolderDialog.tsx`, `components/FolderPicker.tsx`
- `app/folders/[id]/page.tsx`, `app/folders/[id]/loading.tsx`, `app/folders/[id]/not-found.tsx`

**UI — changed**

- `app/snippets/page.tsx` — "My Library", root folders + unfiled snippets, single column
- `app/page.tsx` — "Browse My Library" link, recent snippets kept
- `app/new/page.tsx` — passes `?folder=` through
- `components/SnippetEditor.tsx` — folder select, `folder_id` on create/update
- `components/SnipetCard.tsx` — "move to folder" on `/` only; untouched on `/saved`

**Config and docs**

- `.gitignore` — `backups/`
- `package.json` — **unchanged** (no new scripts, no dependency changes)
- `README.md` — one line in the security/backup notes: the recovery path is `pg_dump` + a Neon branch
- `progress.md`, `task/prompt3.md`

## Risks and breaking changes

- **Schema change on the live database.** Highest-risk item in this task. `folder_id` is nullable and
  `folders` is a new table, so the change is additive and existing rows stay valid — but it still needs
  the separate approval, and it runs through `migrate` behind a baseline, never `push`.
- **Cycle risk is gone, not mitigated.** Because `moveFolder` is removed (B4), nothing can reparent a
  folder: `createFolder` only ever points a brand-new empty folder at an existing one, which cannot
  close a loop. The `depth < 10` bound in C2's recursive query stays as a cheap guard against
  hand-written rows, not as the primary defence.
- **Depth 10 is enforced in the app, not by the schema.** A plain FK cannot express "no deeper than
  10"; a `CHECK` cannot see ancestors either. A hard database guarantee would need a trigger, which
  this plan does not add — so a hand-written `insert into folders` could still build a deeper chain.
  The read side survives that (C2 stops at 10) rather than looping; that is the accepted trade-off.
- **A wrong baseline is worse than no baseline.** If the `0000` row records the wrong hash or the
  wrong `created_at` (the migrator compares it against `_journal.json`'s `when`), `migrate` will
  consider `0000` pending and **replay the baseline** — `CREATE TYPE language`, `CREATE TABLE
  snippets` — against a populated database. That is exactly the failure this plan is built to avoid,
  and it is why A0d verifies with a second `migrate` that reports nothing pending before production is
  touched.
- **Delete semantics are enforced twice, and the two must agree.** The database blocks deleting a
  non-empty folder (`restrict` on both FKs); the app unfiles snippets and deletes the subtree deepest
  first in one `db.batch()`. If those drift — someone "fixing" a `restrict` into a `cascade` to make a
  red test go green — a folder delete starts destroying snippets. Most dangerous edit in this task;
  the plan pins `restrict` and the deepest-first order in writing.
- **Privacy:** `folder_id` and folder names are private metadata. The public snippet view
  (`/snippets/<slug>`, route is public in `proxy.ts`) must keep rendering only title/language/code/author
  — no breadcrumb, no folder name, no metadata leak.
- **`parseSnippetInput` rejects unknown keys by design.** Clients already sending only
  title/language/code keep working; a client sending `folder_id` before B7 lands fails loudly rather
  than silently ignoring it. Intentional.
- **`generate` diffs files, not the database.** It compares `schema.ts` against
  `migrations/meta/0000_snapshot.json`. So:
  - `generate` must emit *only* `CREATE TABLE folders` + the keys/indexes + `ALTER TABLE snippets ADD
    COLUMN folder_id`. If the 0000 snapshot is deleted, renamed or regenerated, `generate` no longer
    knows what exists and **will emit `CREATE TABLE snippets` / `CREATE TYPE language` all over again**
    — the same replay that a wrong baseline causes. Rule for this task: never delete or regenerate
    `migrations/meta/`; if the SQL in S4 contains a `CREATE TABLE` for an existing table, stop.
  - Drift that exists only in the live DB is **not** representable by `generate` and must not be
    papered over by `push`. The missing `saved_snippets_user_snippet_unique` from Task 1 is the live
    example: it is in `schema.ts` and the snapshot but (per `progress.md`) not in the database. It is
    therefore added by the hand-written `0001_saved_snippets_unique` (A5) after the S2b duplicate
    check, never folded into the folders migration.
- Breadcrumb URL shape is a decision, not a given: `/snippets` + `/folders/[id]` keeps
  `/snippets/<slug>` free for the public share route, which a `?folder=` param on the same path would
  have made ambiguous (`/snippets/abc123` is a snippet, not a folder). Deep links to a folder are
  shareable but require the session, which is correct since the page is protected.
- `@clerk/nextjs` / Next.js APIs are unchanged by this task; no version changes.

## How it will be verified

**Static:** `npx tsc --noEmit`, `npm run lint`, `npm run build` — all three reported with their exit
codes, never summarised as "passing".

**SQL, on the Neon branch (not production),** because these are the guarantees that live in the
database rather than in a page:

- *another user's folder* — `insert into snippets (…, folder_id, user_id) values (…, <other user's
  folder id>, <my user id>)` must fail with `23503`. Same for `update folders set parent_id = <other
  user's folder>` — the composite `(parent_id, user_id)` FK is what makes it fail.
- *duplicate name* — insert the same `(user_id, parent_id, name)` twice → `23505`; insert `DSA` and
  then `dsa` under the same parent → also `23505` (that is `name_key`, and the one a case-sensitive
  constraint would silently allow); insert the same name
  twice at the **root** (`parent_id is null`) → also `23505`, which is the `NULLS NOT DISTINCT` check
  and the one most likely to be silently wrong.
- *non-empty delete* — `delete from folders where id = <folder with a child or a filed snippet>` must
  fail with `23503`, and `delete from snippets` must be unaffected (the FK direction is snippets→folders,
  not the reverse).

**Browser, headless Chrome on the branch build:** the E2 walk — create a folder three levels deep
(`DSA / Graphs / BFS`), hit the depth cap (refused with a readable message, not a crash), try a
case-only duplicate name (`dsa` when `DSA` exists → refused), rename, move a snippet in and out, delete
a non-empty folder (inline "not empty" + explicit recursive path), then confirm the snippet survives as
Unfiled. Checked with `errors`, `console`, `network requests --status 4xx` and one screenshot; every
failure printed, not summarised.

**Privacy (E5):** signed-out fetch of a shared `/snippets/<slug>` greps clean for the folder name, its
id and `folder`; `/folders/<id>` sends a signed-out visitor to sign-in.

**What I cannot verify without help:** a genuine second *signed-in* user needs a real Clerk session,
so the action-level ownership paths are covered by the SQL constraints above plus reading the
`WHERE` clauses. If a second test account exists, say so and I will do the browser half properly
rather than claiming it.

## Database

This is the only part of the task that touches the live Neon database, and it is why Phase A stops at
"generate + show the SQL".

```
folders
  id          uuid         pk default gen_random_uuid()
  user_id     varchar(255) not null
  parent_id   uuid         null = root
  name        varchar(100) not null
  created_at  timestamp    not null default now()

  unique  (id, user_id)                                     -- FK target, not for uniqueness
  name_key    varchar(100) generated always as (lower(btrim(name))) stored
  unique  (user_id, parent_id, name_key) NULLS NOT DISTINCT  -- PG15+, case-insensitive (A3)
  foreign key (parent_id, user_id) -> folders (id, user_id) on delete restrict
  index   (user_id, parent_id)

snippets
  + folder_id uuid null                                    -- additive, null = unfiled
  + foreign key (folder_id, user_id) -> folders (id, user_id) on delete restrict
  + index   (user_id, folder_id)
```

- **Command: `npx drizzle-kit migrate`. No `push`, anywhere in this task.** One migration path only:
  baseline `0000` as already applied (its hash **and** the journal's `when` timestamp, so the migrator
  believes the live DB matches the baseline), then let `migrate` apply `0001` (custom, the missing
  constraint) and `0002` (folders). `push` is rejected here
  because it diffs against the live database and would silently fold unrelated drift into the schema,
  leaving `migrations/` describing something that never ran. With the baseline in place, `migrate`
  reports nothing pending before A5 and exactly one migration after it.
- **Driver constraint (verified in the drizzle docs):** `db` is `drizzle-orm/neon-http`, which has **no
  interactive transactions** — `db.transaction(async (tx) => …)` throws. Anything multi-statement uses
  `db.batch([...])`: one transaction, one HTTP round trip, results in input order, rollback on any
  failure. That is how B5's subtree delete is written.
- **Rule 3 — nothing queries `folders` before `0002` exists.** Not S2 (counts cover `snippets` and
  `saved_snippets`), not S2b (duplicate check covers `saved_snippets` and `snippets.slug`), not A0b
  (drift compares existing tables only). The first `folders` query in the whole plan is S5's
  `select count(*) from folders` = 0, after the migration. A query against a table that does not exist
  yet is the most likely way a rehearsal step fails for a reason that has nothing to do with the change.
- **Additive only.** No existing column is dropped, narrowed or retyped; no rows are rewritten;
  `folder_id` is nullable so every existing snippet stays valid as unfiled. No backfill needed.
- **Both FKs are `restrict`**, so the database refuses to delete a folder while subfolders or filed
  snippets still point at it. Consequence, stated plainly: the app must unfile snippets and delete the
  subtree itself, deepest first, in one `db.batch()` (B5). The benefit is that no `deleteFolder` bug
  can silently take snippets down with it; the cost is that a raw `delete from folders` now fails where
  a cascade would have quietly destroyed data.
- **Approval gate.** A1–A5 generate and inspect SQL; `migrate` itself is a separate yes, and the first
  run is on the Neon branch, not production.
- **Rollback if it goes wrong** (documented now, so it is not improvised later). Manual DDL alone is
  **not** a rollback: `drizzle.__drizzle_migrations` would keep its row for `0002`, so the next
  `migrate` reports nothing pending while the objects are gone — schema and history disagree, and a
  later re-apply silently does nothing. The migrator decides by comparing the journal `when` of each
  file against `created_at` of the **newest** history row, and stores `created_at = when`, so:
  1. Drop the objects: `drop index if exists snippets_user_folder_idx; alter table snippets drop column
     folder_id; drop table folders;` — safe, nothing else references them.
  2. Delete the history row by timestamp, never by hash:
     `delete from drizzle.__drizzle_migrations where created_at = 1797184086896;` — that is
     `0002_folders`'s journal `when`. If the run also applied `0001`, delete `1797184070856` as well and
     drop `saved_snippets_user_snippet_unique`. Rows must be removed newest first: the migrator only
     reads the newest row, so deleting an older one changes nothing while a newer one sits above it.
  3. Verify with `select id, created_at from drizzle.__drizzle_migrations order by created_at desc limit
     1` — it must be the row below the one just deleted. The next `migrate` then treats the rolled-back
     migration as pending again, which is the whole point of the rollback.
- Facts I will check against the live server before A3: the Postgres version (`NULLS NOT DISTINCT`
  needs 15+) and `select count(*) from snippets` / `from saved_snippets`, so the "nothing was lost"
  claim after the migration is measured rather than assumed.

## Data safety (before any schema change)

Run in this order, **before** the approval gate, and paste the output into this file. Nothing below
writes to the database.

- [ ] S1. **Confirm which database it is.** `.env.local` holds a single `DATABASE_URL`. Check it
      resolves to a Neon host, read `select current_database(), version()`, and check whether it is the
      same database the deployed site (`codeshare.arafatlab.bond`) uses. If it is production: stop and
      ask, and prefer a Neon branch/copy for the first `migrate`. Password and full URL are never printed —
      only host, database name and version.
- [ ] S2. **Record baseline counts**: `select count(*) from snippets;`, `select count(*) from
      saved_snippets;`, `select count(*) from pg_tables where schemaname='public';`. These are the
      numbers the after-migration check compares against.
- [ ] S2b. **Find duplicates before any unique constraint is added** — `0001` adds one on
      `saved_snippets`, `0002` adds two on
      `folders`, and a third is already waiting from Task 1: `saved_snippets_user_snippet_unique` is in
      `db/schema.ts` and the baseline SQL but is listed in `progress.md` as *not yet applied to the live
      database*. Duplicate rows make the constraint fail and abort the migration. Read-only queries,
      run and pasted into this file:
      `select user_id, snippet_id, count(*) from saved_snippets group by 1,2 having count(*) > 1;`,
      `select slug, count(*) from snippets group by 1 having count(*) > 1;` (that second one must already
      be clean — `slug` is unique in the schema). **Only tables that already exist are queried here:**
      nothing touches `folders` before `0002` creates it (rule 3 below), and after `0002` the table is
      empty, so duplicate folder names cannot exist yet — the constraint protects future inserts, not
      existing rows. **Then stop and ask before deleting anything.** The
      de-duplication I would propose is
      `delete from saved_snippets a using saved_snippets b where a.user_id = b.user_id and a.snippet_id =
      b.snippet_id and (a.saved_at, a.id) > (b.saved_at, b.id);` (keeps the earliest save per user and
      snippet) — but which row survives, and whether the constraint goes on their live data at all, is
      the user's call, not mine.
- [ ] S3. **One backup, taken once, before anything runs.** A single `pg_dump -Fc` of the database
      into `backups/<date>.dump`, with `.gitignore` gaining `backups/` so it can never be committed,
      and the file checked as non-empty (`pg_restore -l` lists its contents). That is the whole backup
      story: **one dump plus the Neon branch**. No `scripts/backup.ts`, no `scripts/restore.ts`, no
      server-side `create table … as select` copies — a second mechanism that nobody rehearses is a
      liability, not a safety net. Restoring, if it is ever needed, is `pg_restore` into a fresh branch.
- [ ] S4. **Review the exact DDL** from `drizzle-kit generate` in `migrations/`: it must contain only
      `CREATE TABLE folders`, `CREATE UNIQUE INDEX`/`ALTER TABLE ... ADD CONSTRAINT` for the keys, and
      `ALTER TABLE snippets ADD COLUMN folder_id` + FK + index. Any `DROP`, any `ALTER COLUMN ... TYPE`,
      or any `NOT NULL` without a default on an existing table means the plan is wrong: stop and re-read
      the schema diff.
- [ ] S5. After the approved migration: re-run S2 and compare. Counts must be **identical**, the new
      column must be `100% null`, and `select count(*) from folders` must be 0 (this is the first point
      in the whole plan that may query `folders`). The `pg_dump` from S3 stays on disk until the user
      says to delete it — nothing drops it automatically.
- [ ] S6. **No backup or restore scripts.** Removed by decision (see S3). `package.json` gains **no**
      `db:backup` / `db:restore` entries and the README's scripts table is unchanged — one `pg_dump`
      plus the Neon branch is the documented recovery path, and adding a second one would mean two
      things to keep correct against a schema that is about to change.

## Assumptions (tell me if any is wrong)

1. Folders are **private** to their owner; there is no public folder page and no folder sharing.
2. Deleting a folder deletes its subfolders (explicitly, deepest first) and keeps its snippets by
   moving them to "Unfiled" — never a cascade delete of snippets.
3. Only **snippets** move. Folders cannot be reparented (no `moveFolder`), and moving is a menu +
   picker, not drag-and-drop.
5. Folder names are unique per parent **ignoring case**; display casing is preserved.
4. Saved snippets (other users' snippets) live only under `/saved` and never get filed into folders.

## Not included

- **Drag-and-drop.** Moving is a menu + picker. Keyboard-reachable and testable; DnD is a separate
  job with its own accessibility story.
- **Folders for saved snippets**, folder sharing, public folder URLs, folder-level visibility.
- Search, tagging, sorting controls, favourites/starred folders, folder colours or icons, manual order.
- **A hard database guarantee for depth 10** — that needs a trigger, which is deliberately out of
  scope (the read path is bounded instead, see Risks).
- **No test framework.** The repo has none today (`npm run lint` is the only check). I am not adding
  Vitest/Jest/Playwright as a drive-by: the SQL constraint checks and the headless walk cover this
  task. If you want a real test suite, that is its own plan with its own dependency decision.
- **No rewrite of the existing `alert()` calls** in `SnipetCard`, no restyling of `/` or `/saved`, no
  change to the 3-column card grid those two pages use.
- No small-multiples/perf work on the dashboard, no pagination, no virtualisation of long lists.
- **No production database writes in this task's code phase.** The baseline and `migrate` happen in
  Phase A0/E4, each behind its own approval, on a branch first.
- Any change to `proxy.ts`, the Clerk setup or keys, `constant/languages.ts`, dependencies, or
  `package.json` (untouched — no backup/restore scripts either).
