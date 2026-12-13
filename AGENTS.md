# AGENTS.md

CodeShare: a code snippet manager. Next.js App Router, TypeScript, Clerk, Drizzle, Neon (Postgres), Tailwind, Monaco.

## Start of every session

Read `progress.md`, then `ISSUES.md`, then the newest file in `task/`, before anything else. If `progress.md` disagrees with the code or `git log`, trust the code and fix the file. `ISSUES.md` is where past traps are written down — check it before debugging anything that looks familiar.

## Rule 1: plan first, then wait

For any request that changes the project:

1. Read the relevant code. Change nothing yet.
2. Create `task/promptN.md` (next free number: `prompt1.md`, `prompt2.md`, ...).
3. Stop. Tell the user the file is ready and wait.
4. Execute only after the user clearly approves that file (for example "approve prompt1"). A question, comment or silence is not approval.
5. If the user asks for changes, update the file and wait again.
6. While executing, tick each step. If something outside the plan is needed, stop and ask.
7. When done, add a `## Result` section: what changed, what was verified, what was not.

Creating or editing the plan file and updating `progress.md` are the only writes allowed before approval.
Answering questions and reading code need no plan.

### Plan file format

    # Task N: <title>
    Status: waiting for approval | approved | done

    ## Request
    ## Current state (with file paths)
    ## Steps (checkboxes, in order)
    ## Files that will change
    ## Risks and breaking changes
    ## How it will be verified
    ## Not included

## Rule 2: keep progress.md current

Update it when a plan is created or approved, after each finished step, when something is blocked, and before ending a session. Do not leave it to the end: a session can stop at any moment.

- Keep these sections: `Current status`, `Next step`, `Important context`, `Done`.
- `Current status` and `Next step` are rewritten each time.
- `Done` is newest first: date, task number, what changed, how it was verified.
- Record decisions and their reasons, and anything that surprised you.
- Never write secrets or `.env` values.
- Keep it under about 150 lines. Condense old entries; the details stay in `task/`.

## Rule 3: keep ISSUES.md current

`ISSUES.md` is the running log of real problems and how they were solved, so nobody debugs the same
trap twice.

- Add an entry **while you are still in the session**, as soon as a problem is understood — a session can
  stop at any moment. The entry does not need a fix yet: put it under `Open` and move it down later.
- One entry per problem, five lines, no more: **Symptom** (the exact message or behaviour), **Cause** (the
  one that turned out to be true), **Fix** (what was actually changed), **Verified** (how you know, or
  `not verified`), **Where** (paths, commits, migration files).
- Write what was true, not the first guess. If the first guess was wrong, say so — that is the most
  useful part of the entry.
- Only real problems belong here: a bug, a wrong assumption, a failed migration, a misleading error, a
  tool that was missing, something that needed two attempts. Features, refactors and plans go to
  `progress.md` and `task/`.
- Newest first inside each section. Keep it under about 200 lines; condense or delete entries that are
  no longer interesting, the history stays in `git log`.
- Never write secrets, keys, `.env` values or full connection strings — host names only.
- Both this file and `progress.md` are documentation: writing or updating them never needs a plan.

## Code rules

- Server Actions are public endpoints. Every action that reads or writes user data calls `auth()` itself and checks ownership in the database query. UI checks and `proxy.ts` are not enough.
- Never take a user ID from the client. Get it from `auth()`.
- Validate action input at runtime. Pick allowed fields; never pass a client object to `.set()` or `.values()`.
- TypeScript strict. No `any`, no `@ts-ignore`.
- Server Components by default; `'use client'` only where needed.
- Before using a Next.js, Clerk or Drizzle API, check the docs for the installed version. Next.js docs are in `node_modules/next/dist/docs/`.
- Smallest change that solves the task. No unrelated refactors or new dependencies without saying so in the plan.
- Never read out, print or commit secrets from `.env`.
- Never run a database migration or push against a real database without separate approval.

## Before calling a task done

Run and report: `npx tsc --noEmit`, `npm run lint`, `npm run build`. Say plainly if one could not run.

## Git

Work on a branch. Small commits, one concern each. Do not push unless asked.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
