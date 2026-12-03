# Optimges V2 — Phase 5 QA & Release

## Post-merge status (updated 2026-12-04)

- PR #10 merged into main at `7c171aee711489b8df6a7de1c5eb5eb71ba17f63`.
- PR #11 merged into main at `7dcd29141585ad3cb83b7945f2e55421d6ce2130`.
- PR #11 final head `10e361f2dfd3f33772045cce82c35eb5b9295b52`: [CI run 47157739524](https://github.com/ClarkLusm/image-tools/actions/runs/47157739524) succeeded — lint, typecheck, i18n, 58 unit tests (11 files), production build and 69 Chromium E2E passed.
- [Production deployment run 47225470461](https://github.com/ClarkLusm/image-tools/actions/runs/47225470461) succeeded on merge commit `7dcd29141585ad3cb83b7945f2e55421d6ce2130`, including build-release, VPS artifact upload and activation.
- These workflow results confirm CI and deployment steps succeeded; they do not replace independent production HTTP, browser, real-backend or user-journey smoke tests.
- Playwright currently covers Chromium only. Firefox, WebKit and real iOS/Android behavior remain unverified.

## Final hardening changes

- Remove Metadata was the remaining primary tool with a legacy result-only layout. It now shares the image editor, preserves the source, previews actual export, labels output MIME correctly and uses localized controls. No algorithm/API changes. Avoid claims of 100% anonymity or safety: re-encoding removes embedded metadata but information visible in pixels remains, and re-encoding can change quality/size.
- Keep a compact visible H1 when an image is active (instead of hiding the tool identity).
- FAQ disclosure uses heading-wrapped buttons, stable IDs, aria-controls/labelledby, hidden panels and shared 44px controls.
- Release download blob URLs after 60 seconds to limit lifetime memory retention while allowing the browser to consume the download.
- Legacy /png-to-jpg page redirects to /convert-to-jpg/png; its unused client is not migrated. No route changes.

## Verification added

`e2e/release-qa.spec.ts`: real metadata worker export (PNG tEXt marker removal; not comprehensive EXIF/GPS coverage), malformed source and replacement, EN/VI/DE labels, homepage 320–1920px overflow and navbar button height, locale canonical/hreflang and FAQ keyboard/ARIA. Existing test suites retained. PR #11 CI run 47157739524 passed all 69 Chromium E2E tests. No local browser run was performed by the implementer.

## Post-deployment verification gates — do not treat unchecked items as passed

- [x] PR CI green: lint, typecheck, i18n, 58 unit tests, production build and 69 Chromium E2E — PR #11 run 47157739524.
- [x] Production deployment workflow completed: run 47225470461 (build-release and deploy jobs succeeded). This confirms workflow activation, not independent application health.
- [ ] Manual desktop/mobile review across all tool states and locales; include 320/390/768/1024/1280/1440/1920px, 200% zoom, keyboard and touch crop, long filenames, long German labels, errors, retries and downloads.
- [ ] WCAG 2.2 AA audit (contrast, keyboard, focus not obscured, screen reader, labels/status); 44px design target for primary controls. Browser assertions alone are not WCAG conformance.
- [ ] Real service smoke: compression, target compression, SVG conversion, upscale; valid outputs, failed jobs, retry and actual server progress/SSE. Use small synthetic/non-sensitive files. Existing E2E mocks do not validate service quality.
- [ ] Cross-browser QA on Firefox and WebKit/Safari, plus real iOS/Android touch, native picker, clipboard and downloads. Chromium is the only automated Playwright project currently configured.
- [ ] Production canonical, hreflang, robots, sitemap and structured data; verify primary route links and redirects, and check for indexation regression.
- [ ] Establish performance baseline and compare before/after. Field p75 goals: LCP <= 2.5s, INP <= 200ms, CLS <= 0.1 (mobile and desktop where available). Lab Lighthouse is diagnostic, not a substitute for field data. No measured values are recorded here.
- [ ] Verify current production health, environment configuration, PM2 status and previous known-good release/rollback readiness with the authorized operator.
- [ ] Record owners, outcomes and explicit waivers for remaining post-deployment checks.
## Deploy / rollback

Existing `.github/workflows/deploy-production.yml` runs automatically on push to main and on manual dispatch. PR #11 merge triggered run 47225470461, which completed both build-release and deploy successfully. **Any future merge to main can trigger another production deployment.** The production workflow runs lint/typecheck/i18n/unit/build, not E2E; require passing PR CI before merge. Do not change branch protection or production settings without owner approval.

Use [VPS CI/CD runbook](vps-cicd.md). Before activation, record the actual current symlink target and PM2 app/port/environment; verify the previous artifact remains available. After deployment, confirm workflow conclusion, current release identity, PM2 health, HTTP checks on home and tool routes in all locales, synthetic local/remote operations, and error monitoring. The existing deploy script reloads PM2 but does not implement HTTP health-check/automatic rollback; operator must verify health. If critical regression, restore known-good release using documented symlink + PM2 reload with the original deployment configuration, verify health, and reconcile Git main before subsequent deployment. Do not delete releases while rollback may be required.

## Deferred / scope

The V2 implementation did not add dependencies, change API/worker algorithms or modify the production workflow. No production URL or credentials were inspected in this audit, and no independent HTTP/browser smoke report is recorded here. Older V1 feature branches remain separate; do not merge wholesale without review. CI and deployment workflow gates passed; manual accessibility, cross-browser, real-backend, performance and production smoke gates remain open.
