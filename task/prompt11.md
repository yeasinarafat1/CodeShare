# Task 11: Fix the still-valid CodeRabbit findings on PR #3

Status: done

## Request

Verify each of the 25 inline review comments on PR #3 against the current code, fix only the still-valid
ones with minimal changes, skip the rest with a brief reason, and validate.

## Current state

All 25 comments target the current HEAD (`62ef0b9`), so none are stale by commit. Every one of the 24
below was read against the code and is real; one (F20) is skipped. Comment IDs map to findings F1–F25 in
the order the API returned them.

| # | Where | Finding (verified in code) | Verdict |
|---|---|---|---|
| F1 | `app/page.tsx:46` | `PageProps` types `q` as `string`; `?q=a&q=b` gives an array and `.trim()` throws | fix: normalize all four params (first value) |
| F2 | `app/page.tsx:109` | failed `searchSnippets/searchFolders/listFolders` render as "Nothing matches" / "That project is gone" | fix: error state + retry link; keep empty states |
| F3 | `app/page.tsx:287` | project-bar `SearchBox` does `router.replace` with no unsaved guard → drops the dirty buffer | fix: guard event the workspace answers with its dialog only while `dirty`; a clean buffer searches immediately |
| F4 | `CodebaseExplorer.tsx:150` | `createFolder`/`renameFolder` never check sibling snippet names (`nameTaken` does the inverse) | fix server-side in both actions |
| F5 | `CodebaseExplorer.tsx:229` | deleting a folder that holds the open file leaves it open; Save then fails | fix: fire `onOpenFileChanged('deleted')` when the subtree holds `selectedSlug` |
| F6 | `CodebaseExplorer.tsx:252` | `menuToken` is not keyed to a folder; A's probe lands in B's menu | fix: store `{ folderId, token }` and only use it for the same folder |
| F7 | `CodebaseExplorer.tsx:330` | double-click on a row's `…` button still starts rename (only `click` is stopped) | fix: stop `dblclick` on the three `…` buttons |
| F8 | `CodebaseExplorer.tsx:576` | toolbar "New file" on a collapsed target folder sets `creating` but the input renders only when open | fix: `setOpen(targetFolderId, true)` |
| F9 | `CodebaseExplorer.tsx:733` | `NameInput.settled` stays true after a rejected name; Enter/blur never submits again | fix: make `onSubmit` return `Promise<boolean>`, re-arm on `false` |
| F10 | `CodebasePane.tsx:72` | while file B loads, file A stays editable and Save works; B then overwrites A | fix: editor `readOnly={loading}`, Save disabled, Ctrl+S gated |
| F11 | `CodebaseWorkspace.tsx:55` | rejected action promises (502 HTML) skip `setSaving(false)` / `setLoading(false)` | fix: `try/catch/finally` in workspace load+save, ShareButton, explorer share/revoke/probe, SharedWorkspace |
| F12 | `CodebaseWorkspace.tsx:94` | content save sends captured `title`/`language` and restores the old `file` object → reverts a rename | fix: send only `{ code }`, update via functional `setFile` keeping metadata |
| F13 | `CodebaseWorkspace.tsx:324` | Cancel during "Save and continue" does not stop the captured continuation | fix: disable Cancel and Discard while `saving` |
| F14 | `RowMenu.tsx:65` | `useLayoutEffect` deps `[anchor]` only; "Revoke link" appearing changes height without remeasure | fix: add `items.length` to deps |
| F15 | `SearchBox.tsx:19` | URL-driven `q` removal (tab click) leaves old text; debounce republishes old query | fix: adjust state during render when `initialQuery` changes and differs from `value` |
| F16 | `SearchBox.tsx:28` | a one-character query neither navigates nor clears old results | fix: navigate for any non-empty input (page already shows the two-char prompt) |
| F17 | `ShareButton.tsx:40` | rejected share/revoke skips `setPending(false)`; token state unknown | fix: `try/catch/finally`, resync token on unknown outcome |
| F18 | `SharedWorkspace.tsx:63` | an older read resolving late overwrites the newer selection / shows stale error | fix: request id ref incremented **before** the same-file early return, ignore stale completions |
| F19 | `lib/actions/folders.ts:625` | two concurrent shares each return a different token; the first URL dies | fix: `WHERE share_token IS NULL`, else re-read and return the stored token |
| F20 | `lib/actions/snipets.ts:161` | sibling uniqueness check is not atomic (two tabs can both pass) | **skip**: needs a DB unique constraint (new migration + separate migrate approval) or serialization; Task 7 deliberately kept it app-level |
| F21 | `lib/actions/snipets.ts:488` | `updateSnippet` runs `nameTaken` even when title/folder are unchanged; legacy duplicate rows then block code edits | fix: compare next vs current title/folder, check only on a real change |
| F22 | `lib/actions/snipets.ts:677` | `"\$&"` is just `$&`, so `%`/`_` are not escaped; `\` is not escaped either | fix: `/[\\%_]/g` → `"\\$&"` in both search actions |
| F23 | `lib/clipboard.ts:15` | prompt fallback returns `true`, so callers announce "Copied" with nothing copied | fix: return `false` after showing the prompt (reviewer's accepted option) |
| F24 | `lib/codebase.ts:134` | `constructor` / `__proto__` / `x.constructor` hit `Object` prototype entries | fix: own-property checks (`Object.hasOwn`, lib is `esnext`) |
| F25 | `lib/sharedFolder.ts:71` | unexpected DB errors return `null` → page shows "not found" / "File not found" | fix: log and rethrow; keep `null` for bad/unknown token and 42703 |

## Steps

- [x] F1+F2 in `app/page.tsx`: value normalizer for `searchParams`, failure branch with a retry link
      (same URL) in `SearchResults` (tab passed in) and `CodebaseView`; successful empty reads unchanged.
- [x] New `lib/navigation.ts`: `guardedNavigate(href)` dispatches a cancelable `codeshare:navigate`
      event and returns whether something handled it (client-only, no state).
- [x] F15+F16+F3 in `components/SearchBox.tsx`: render-time sync with `initialQuery`, navigate for
      non-empty input, call `guardedNavigate` before `router.replace`.
- [x] F3+F10+F11+F12+F13 in `components/CodebaseWorkspace.tsx`: dirty listener for the navigate event;
      `save()` returns early while loading, sends `{ code: buffer }`, functional `setFile`, try/catch/
      finally; `load()` try/catch/finally; `.catch` on the rename reread; Ctrl+S checks `loading`;
      Cancel and Discard disabled while `saving`.
- [x] F10 in `components/CodebasePane.tsx`: Save disabled while `loading`, `readOnly={loading}`.
- [x] F5–F9+F11 in `components/CodebaseExplorer.tsx`: `subtreeHasSlug` helper for delete; share state
      `{ folderId, token }`; `onDoubleClick` stop on the `…` buttons; expand on toolbar New file;
      `Promise<boolean>` submits + re-armed `NameInput`; try/catch in share/revoke/probe.
- [x] F14 in `components/RowMenu.tsx`: deps `[anchor, items.length]`.
- [x] F17 in `components/ShareButton.tsx`: try/catch/finally in both handlers, `.catch` on the mount
      probe, resync via `getFolderShare` when a mutation outcome is unknown.
- [x] F18 in `components/SharedWorkspace.tsx`: request counter ref bumped at the top of `open` (before the
      `slug === file?.slug` shortcut) so every selection invalidates pending reads; try/catch clears
      `loadingSlug`; only the latest completion sets `file`/`error`.
- [x] F4+F19 in `lib/actions/folders.ts`: snippet-name clash in `createFolder` and `renameFolder`
      (case-insensitive, same parent), atomic `share_token` set with fallback re-read; add `isNull` import.
- [x] F21+F22 in `lib/actions/snipets.ts`: only check `nameTaken` when title (lowercased, trimmed) or
      folder actually changes; escape regex in both searches.
- [x] F23 `lib/clipboard.ts`; F24 `lib/codebase.ts`; F25 `lib/sharedFolder.ts`.
- [x] Docs: `progress.md` (status/next), `ISSUES.md` for any new trap, `## Result` in this file.

