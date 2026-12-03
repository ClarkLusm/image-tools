# Optimges V2 — Phase 5 QA & Release

## Baseline verified

- PR #10 merged into main at `7c171aee711489b8df6a7de1c5eb5eb71ba17f63`.
- PR head `2486f80891cea1201e00f57a228618d1b80b9b8e`: [CI run 47155052878](https://github.com/ClarkLusm/image-tools/actions/runs/47155052878), lint, typecheck, i18n, 58 unit tests (11 files), production build and 63 Chromium E2E passed.
- No confirmed deployment run for the merge SHA was returned during this audit. CI evidence is not production availability evidence.

## Final hardening changes

- Remove Metadata was the remaining primary tool with a legacy result-only layout. It now shares the image editor, preserves the source, previews actual export, labels output MIME correctly and uses localized controls. No algorithm/API changes. Avoid claims of 100% anonymity or safety: re-encoding removes embedded metadata but information visible in pixels remains, and re-encoding can change quality/size.
- Keep a compact visible H1 when an image is active (instead of hiding the tool identity).
- FAQ disclosure uses heading-wrapped buttons, stable IDs, aria-controls/labelledby, hidden panels and shared 44px controls.
- Release download blob URLs after 60 seconds to limit lifetime memory retention while allowing the browser to consume the download.
- Legacy /png-to-jpg page redirects to /convert-to-jpg/png; its unused client is not migrated. No route changes.

## Verification added

`e2e/release-qa.spec.ts`: real metadata worker export (PNG tEXt marker removal; not comprehensive EXIF/GPS coverage), malformed source and replacement, EN/VI/DE labels, homepage 320–1920px overflow and navbar button height, locale canonical/hreflang and FAQ keyboard/ARIA. Existing test suites retained. New tests are pending CI; no local browser run performed.

## Release gates — do not treat unchecked items as passed

- [ ] PR CI green (lint, typecheck, i18n, unit, build, E2E).
- [ ] Manual desktop/mobile review across all tool states and locales; include 320/390/768/1024/1280/1440/1920px, 200% zoom, keyboard and touch crop, long filenames, long German labels, errors, retries, downloads.
- [ ] WCAG 2.2 AA audit (contrast, keyboard, focus not obscured, screen reader, labels/status); 44px design target for primary controls. Browser assertions alone are not WCAG conformance.
- [ ] Real service smoke: compression, target compression, SVG conversion, AI upscale; valid outputs, failed jobs, retry, actual server progress/SSE. Use small synthetic/non-sensitive files. Existing E2E mocks do not validate service quality.
- [ ] Browser QA on Chromium, Firefox and WebKit/Safari (native picker, workers, clipboard, downloads, mobile touch).
- [ ] Production/staging canonical, hreflang, robots, sitemap and structured data; verify all primary route links and redirects, no indexation regression.
- [ ] Establish baseline and compare performance before/after. Field p75 goals LCP <= 2.5s, INP <= 200ms, CLS <= 0.1 (mobile and desktop where available); lab Lighthouse is a diagnostic, not a substitute for field data. No measured values yet.
- [ ] Confirm production environment variables, deployment approval/maintenance window and previous known-good release; ensure operator has access.
- [ ] Decide whether to release only after gates; record any explicit waivers and owner.

## Deploy / rollback

Existing `.github/workflows/deploy-production.yml` runs automatically on push to main and on manual dispatch. **Merging this PR can trigger production deployment** if environment configuration permits. No workflow is dispatched by this change; do not merge before release approval. Build-release currently runs lint/typecheck/i18n/unit/build, not E2E; require passing PR CI before merge. Do not change branch protection or production settings without owner approval.

Use [VPS CI/CD runbook](vps-cicd.md). Before activation, record the actual current symlink target and PM2 app/port/environment; verify the previous artifact remains available. After deployment, confirm workflow conclusion, current release identity, PM2 health, HTTP checks on home and tool routes in all locales, synthetic local/remote operations, and error monitoring. The existing deploy script reloads PM2 but does not implement HTTP health-check/automatic rollback; operator must verify health. If critical regression, restore known-good release using documented symlink + PM2 reload with the original deployment configuration, verify health, and reconcile Git main before subsequent deployment. Do not delete releases while rollback may be required.

## Deferred / scope

No new dependencies, API/worker algorithm changes, production workflow changes, merge, release tag or deployment in this PR. No production URL or credentials verified in this audit. Older V1 feature branch remains separate; do not merge wholesale without review. Release remains pending actual CI, manual and production gates.
