# Optimges V2 — Agent Handoff & Follow-up Plan

**Last updated:** 2026-12-06  
**Repository:** `ClarkLusm/image-tools`  
**Audited baseline:** `main` — `fb89ee81786798d68ea7d729ce6e6e9d1706dda6` (2026-12-06; recheck main before work)  
**Product direction:** Modern Minimal Utility SaaS — “Less noise. More utility.”

> This is the handoff plan for the next agents. The planned V2 implementation phases are merged. The work below is post-merge verification, quality hardening and carefully scoped follow-up—not a request to redesign or rewrite the completed phases.

## 1. Current status

### Current execution queue — supersedes historical next-work recommendations below

- [P3 Final Integration Audit and acceptance register](optimges-p3-final-integration-audit.md) is the current source of truth. #53 merged, CI 47627750933 passed 177 unit / 480 E2E / 30 local lab samples. Deployment 47633329284 activated exact main SHA with guarded health. P3-A01 combined automation and A05 SSR fix verified; A04 local paired lab screening completed, not production/field acceptance.
- P3-A02 owner-deferred (not PASS); A03 approved non-production service and A06 physical devices/AT/Search Console remain BLOCKED. P4-A06 conditional. Existing operator smoke/performance/QA harnesses are available; run only with documented authorized environment and exact deployed SHA. Do not create speculative tasks solely to fill a batch or mark blocked gates PASS. Before opening P5 or broader product scope, obtain owner priority.
- This follow-up hardens public probe contracts and updates evidence. CI on this candidate remains pending. Once reviewed, next substantive work is actual authorized independent evidence or owner-prioritized new scope, not repeated mock-only sign-off.

### Owner-selected frontend follow-up

See [selected frontend backlog](optimges-frontend-followup.md). Owner selected FE01, FE04, FE06, FE07, FE08, FE10 and explicitly dropped FE02/03/05/09. This authorizes only those six follow-ups; do not add other features. Candidate CI and manual review required; external acceptance gates are unchanged.

### Historical V2 implementation evidence

### V2 implementation: merged