## Files that will change

`app/page.tsx`, `components/{SearchBox,CodebaseWorkspace,CodebasePane,CodebaseExplorer,RowMenu,ShareButton,SharedWorkspace}.tsx`,
`lib/navigation.ts` (new), `lib/actions/{folders,snipets}.ts`, `lib/{clipboard,codebase,sharedFolder}.ts`,
`progress.md`, `ISSUES.md`, `task/prompt11.md`.

## Risks and breaking changes

- No schema change, no new dependency, no action signature change (all additive/behavioural).
- `sharedFolder` now throws on a real DB error: the page will hit Next's error screen instead of a 404.
- Search input: render-time state sync must satisfy React Compiler lint; if it objects, fall back to
  keying the input on the URL query (`key={initialQuery}`) — same behaviour, loses focus on navigation.
- `copyText` returning `false` for the prompt path means callers show no "Copied" flash in that browser;
  the prompt still appears with the link.
- `updateSnippet` rejecting unchanged legacy duplicates is looser, not tighter; new collisions are still
  blocked.
- The `codeshare:navigate` event only fires from `SearchBox`; anchors keep the existing click guard.

## How it will be verified

- `npx tsc --noEmit`, `npm run lint`, `npm run build` (0 errors; `/share/[token]` stays `ƒ`).
- Throwaway node script (compiled temp file, deleted): escape patterns for `a_b`, `50%`, `c\d`,
  `languageForName('constructor')`, `('x.constructor')`, `('Dockerfile')` → expected values.
