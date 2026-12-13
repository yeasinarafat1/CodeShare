# Task 2: Silence the extension-caused hydration warning on the auth pages

Status: approved

## Request

"when the page load there is a hydration error in clerk sign in page"

## Current state (with file paths)

**Diagnosis: the app is not the cause. A browser extension is.**

Evidence, from the running dev server's own browser-error log
(`.next/dev/logs/next-development.log`, lines 8–31):

```
A tree hydrated but some attributes of the server rendered HTML didn't match the client properties.
    <RootLayout>
      <ClerkProvider>
        ...
          <html lang="en"
-           crxemulator-bridged=""
-           crxemulator=""
          >
            <body className="geist_... geist_mono_..."
-             cz-shortcut-listen="true"
            >
  at ... (chrome-extension://bekkpoinfafbjglppgdobfdeckghdhlo/assets/js/content.js:13:96352)
```

- `crxemulator*` is injected by a **CRX emulator** extension; `cz-shortcut-listen` by **ColorZilla**.
  Both write attributes onto `<html>` / `<body>` before React hydrates.
- The component stack only *shows* `ClerkProvider` because in `app/layout.tsx` the
  `<html>`/`<body>` elements are nested inside `<ClerkProvider>`. That is why the error reads
  like a Clerk error on the sign-in page; it fires on **every** page, not only `/sign-in`.
- Proof it is not the app: a clean headless Chrome (no extensions) loading
  `http://localhost:3000/sign-in` and `/sign-up` reports **zero** errors (`agent-browser errors`
  → empty, console clean apart from Clerk's development-keys notice). Same server, same build.

Related but separate, seen in the same log (already resolved, no action needed): one earlier run
served the **production** publishable key `pk_live_…` against `localhost:3000`, and Clerk rejected it
with `Production Keys are only allowed for domain "codeshare.arafatlab.bond"`. The current
`.env.local` uses the **test** key (`pk_test_…` → `immense-ray-99.clerk.accounts.dev`) and loads fine.

## Steps

- [x] 1. In `app/layout.tsx`, add `suppressHydrationWarning` to the `<html>` and `<body>` elements
      (one level deep each — this is the documented React/Next escape hatch for attributes that a
      third party adds before hydration).
- [x] 2. Leave everything else untouched: no change to `ClerkProvider`, `appearance`, proxy/matcher,
      env vars or versions.
- [x] 3. Re-run the headless browser check on `/sign-in` and `/sign-up` (fresh load + reload) and
      confirm the page still renders the Clerk card and no errors appear.
- [x] 4. Add a `## Result` section stating plainly that the real origin was the extension and that
      step 1 only hides the warning in the dev overlay.
- [x] 5. Update `progress.md`.

## Files that will change

- `app/layout.tsx` (two attributes)
- `task/prompt2.md`, `progress.md` (docs)

## Risks and breaking changes

- `suppressHydrationWarning` suppresses **only** attribute/text mismatches on that one element and its
  direct text, not on the children. A genuine hydration bug on `<html>`/`<body>` would then be hidden
  in dev. Accepted, because attributing it correctly still requires fixing the extension.
- No runtime, styling or auth behaviour changes.
- Honest caveat: **this does not remove the mismatch**, it only stops React from logging it. The
  user's Chrome will keep injecting those attributes. Disabling those two extensions (or testing in
  a clean profile) is the only actual fix, and it is on the user's side, not in the repo.

## How it will be verified

- `npx tsc --noEmit`, `npm run lint`, `npm run build` (all three must pass).
- Headless Chrome against the dev server: `/sign-in` and `/sign-up`, `errors` and `console`
  checked, one screenshot to confirm the card still renders.
- Read `.next/dev/logs/next-development.log` after the change and confirm no new
  `didn't match the client properties` entries appear for the headless session.

## Not included

- No upgrade/downgrade of `@clerk/nextjs` (7.15.0) or `@clerk/themes` (2.4.57). Noted while
  investigating: `@clerk/themes@2.4.57` pulls a **second** copy of `@clerk/shared` (3.48.1) while
  `@clerk/nextjs@7.15.0` uses 4.53.3. It is wasteful but is *not* the cause of this warning, and the
  `latest-v5` tag (2.4.65) still depends on shared ^3, so there is no clean fix to apply today.
- No `createRouteMatcher` deprecation migration (separate task; Clerk logs a warning about it).
- No changes to the CSP, proxy matcher or env files.

## Result

Done on branch `fix/hydration-warning-extensions` (branched from `fix/security-hardening`; not merged,
not pushed).

**Changed:** `app/layout.tsx` only — `suppressHydrationWarning` on `<html>` and `<body>`, plus a short
comment naming the extensions responsible. No other source file changed.

**Verified:**

- `npx tsc --noEmit` exit 0.
- `npm run lint` exit 0, no output.
- `npm run build` exit 0; route table unchanged — `/sign-in/[[...sign-in]]` and
  `/sign-up/[[...sign-up]]` still dynamic (`ƒ`).
- Headless Chrome (no extensions) against the dev server on `:3000`: `/sign-in` and `/sign-up`, fresh
  load and reload — `errors` empty, console clean apart from Clerk's development-keys notice. DOM
  snapshot shows the full card: heading "Sign in to CodeShare", "Continue with Google", email field,
  "Continue", "Sign up" link.
- `.next/dev/logs/next-development.log`: all 6 `didn't match the client properties` entries carry
  timestamps `00:00:24`–`00:03:22`, i.e. the user's own browser before the change. The headless runs
  at `00:06` and `00:11` produced none. The log was not truncated, so this is an absence of new
  entries, not a cleared file.

**Not verified:**

- That the warning is gone in the user's own Chrome. I cannot run their profile with their
  extensions, and the change only stops React from logging the mismatch — the attributes are still
  injected. `shots/sign-in-after.png` was saved, but `look_at_image` failed with HTTP 403, so the
  visual check is unconfirmed; the DOM snapshot was used instead.
- Behaviour under a real extension injection was not simulated (the available tooling cannot inject
  attributes into a page before hydration).
- No browser pass on signed-in flows; unchanged by this task.
