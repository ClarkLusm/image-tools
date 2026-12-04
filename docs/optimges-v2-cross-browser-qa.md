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
| New lint/typecheck/i18n/unit/build | Pending PR CI |
| New Chromium/Firefox/WebKit | Pending PR CI; no pass claimed |
| Real iOS Safari / Android Chrome | Not run |
| Production, real backend | P0 remains open |

WebKit on Linux is not actual Safari. Narrow desktop viewports are not real mobile devices. Picker interception, synthetic clipboard and synthetic drag/drop are not native OS dialogs or gestures. No accessibility conformance claim is made.

Manual real-device checklist: native file picker, actual paste, OS drag/drop where supported, touch crop/slider, actual downloaded file, keyboard/focus and navigation on iOS Safari and Android Chrome. Record device/OS/browser versions, steps, expected/actual, evidence and severity. Test production only with authorized synthetic files and no load testing.

No runtime dependencies, routes, SEO/i18n text, API/worker contracts or UI changes. Rollback: revert this QA PR if needed; no migration. Do not merge without owner approval; main pushes deploy production.