- Signed-out curl smoke of `/?tab=codebase&q=a&q=b` (sign-in redirect, no 500), `/share/<bad>` 404 body.
- Manual diff review of the 25 findings against the code; list any left unverified in `## Result`.

## Not included

- F20 atomic sibling uniqueness (needs a migration → separate approval).
- Browser session checks (no signed-in credentials here); the user's walk covers interaction behaviour.
- Any change to the CodeRabbit comments themselves (no replies posted).

## Result

All 24 valid findings fixed; F20 skipped (needs a migration, separate approval). One new file:
`lib/navigation.ts`. No schema change, no dependency, no action signature change.

- `app/page.tsx`: `firstValue()` normalizes repeated params (`?q=a&q=b` no longer throws); `LoadError` with
  a "Try again" link on failed `searchSnippets/searchFolders/listFolders` and failed
  `listFolders/listSnippetTree` (empty states for successful empty reads untouched); `tab` passed to
  `SearchResults`.
- `lib/navigation.ts` + `SearchBox`: `guardedNavigate(href)` fires a cancelable `codeshare:navigate` event;
  the workspace answers it with the Save/Discard/Cancel dialog only while `dirty`, so clean buffers still
  route immediately. Input adopts URL-driven query changes during render (render-phase adjustment, no
  effect) unless it equals what was typed; any non-empty query navigates (1 char → "two characters").
- `CodebaseWorkspace`: `save`/`load` and the rename reread handle rejections with `try/catch/finally`
  (buffer kept, error shown, flags always cleared); `save` blocked while `loading`, sends only
  `{ code: buffer }`, updates `file` functionally keyed on id; Confirm-dialog Discard/Cancel disabled while
  saving; Ctrl/Cmd+S gated on `!loading`.
- `CodebasePane`: Save disabled and editor `readOnly` (edits ignored) while `loading`.
- `CodebaseExplorer`: delete-folder closes the open file if the subtree contained it (`subtreeHasSlug`);
  share state is `{ folderId, token }` and only used for the menu's own folder; `…` buttons stop
  `dblclick`; toolbar New file expands `targetFolderId`; `NameInput` re-arms on a `false` result while
  blocking duplicate submissions pending; `run/share/revoke/delete` handle rejections.
- `RowMenu`: effect deps `[anchor, items.length]`.
- `ShareButton`: `try/catch/finally` in share/revoke, `.catch` on the probe, token resynced via
  `getFolderShare` when a mutation outcome is unknown.
- `SharedWorkspace`: selection counter bumped before the same-file shortcut; only the latest completion
  touches file/URL/loading/error; rejected reads clear `loadingSlug`.
- `lib/actions/folders.ts`: `snippetNameClash()` blocks folder create/rename onto a sibling snippet's name;
  `createFolderShare` updates only `WHERE share_token IS NULL`, else returns the stored token.
- `lib/actions/snipets.ts`: `updateSnippet` only calls `nameTaken` when title or folder really changed;
  `likePattern()` escapes `\`, `%`, `_` in both search actions.
- `lib/clipboard.ts`: prompt fallback returns `false`; `lib/codebase.ts`: `Object.hasOwn` on both maps;
  `lib/sharedFolder.ts`: unexpected DB errors logged and rethrown (invalid/unknown token and 42703 stay
  `null`).

**Verified:** `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0 (`/share/[token]` still `ƒ`);
throwaway script: `languageForName` 10/10 (`constructor`, `__proto__`, `x.constructor` → `plaintext`) and
`likePattern` extracted from the source 4/4 (`%a\_b%`, `%50\%%`, `%c\d%`); signed-out curl:
`/?tab=codebase&q=a&q=b` → 200 with the sign-in `NEXT_REDIRECT` digest (no error), `/share/<unknown>` →
404 boundary body. `coderabbit` CLI is not installed, so `coderabbit review --agent` was not run.

**Not verified:** signed-in browser behaviour of the interaction fixes (guard dialog on search, read-only
while loading, share-menu id match, expanded target on New file) — no credentials in this session.
