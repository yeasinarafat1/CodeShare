# Nested folders — issues found while implementing, for review

Branch `feat/nested-folders`, commit `5a66080`. Code, schema and both migration files are written and
pass `tsc` / `lint` / `build`. **No database has been written to.** This file lists everything that is
open, ordered by whether it blocks the next step.

---

## Blockers

### 1. `.env.rehearsal` does not exist — the rehearsal cannot start

- Checked: `ls -a` in `D:\Web dev\codeshare` shows only `.env` and `.env.local`; `test -f .env.rehearsal`
  → not found; also searched `D:\Web dev` one level down. Nothing.
- Needed: `D:\Web dev\codeshare\.env.rehearsal` containing one line,
  `DATABASE_URL=postgresql://…` with the rehearsal branch's **pooled** connection string.
- Nothing else is blocking; the rehearsal steps are listed below and ready to run.

### 2. The migration history table is stale, and its two rows are from a migration set that no longer exists

**Correction to an earlier note in this file:** the table has **five** rows, not two — my first read was
truncated by a `tail`, and I reported only the last two. Full list, now read untruncated:

```
1  hash 8f7e301f1233…   created_at 2025-12-11T17:21:52Z
2  hash 56a6ff2c3f46…   created_at 2025-12-11T17:30:49Z
3  hash dcb455f6119f…   created_at 2025-12-12T09:34:17Z
4  hash 5fc246662057…   created_at 2025-12-12T12:16:28Z
5  hash c256b8c68446…   created_at 2025-12-12T17:33:10Z   <- newest
```

The conclusion is unchanged: the newest `created_at` is 2025-12-12, `0000`'s journal `when` is
2026-12-13, so `0000` is treated as pending. The earlier statement was wrong about the count, not about
the effect.

- `drizzle.__drizzle_migrations` **already exists** and is not empty (5 rows).
- Neither hash matches any file in `migrations/`. I hashed every historic version of
  `0000_volatile_whirlwind.sql` across all commits that touched it; only `3e7c33f`'s version exists,
  hash `c38ebb0821a2…68a2`. So these rows were written by a `migrate` run against a migrations folder
  that has since been removed.
- Effect: the migrator applies entries whose journal `when` is newer than the newest `created_at`. The
  newest is 2025-12-12, while `0000`'s `when` is 2026-12-13 — so `0000` counts as **pending** and would
  be replayed. Realistically that fails at `CREATE TYPE "public"."language"` (`already exists`) and
  aborts inside a transaction, so no data is lost — but `migrate` can never succeed until the baseline
  row exists.
- Fix: one row for `0000` with hash `c38ebb08…68a2` and `created_at` **exactly `1797174953085`**.
- **Decided: leave the two old rows alone.** They sit below the newest `created_at` and stop
  influencing the migrator once the baseline row is in. No delete, no update, no touching them.

### 3. The live database is missing one constraint, so `0001` is required

Drift between the live schema and the `0000` snapshot — exactly one difference:

| Object | Snapshot `0000` | Live DB |
|---|---|---|
| `public.snippets` (8 columns) | ✓ | ✓ |
| `public.saved_snippets` (4 columns) | ✓ | ✓ |
| both primary keys | ✓ | ✓ |
| `snippets_slug_unique` | ✓ | ✓ |
| `saved_snippets_snippet_id_snippets_id_fk` (cascade) | ✓ | ✓ |
| enum `language`, 20 labels in order | ✓ | ✓ |
| **`saved_snippets_user_snippet_unique`** | ✓ | **absent** |

Nothing exists live that the snapshot does not describe. `drizzle-kit generate` cannot produce this
difference (it diffs `schema.ts` against the snapshot, which already has the constraint), which is why
`0001_saved_snippets_unique.sql` is hand-written and guarded on `pg_constraint`.

Scope note: this drift check covered columns, enum labels and PK/unique/FK constraints. It did not
compare standalone (non-constraint) indexes — `0000` declares none, and live has none, so there is
nothing there to differ, but the check was not run.

---

## Not blocking, but you should know

### 4. No database tooling on this machine

`psql`, `pg_dump`, `pg_restore`, `neonctl` are all **missing**; `NEON_API_KEY` / `NEON_PROJECT_ID` are
unset. Per your decision, the untouched branch is the backup and `pg_dump` is skipped. Consequence: if
the branch turns out not to be a clone of today's data, there is no local dump to fall back on.

### 5. Branch identity is unverified

A branch created from an older point-in-time is a fine rehearsal target but **not** a backup of today's
33 snippets. First read-only step on the branch is `count(*)`: `snippets` must be **33** and
`saved_snippets` **0**. If it is not, I stop and ask you to branch from HEAD instead.

### 6. Test account for the signed-in browser steps — arranged

Steps 6–7 (create the tree, depth cap, case-only duplicate, move, rename, recursive delete) and the
folder-privacy check need a signed-in session. **You will create a test account** and pass the
credentials; until then steps 0–5 can run and the browser half stays **unverified**, not reported as
passing. The account must exist in the same Clerk **test** instance `.env.local` points at
(`immense-ray-99.clerk.accounts.dev`), otherwise sign-in fails at the redirect.

### 7. `feat/nested-folders` breaks the app until the migration runs

`/snippets`, `/folders/[id]` and `/new` now query a `folders` table that does not exist in production
yet, so those pages will error on this branch. If your dev server on `:3000` is open, that is why. Stay
on `main` / `fix/hydration-warning-extensions` until the migrations have been applied and verified.

### 8. No move control on the home cards — decided, current code is correct

