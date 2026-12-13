# Auth-page hydration warning: extension-caused, suppressed

Status: done — branch `fix/hydration-warning-extensions`, commit `7eae2be`.

## Request

"when the page load there is a hidration error in clerk sign in page"

## Cause

A browser extension, not the app. CRX-emulator adds `crxemulator` / `crxemulator-bridged` to `<html>`
and ColorZilla adds `cz-shortcut-listen` to `<body>` before hydration. The stack looks like Clerk's
because `app/layout.tsx` renders `<html>`/`<body>` inside `<ClerkProvider>`; it fires on every page.

Evidence: `.next/dev/logs/next-development.log` shows the attribute diff with
`chrome-extension://bekkpoinfafbjglppgdobfdeckghdhlo/...` as the source. Extension-free headless Chrome
reported zero errors on `/sign-in` and `/sign-up` against the same server and build.

## Change

`app/layout.tsx`: `suppressHydrationWarning` on `<html>` and `<body>`. React scopes it one level deep.

This suppresses the log, it does not remove the mismatch — the extensions still inject. Testing in a
clean profile is the only real fix and it is not in this repo.

Not changed: `@clerk/nextjs` 7.15.0, `@clerk/themes` 2.4.57, `ClerkProvider`, `appearance`, `proxy.ts`,
CSP, env files, `createRouteMatcher` usage.

## Verified

- `npx tsc --noEmit` 0, `npm run lint` 0 (no output), `npm run build` 0; route table unchanged,
  `/sign-in/[[...sign-in]]` and `/sign-up/[[...sign-up]]` still dynamic.
- Headless Chrome, `:3000`, `/sign-in` + `/sign-up`, load and reload: no errors, console clean apart
  from Clerk's development-keys notice; sign-in card renders (heading, Google button, email field,
  Continue, Sign up).
- Log: the 6 mismatch entries are all timestamped `00:00:24`–`00:03:22`, before the change; the
  headless runs added none (log not truncated).

## Not verified

- The user's own Chrome — their profile and extensions cannot be driven from here.
- Visual check: `shots/sign-in-after.png` saved, `look_at_image` returned HTTP 403; DOM snapshot used.
- Signed-in flows (unaffected by this change).

## Notes

- Localhost must use the `pk_test_…` key; a `pk_live_…` key is rejected with
  `Production Keys are only allowed for domain "codeshare.arafatlab.bond"`.
- `@clerk/themes` pulls a second `@clerk/shared` (3.48.1) beside `@clerk/nextjs`'s 4.53.3. Harmless,
  not the cause, no clean fix available.