| Milestone | PR | Scope | Status |
| --- | --- | --- | --- |
| Phase 1 | [#4](https://github.com/ClarkLusm/image-tools/pull/4) | Design system foundation and UI primitives | Merged |
| Phase 2 | [#5](https://github.com/ClarkLusm/image-tools/pull/5) | Shared uploader, validation, feedback and action bar | Merged |
| Phase 3A | [#6](https://github.com/ClarkLusm/image-tools/pull/6) | Compress batch workspace | Merged |
| Phase 3B | [#7](https://github.com/ClarkLusm/image-tools/pull/7) | Convert and target-compress workspaces | Merged |
| Phase 3C | [#8](https://github.com/ClarkLusm/image-tools/pull/8) | Resize, crop and social image editor | Merged |
| Phase 3D | [#9](https://github.com/ClarkLusm/image-tools/pull/9) | Remove Background and Upscale before/after workspace | Merged |
| Phase 4 | [#10](https://github.com/ClarkLusm/image-tools/pull/10) | Homepage, tool catalog, search and navigation | Merged |
| Phase 5 | [#11](https://github.com/ClarkLusm/image-tools/pull/11) | Final UI hardening, metadata workspace and release QA | Merged |

### Verified CI and deployment evidence

- PR #11 final head: `10e361f2dfd3f33772045cce82c35eb5b9295b52`.
- [PR #11 CI run 47157739524](https://github.com/ClarkLusm/image-tools/actions/runs/47157739524) succeeded: lint, typecheck, i18n, 58 unit tests (11 files), production build and 69 Playwright E2E tests.
- PR #11 merge commit: `7dcd29141585ad3cb83b7945f2e55421d6ce2130`.
- [Production deployment run 47225470461](https://github.com/ClarkLusm/image-tools/actions/runs/47225470461) succeeded. Both `build-release` and `deploy` jobs completed, including VPS artifact upload and activation.
- A successful deployment workflow is not the same as an independent HTTP, browser, backend or user-journey smoke test. Those checks remain in the follow-up plan.
- At this original V2 baseline Playwright defined Chromium only; P1 subsequently added Firefox and WebKit.

## 2. Product and design guardrails

### Product intent

- Modern Minimal Utility SaaS; prioritize the task and image workspace over decorative marketing.
- Light-first interface, Inter typography, compact hierarchy, clear file state, progress, errors and output actions.
- Preserve the Optimges brand and primary color `#006386`; hover `#004E69`; soft brand surface `#E6F4F8`; background `#F8FAFC`; surface `#FFFFFF`; heading `#0F172A`; body `#334155`; muted text `#64748B`.
- Keep English, Vietnamese and German translations complete.
- Keep existing public routes, canonical URLs, locale routing, SEO content and backend/worker contracts unless a separately approved task explicitly changes them.

### Reuse the existing architecture

| Need | Existing implementation |
| --- | --- |
| Tokens and primitives | `src/app/globals.css`, `src/app/components/ui/` |
| File selection and validation | `src/app/components/shared/uploader.tsx`, `uploader-core.tsx`, `upload-validation.ts` |
| Feedback and action placement | `tool-feedback.tsx`, `tool-action-bar.tsx` |
| Batch tools | `tool-workspace.tsx`, `batch-file-row.tsx`, `batch-progress.tsx`, `result-summary.tsx` |
| Single-image editing | `image-editor-workspace.tsx`, `use-editor-session.ts`, `editor-geometry.ts` |
| Before/after tools | `image-comparison-workspace.tsx`, `comparison-canvas.tsx` |
| Homepage navigation | `tool-catalog.ts`, `navbar-data.ts`, shared navbar and home components |
| Locale copy | `next-intl`, `pickText()`, existing EN/VI/DE message files |

Before adding a new shared component, inspect these implementations and the phase documents below. Prefer a small extension over a parallel abstraction.

### Processing boundaries

- Local/browser tools currently include resize, crop, social resize, background removal and metadata removal; format conversion behavior depends on the selected format (SVG is server-side).
- Compression, target compression and upscale use existing server job APIs. Do not label server-side processing as local or promise retention/privacy behavior that the code or backend contract does not establish.
- Preserve actual output MIME type, dimensions, partial-failure behavior, retry semantics and ZIP filename uniqueness.
- Do not claim background removal is AI-powered: the existing implementation is a local color-based worker.
- Metadata re-encoding removes embedded metadata from the exported pixels/file; it cannot remove identifying information visible in the image itself.

## 3. Recommended next work — agent queue

Work in this order. Keep each workstream in a separate, reviewable PR. Do not start all workstreams concurrently if they touch the same shared components or configuration.

### P0 — Verify the deployed V2 release

**Goal:** Confirm the successful deployment is healthy from a real user journey.

Tasks:
1. Obtain the production URL from the repository owner or the approved GitHub Environment configuration. Do not guess a domain or expose environment values/secrets in logs.
2. Verify the home page and representative tool routes in EN, VI and DE. Check response status, browser console, missing assets, locale switch and canonical/hreflang behavior.
3. Smoke-test representative local processing: resize, crop, format conversion, remove background and remove metadata.
4. Smoke-test real server processing: compress, target compression, SVG conversion and upscale. Check job submission, progress/SSE, completion, download and a controlled failure/retry.
5. Confirm deployed release identity and PM2/app health using the approved [VPS runbook](vps-cicd.md). Record evidence and time; do not copy secrets.
6. If a critical regression is found, stop further rollout and follow the documented rollback procedure. Do not edit production files directly without a corresponding reviewed Git change.

**Acceptance:** A concise smoke report records the exact environment, routes, locales, representative files/operations, pass/fail evidence and any incident. Deployment workflow success alone does not satisfy this task.

### P1 — Accessibility audit and remediation

**Goal:** Validate actual interaction, not just ARIA attributes in source.

Audit:
- Keyboard-only navigation, visible focus, logical focus order and focus not obscured by sticky UI.
- Desktop dropdown Escape/outside-click/focus return; mobile navigation and language selector.
- Dialog/drawer focus entry, Escape, close button and focus restoration.
- Uploader labels, rejected-file errors, clipboard feedback and screen-reader announcements.
- Batch status/progress, retry/remove/download icon controls and partial failure announcements.
- Crop controls and comparison slider with keyboard and touch.
- FAQ disclosure relationships and keyboard operation.
- Contrast for body, muted and semantic status text; zoom at 200%; reduced motion.
- Minimum 44px touch targets for primary controls and critical mobile actions.

**Acceptance:** A manual audit report lists each flow, assistive technology/browser used, severity and reproducible evidence. Fixes have focused regression tests. Do not claim WCAG 2.2 AA conformance until the complete audit is actually performed. Avoid adding an accessibility dependency without checking the current toolchain and getting approval.

### P1 — Cross-browser and device coverage

**Historical gap (resolved in P1):** the original config contained only Chromium. Real-device and manual AT checks remain open.

Tasks:
1. Run the existing suite in Chromium and identify browser-specific assumptions before changing configuration.
2. Add Firefox and WebKit smoke projects for the critical routes and interactions; install the required browsers in CI.
3. Prioritize native file picker, drag/drop, worker decode/export, crop interaction, clipboard, downloads, keyboard controls and mobile viewport behavior.
4. Manually test real iOS Safari and Android Chrome where native picker, touch and clipboard behavior cannot be faithfully represented by desktop emulation.
5. Keep flaky or unsupported tests visible and explain any exclusions; do not skip failures to make the matrix green.

**Acceptance:** CI reports the browser matrix and the exact tests covered. Real-device gaps are explicitly recorded.

### P1 — Real backend integration and failure-mode QA

**Goal:** Validate the actual service contract; existing mocked E2E tests are not backend proof.

Tasks:
- Compress: successful batch, mixed partial failure, retry, changed-quality recompress, ZIP and large/slow response.
- Target compress: below-target input, best-effort output above target, partial failure and retry.
- SVG conversion: upload, processing, artifact retrieval, timeout/error.
- Upscale: 2×/4×/8×, standard and face-enhance modes, server progress/SSE, actual output dimensions, failure and retry.
- Verify configured limits, response MIME/filename, expired/failed job behavior and duplicate filenames.
- Check cancellation and navigation semantics against the existing API. Do not promise remote cancellation where no endpoint exists.

**Acceptance:** A staging/test-environment report records request/response behavior, output validation and failure recovery. Use synthetic, non-sensitive files. Never paste tokens, signed URLs or user images into CI logs. Any API/backend contract change requires its own approved design and PR.

### P1 — Performance baseline and optimization

**Goal:** Measure before optimizing; do not claim improvements without before/after evidence.

Targets for field p75:
- LCP ≤ 2.5 seconds.
- INP ≤ 200 milliseconds.
- CLS ≤ 0.1.

Tasks:
1. Establish current production field data where analytics/RUM access is authorized; separate mobile and desktop.
2. Capture lab Lighthouse runs for homepage and representative tool routes with a reproducible device/network profile.
3. Inspect JS bundle, hydration, font loading, image previews/blob URL lifetime, dynamic editor code and uploader interaction.
4. Compare before/after measurements for each optimization. Avoid removing functionality or SEO content solely to improve a lab score.

**Acceptance:** A short report includes URL, device/network profile, date, lab scores and available field p75. If field data is unavailable, state that explicitly.

### P1 — SEO and route integrity

Audit:
- EN/VI/DE canonical and hreflang alternates including x-default.
- Metadata title/description, robots, sitemap, structured data and social metadata.
- Homepage tool catalog links and category/search results.
- Existing tool routes, nested paths, locale switch and redirects, including `/png-to-jpg`.
- No broken internal links, accidental noindex, duplicate canonical or route collision.
- Compare Search Console/indexing and organic landing-page performance before/after the homepage change, if owner access is available.

**Acceptance:** Route/SEO inventory with HTTP and metadata evidence for each locale. Any route, metadata or schema change must include regression tests and preserve existing public URLs unless explicitly approved.

### P2 — Remaining code and test debt (after P0/P1)

- Audit unused legacy route-specific converter clients (`convert-to-jpg-client.tsx`, `convert-to-png-client.tsx`, `convert-to-webp-client.tsx`) and the legacy `png-to-jpg` redirect. Search references and verify routing before deleting or consolidating anything.
- Extend metadata regression coverage beyond the synthetic PNG tEXt marker to representative JPEG EXIF/GPS and WebP metadata. Clearly document format/browser limitations; do not imply exhaustive forensic sanitization.
- Review blob URL and large-image memory behavior across uploader, editor, comparison and batch flows. Verify cleanup on replace, reset, remove, navigation and unmount.
- Review stale V1 branches separately. `feature/ui-ux-improvements-v1` and `feature/worker-reliability-v1` are not part of the merged V2 baseline. Do not merge either branch wholesale; cherry-pick only individually reviewed, still-needed changes.
- Consider future product work (dark mode, tool chaining, undo/zoom, history, global cancellation) only after owner prioritization. These were not part of the approved V2 scope.

## 4. Agent execution rules

1. Fetch the latest `main` before creating a branch. Current baseline is listed at the top of this document; always re-check it at execution time.
2. The repository currently has no `develop` branch. Although `docs/gitflow-deploy.md` describes one, do not create or assume it without owner approval. Base follow-up feature branches on the latest `main`.
3. Use one focused branch and one PR per workstream, for example `qa/a11y-audit`, `qa/cross-browser`, `qa/backend-smoke`, `perf/v2-baseline` or `seo/v2-route-audit`.
4. Never push directly to `main`, merge a PR, dispatch a production workflow or change branch protection/environment secrets unless the repository owner explicitly asks.
5. **Important:** `.github/workflows/deploy-production.yml` deploys on every push to `main` (and supports manual dispatch). Merging a PR into `main` can therefore deploy to the VPS.
6. PR CI runs lint, typecheck, i18n, unit, build, packaged health, Chromium/Firefox/WebKit E2E and 30-sample local lab. Production deployment runs lint, typecheck, i18n, unit, build, packaged health, artifact checksums and guarded activation with loopback health/SHA and rollback; it does **not** run E2E. Require PR CI before merge.
7. Preserve EN/VI/DE copy, existing routes and API/worker contracts. Add translations and tests for every user-visible state.
8. No new runtime dependency, API contract, worker algorithm, environment secret, route removal or SEO rewrite without a clear reason and explicit approval.
9. Include in every PR: scope, root cause, files changed, test commands/results, screenshots for visual changes, accessibility notes, migration/rollback risks and known limitations.
10. Do not report a test, browser, backend, performance or deployment check as passed unless its actual output/evidence was inspected.

## 5. Definition of done for each follow-up PR

- [ ] Focused scope; no unrelated refactor.
- [ ] `pnpm lint` passes.
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm i18n:check` passes.
- [ ] `pnpm test` passes.
- [ ] `pnpm build` passes.
- [ ] `pnpm test:e2e` passes for relevant flows; browser coverage is stated accurately.
- [ ] EN/VI/DE copy and responsive states verified.
- [ ] Keyboard/focus/error/loading/success states covered.
- [ ] Existing route, SEO and processing contracts preserved or explicitly approved.
- [ ] PR reviewed and owner approval obtained before merge.
- [ ] Deployment impact and rollback path documented.

## 6. Source-of-truth phase documents

Read the relevant document before changing a completed subsystem:

- [Design system](ui-ux-v2-design-system.md)
- [Shared uploader](ui-ux-v2-shared-uploader.md)
- [Compress and batch workspace](ui-ux-v2-tool-workspace.md)
- [Convert and target compress](ui-ux-v2-convert-target-workspace.md)
- [Image editor](ui-ux-v2-image-editor-workspace.md)
- [Before/after comparison](ui-ux-v2-comparison-workspace.md)
- [Homepage and navigation](ui-ux-v2-home-navigation.md)
- [Release QA and deployment](ui-ux-v2-release-qa.md)
- [VPS CI/CD runbook](vps-cicd.md)
- [Git flow guide](gitflow-deploy.md) — note that its `develop` branch is not currently present.

---

**Recommended next assignment:** follow the current P3 Final Integration Audit register above. Verify the latest merged tree and CI first, obtain independent production/backend/manual evidence where authorized, and address measured regression/SSR findings in separately reviewed PRs. Do not start another broad redesign.
