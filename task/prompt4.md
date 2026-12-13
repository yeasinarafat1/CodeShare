# Task 3: Apply the folder migrations to the production database

Status: done

## Request

The nested-folder feature exists in code on `feat/nested-folders`, but the live Neon database has no
`folders` table and no `snippets.folder_id`, so that branch fails on every snippet read/write. The user
wants the folder structure back: apply `0001` + `0002` to production, then work on that branch.

## Current state (measured read-only, this session)

- **Checked out:** `fix/security-hardening` (no `folder` references anywhere; matches the live schema).
  `feat/nested-folders` tip is `7820e20` (docs-only on top of `2ccda9e`); it carries
  `migrations/0001_saved_snippets_unique.sql` (hand-written, guarded) and `migrations/0002_folders.sql`
  (generated), and passed `tsc` / `lint` / `build` when it was written.
- **Production DB** (`ep-autumn-union-adrq1jv2-pooler.c-2.us-east-1.aws.neon.tech`):
  `snippets` **34**, `saved_snippets` **0**, `public.folders` **absent**, `snippets.folder_id`
  **absent**, `saved_snippets_user_snippet_unique` **absent**.
- **`drizzle.__drizzle_migrations`** currently has **5** rows, newest `created_at`
  `2025-12-12T17:33:10.742Z` (id 5, hash `c256b8c68446…`). None of the 5 hashes matches a file in
  `migrations/`.
- **`0000_volatile_whirlwind.sql`**: journal `when` = `1797174953085`; on-disk `sha256` =
  `c38ebb0821a2ef420b2b85855b7333111d8c950c439b54c81b1c7750f37c68a2`. The file is byte-identical on
  both branches (LF, 1138 bytes), so the hash used in the rehearsal is the right one here.
- Because `1797174953085` is newer than the newest history row, the migrator treats `0000` as pending
  and would replay `CREATE TYPE "public"."language"` → fails, aborts inside a transaction, no data loss,
  but `migrate` can never succeed. The baseline row is therefore mandatory.
- **Rehearsal already done** on a throwaway Neon branch: baseline row + `migrate` + second `migrate` +
  signed-in browser walk all passed (steps 0–7 in `task/issues-nested-folders.md`). No code change is
  needed; this task is the production run of the same steps.

## Steps

- [x] 1. Confirm the worked-in snippet from this session is the only new production row: `snippets` = 34,
      `saved_snippets` = 0. Stop and ask if either number moved.