The plan had a move control on `SnipetCard` (used by `/` and `/saved`); it is only in `LibraryList`
(`/snippets` and `/folders/[id]`). **Your decision: no move control on the home cards.** So the current
implementation is final — snippets are moved from My Library, and `SnipetCard` stays un-restyled.

### 9. The rehearsal connection string is pooled, not direct

You said the file holds the direct connection string; the host in it is
`ep-solitary-rain-aduslc74-pooler.c-2.us-east-1.aws.neon.tech` — the **pooler** host. Neon's pooler
handles DDL fine, so I am proceeding, but the direct host (`…-pooler` removed) is the fallback if
`migrate` errors. I will report which host was used rather than silently switching.

### 10. Localhost needs the Clerk test key

A `pk_live_…` key is rejected against `localhost` (`Production Keys are only allowed for domain
"codeshare.arafatlab.bond"`). `.env.local` currently has the test key; the rehearsal build inherits it.

---

## Rehearsal results on the branch — steps 0–5 done, step 7 done, step 6 waiting

| Step | Result |
|---|---|
| 0 | branch host `ep-solitary-rain-aduslc74-pooler…` ≠ production; **snippets 33 / saved 0 on both** → branch is a clone of today's data |
| 1 | drift = only the missing `saved_snippets_user_snippet_unique` |
| 2 | baseline row inserted, verified by `SELECT`: newest = `c38ebb08…`, `1797174953085`; `0000` no longer pending |
| 3 | `migrate` applied `0001` + `0002`: constraint present, `folders` present (6 columns, `name_key` GENERATED), `snippets.folder_id` present, both composite `restrict` FKs and both indexes present, **counts still 33 / 0**, `folder_id` null for all 33 |
| 4 | second `migrate` added no rows (history 8 = 5 old + 3 ours, all three file hashes recorded) |
| 5 | dev server against the branch on `:3100` inside a throwaway copy, app compiles and serves |
| 7 | signed-out: `/snippets/<slug>` → 200 and renders; `folder`, `folder_id`, `user_id`, "My Library", "Unfiled" all **0 occurrences** in its HTML; `/snippets`, `/new`, `/saved`, `/folders/<uuid>` → 307 to `/sign-in` |
| 6 | **passed** (after two fixes, see below) |

Step 6 detail, signed in as the test account on the branch:

- created `DSA` → `Graphs` → `BFS`; breadcrumb `My Library / DSA / Graphs / BFS` with ancestors as
  links and the last segment as plain text;
- move picker labels were exactly `Unfiled`, `DSA`, `DSA / Graphs`, `DSA / Graphs / BFS`;
- moved a snippet into `BFS` (root list count dropped, folder row showed "1 item"), then out again;
- `dsa` beside `DSA` → inline "A folder named \"dsa\" already exists here.";
- renamed `Graphs` → `Graph theory`;
- deleting `DSA` → first click refused inline ("This folder is not empty — move or delete what is
  inside it first."), an explicit **Delete all** button appeared, subtree removed, snippet back to
  Unfiled, `snippets` still 33 and `folders` 0 afterwards.

**Two real bugs were found this way and fixed in `2ccda9e`:** (a) `errorCode()` ignored
`DrizzleQueryError.cause`, so a genuine `23505` was reported as "Failed to create folder";
(b) the duplicate pre-check compared names case-sensitively first, so `dsa` fell through to the
database. Also (c): folder delete always sent `recursive: true`, so one click removed a subtree — the
first attempt is now non-recursive and the recursive path needs its own button.

**Still unverified by hand:** the depth cap of 10 — reaching it in the UI means creating ten nested
folders, so the guard is verified by reading `createFolder`/`getDepth`, not by a browser run.

Rehearsal sandbox: `D:\Web dev\codeshare\.rehearsal` (copy of the app + its own `.env.local` pointing at the
branch). Untracked, deleted when the rehearsal ends. Note for next time: the first attempt missed
`proxy.ts`, so every protected page answered 200 — the auth checks above only became meaningful after
copying it in.

## Rehearsal plan (unchanged, waiting on issue 1)

| # | Step | Pass condition |
|---|---|---|
| 0 | Read-only on the branch: host, counts | counts match **production's live counts read at run time** (not a hard-coded 33), `saved_snippets` 0 |
| 1 | Read-only: drift vs `0000` | only the missing `saved_snippets_user_snippet_unique` |
| 2 | **Write** baseline row `0000`, then verify with a **`SELECT` only** | newest row is hash `c38ebb08…68a2` with `created_at` `1797174953085`. No `migrate` in this step |
| 3 | **Write** `migrate` → `0001`, `0002` | constraint + `folders` + `folder_id` exist; counts still 33 / 0 |
| 4 | `migrate` again | "no migrations to apply" |
| 5 | App against the branch: `build` + `next start` | build 0, then the browser walk |
| 6 | Browser, signed in | 3-level tree; 4th level refused; `dsa` next to `DSA` refused; move in/out; rename; non-empty delete → inline error, then explicit recursive path; snippet survives as Unfiled |
| 7 | Browser, signed out | old `/snippets/<slug>` opens; HTML clean of folder name / id / `folder`; `/folders/<id>` redirects to sign-in |

Every write announces its target host and current row counts first and waits for confirmation.

## Decisions I need from you

- [ ] Create `.env.rehearsal` (issue 1) — still missing, checked again after your last message.
- [x] Leave the two old history rows alone. (decided)
- [ ] Test account credentials for steps 6–7. (you are creating it)
- [x] No move control on the home cards. (decided — code already matches)
- [ ] Final approval for the production `migrate` once the branch is green — not before.
