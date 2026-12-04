# P1 — Cross-browser and device coverage

Date: 2026-12-04. Baseline: `14dba36510d451d161398d21a84a0e23a55b722c`.
Owner requested starting P1 while P0 production verification remains open. This PR does not satisfy or waive P0.

## Baseline evidence

- PR #12 [CI run 47229440377](https://github.com/ClarkLusm/image-tools/actions/runs/47229440377): 58 unit tests and 69 Chromium E2E tests passed (29.7 s), inspected job log.
- The old configuration defined only Desktop Chrome. The suite uses filechooser interception, synthetic ClipboardEvent/DataTransfer, desktop keyboard focus, browser image decode/export and downloaded file bytes, and narrow desktop viewports. Those assumptions must be exercised on the new engines, not silently skipped.
- Compress, target compression and upscale include mocked API cases; this is not real-backend validation.

## Scope and acceptance

- Run the same entire E2E suite on Desktop Chrome (Chromium), Desktop Firefox (Firefox), and Desktop Safari (Playwright WebKit) on PR CI against a local production build. No engine-specific skips added; new test failures block acceptance.
- Existing 69 tests plus one synthetic drag/drop validation test: expected 70 per engine, 210 total. Confirm actual discovered/executed counts from CI.
- Coverage: locale/routes, home navigation/search, keyboard and FAQ controls, native picker event interception, synthetic clipboard/drop, resize/crop, convert, local background removal and metadata export, download bytes, mocked server tool behavior, responsive viewport checks.
- CI installs three browsers, limits workers to two, and uploads HTML report and failure traces (7 days). No production deploy workflow or runtime code is changed.

## Commands

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm i18n:check
pnpm test
NEXT_PUBLIC_SITE_URL=http://localhost:3100 NEXT_PUBLIC_IMAGE_TOOLS_API_URL=http://localhost:3000/v1 pnpm build
pnpm exec playwright install --with-deps chromium firefox webkit
pnpm test:e2e
pnpm test:e2e --project=firefox
pnpm test:e2e --project=webkit
```

## Evidence and remaining gates

| Gate | Result |
| --- | --- |
| Baseline Chromium | 69/69 passed, prior PR CI |
| Initial matrix lint/typecheck/i18n/unit/build | Passed, run 47265807616 (58 unit tests) |
| Initial Chromium / Firefox / WebKit | 70/70, 69/70, 70/70; 209/210 total |
| Clipboard fixture correction | Pending new PR CI |
| Real iOS Safari / Android Chrome | Not run |
| Production, real backend | P0 remains open |

WebKit on Linux is not actual Safari. Narrow desktop viewports are not real mobile devices. Picker interception, synthetic clipboard and synthetic drag/drop are not native OS dialogs or gestures. No accessibility conformance claim is made.

Manual real-device checklist: native file picker, actual paste, OS drag/drop where supported, touch crop/slider, actual downloaded file, keyboard/focus and navigation on iOS Safari and Android Chrome. Record device/OS/browser versions, steps, expected/actual, evidence and severity. Test production only with authorized synthetic files and no load testing.

No runtime dependencies, routes, SEO/i18n text, API/worker contracts or UI changes. Rollback: revert this QA PR if needed; no migration. Do not merge without owner approval; main pushes deploy production.

## Initial matrix failure and correction

[CI run 47265807616](https://github.com/ClarkLusm/image-tools/actions/runs/47265807616), job 144816008201: 209 passed, 1 failed. Firefox synthetic paste failed to show the preview of clipboard.png on both attempts; Chromium and WebKit passed. No other failures. Reproduce the original case at commit e980c53224c9d74e11b1a3d859d721e60e6f78f9 with `pnpm test:e2e --project=firefox e2e/uploader.spec.ts -g "pastes an image"` against the local build.

Likely cause: synthetic ClipboardEvent constructor handling differs in Gecko (https://bugzilla.mozilla.org/show_bug.cgi?id=2027025). The original timeout alone does not establish the cause or a native clipboard product defect. The test now records constructor-provided files, supplies a test-only own clipboardData property only if the fixture was not preserved, and attaches diagnostic JSON to the test report. It asserts that the intended fixture is available, the real bubbling React paste handler prevents default, the preview and resize workflow work, and the downloaded PNG signature/dimensions are valid. No browser skip, timeout increase, application change or file-picker substitution. Real native clipboard and event targeting on Firefox, iOS and Android remain manual gates; see also https://bugzilla.mozilla.org/show_bug.cgi?id=2074987. New CI results must be inspected before declaring the matrix green.

Focused rerun: `pnpm test:e2e --project=firefox e2e/uploader.spec.ts -g "pastes a synthetic image"`.