- [x] 2. **Rollback point (user action available):** `pg_dump`, `psql`, `neonctl` are absent and
      `NEON_API_KEY` is unset on this machine. Ask the user to create one Neon branch from **HEAD** in
      the console (the rehearsal branch predates today's 34th row). If they decline, record that the only
      rollback is the migrations' own transactionality plus re-running `0000`-derived SQL by hand.
- [x] 3. Announce the target host and the current row counts, then **stop for one explicit "go"** before
      the first write (AGENTS.md requires separate approval for a production migration).
- [x] 4. **Write** the baseline history row, guarded so it is idempotent:
      `insert into drizzle.__drizzle_migrations (hash, created_at) select 'c38ebb08…68a2', 1797174953085
      where not exists (select 1 from drizzle.__drizzle_migrations where hash = 'c38ebb08…68a2')`.
- [x] 5. **Verify by `SELECT` only:** newest row is `c38ebb08…68a2` with `created_at` exactly
      `1797174953085`. No `migrate` in this step.
- [x] 6. **Write** `npx drizzle-kit migrate` (on `feat/nested-folders`, so `0001` + `0002` are the
      pending entries). Expect exactly two `CREATE`-only migrations and no `DROP`.
- [x] 7. Verify: `folders` present with 6 columns and generated `name_key`; `snippets.folder_id` present;
      `folders` self-FK and `snippets`→`folders` FK both `on delete restrict`; both indexes present;
      `saved_snippets_user_snippet_unique` present; **counts still 34 / 0**; `folder_id` null for all 34.
- [x] 8. Run `migrate` a second time — it must add no rows (history = 5 old + 3 ours).
- [~] 9. Stay on `feat/nested-folders`, restart the dev server on `:3000`, and in the browser: create a
      snippet (the flow that failed before), create `DSA / Graphs`, nest one level, move a snippet in and
      out, and open an old shared `/snippets/<slug>` link signed out.
- [x] 10. Run `npx tsc --noEmit`, `npm run lint`, `npm run build` on the branch and report each result.
- [x] 11. Update `progress.md`: status, what was applied to production, counts before/after, and what was
      not verified.

## Files that will change

- The production database: `drizzle.__drizzle_migrations` (1 row), `public.folders` (new table + index),
  `snippets.folder_id` (new nullable column + index), `saved_snippets_user_snippet_unique` (new
  constraint). No existing row is updated or deleted; no column is dropped or altered.
- `progress.md` (docs only).
- No application code changes in this task.

## Risks and breaking changes

- **Wrong baseline value** → the migrator replays `0000`, fails at `CREATE TYPE "public"."language"`,
  and the transaction rolls back. No data loss, but `migrate` stays blocked. Mitigated by step 5.
- **`0001` on live data**: the constraint is `unique (user_id, snippet_id)` on `saved_snippets`, which has
  **0** rows, so it cannot fail on duplicates. It is also guarded on `pg_constraint`.
- **`0002` adds a nullable column and a new table** — additive only, safe for the running app, and old
  deployments that do not know `folder_id` keep working.
- **`fix/security-hardening` / `main` code cannot run against the migrated DB?** They ignore the new
  column, so they keep working; this is not a one-way door.
- **Old history rows (ids 1–5)** are left untouched by decision; they sit below the baseline and stop
  mattering.

## How it will be verified

- `SELECT` before/after for history rows, object presence and row counts.
- A second `migrate` reporting nothing pending.
- The browser walk in step 9, including the create-snippet flow that is currently failing.
- `tsc` / `lint` / `build` on the branch.

## Not included

- Merging `feat/nested-folders` into `main`, or deploying to `codeshare.arafatlab.bond`.
- Any change to the folder UI (breadcrumbs, move control, depth cap) — already implemented.
- Triaging the `npm audit` advisories.

## Result

**Applied to production.** Host `ep-autumn-union-adrq1jv2-pooler.c-2.us-east-1.aws.neon.tech`.

- Rollback point: no Neon branch was created (no `pg_dump` / `neonctl` / `NEON_API_KEY` here and the user
  did not create one in the console). **Deviation:** a full JSON export of `snippets`, `saved_snippets`
  and `drizzle.__drizzle_migrations` was written *outside* the repo, 32 KB, before any write:
  `D:\Web dev\codeshare-db-backup-20261214-005404.json`.
- Pre-state: `snippets` 34, `saved_snippets` 0, history 5 rows, newest `2025-12-12T17:33:10.742Z`.
- Baseline row inserted guarded (id 6), hash `c38ebb0821a2…68a2`, `created_at` `1797174953085`; verified by
  `SELECT` — newest row is the baseline, so `0000` stopped being pending.
- `npx drizzle-kit migrate` applied `0001` + `0002` on the `feat/nested-folders` checkout.
- Objects verified by `SELECT`: `folders` with `id, user_id, parent_id, name, name_key (GENERATED),
  created_at`; `unique(id, user_id)`; `unique NULLS NOT DISTINCT (user_id, parent_id, name_key)`;
  self-FK `(parent_id, user_id) -> folders(id, user_id) ON DELETE RESTRICT`;
  `snippets.folder_id uuid null` with `snippets_folder_user_fk ... ON DELETE RESTRICT`;
  indexes `folders_user_parent_idx`, `snippets_user_folder_idx`; `saved_snippets_user_snippet_unique`.
- Counts after: `snippets` 34, `saved_snippets` 0, `folders` 0, `folder_id` non-null **0**, history 8
  rows (5 old + 3 ours). A second `migrate` added no rows.
- `npx tsc --noEmit` exit 0; `npm run lint` clean; `npm run build` succeeded with `/folders/[id]` in the
  route table.
- Dev server restarted on `feat/nested-folders` (`:3000`, PID 19216); `/`, `/snippets`, `/new` answer 307
  to `/sign-in` when signed out and the fresh dev log has **0** error lines (no more `folders` query
  failures).

**Not verified:** the signed-in browser walk (step 9) — creating a folder, nesting, moving a snippet and
the create-snippet save need the user's Clerk session. That is the only open item.
