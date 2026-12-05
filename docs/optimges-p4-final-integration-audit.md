# P4 Final Integration Audit

Audit snapshot: 2026-12-04 (repository UTC date). Base main `a8ade5479b33d826935debdb4f96f619d70aafbd`, tree `a074a5427358f72c4ed0da4918b9e47f971bb33f`. All eight initial P4 increments merged. Acceptance status: **conditional / NOT SIGNED OFF**. This PR documents evidence and adds a cross-feature browser regression; no runtime changes.

## 1. Evidence

| Phase | PR | Latest PR CI run | Outcome |
|---|---:|---:|---|
| Preview | 22 | 47342384743 | success |
| Export | 23 | 47348885809 | success |
| Batch | 24 | 47352044366 | success |
| Workflow | 25 | 47356025296 | success |
| History | 26 | 47358765563 | success |
| Queue | 27 | 47367195206 | success |
| Theme | 28 | 47376040983 | success: 112 unit, 378 E2E |
| Workspace | 29 | 47376058428 | success: 115 unit, 371 E2E passed first attempt, 1 flaky passed on retry |

Actual job logs inspected for the final two PRs and deployment. PR #28 tested synthetic merge 3499bd7 and #29 tested 2c1485b, both into 3e3218421f946b7ece2e3a79c48e8443b9f079c2. Neither tested the complete post-merge tree. Final main is merge #29, parents e11235b73fc5a0fb557d9acdc46c8fde793f4224 and 3e05b111fb5c69cfd1bac7fad0a12c9ea3093566. Deploy run 47378228160: build-release job 145198978086 passed lint, typecheck, i18n, 118 unit tests (24 files), build and packaging; deploy job 145199694809 reported release 54-a8ade5479b33d826935debdb4f96f619d70aafbd live. This is deployment log evidence, not independent HTTP, PM2, symlink, SHA, or live processing verification. CI is pull_request-only; deployment does not run E2E. Performance steps of #28/#29 passed, but raw report distributions and screenshots were not inspected.

Existing independent suites imply 393 E2E executions on the combined tree (131 per browser). New integration case adds 3 executions (396 total expected; 118 unit unchanged). No local test run. Review actual CI logs, retries, performance report and screenshots before acceptance.

## 2. Integration source review

| Phase | Verified in combined source / prior CI | Residual scope |
|---|---|---|
| P4.1 | preview-viewport.tsx native dialog, focus return, zoom and comparison geometry; original/result preserved | touch/pinch, extreme aspect ratios, real devices; split with different dimensions fit-only |
| P4.2 | export-filename.ts sanitizes stems and maps recognized MIME; zip-utils.ts reserves case-insensitive unique entries; all 3 batch clients call shared naming for individual and selected ZIP downloads | direct editor format selection/re-encode, individual batch overrides; unknown MIME not forensic validation |
| P4.3 | batch-manager.tsx selects by stable IDs; filter/sort display-only, hidden selection count; selectedReady/changed/failed actions reuse processing handlers | output image inspector, per-row independent settings, virtualization; regular compression changes IDs on recompress |
| P4.4 | image-workflow.ts chains actual Blobs, validates MIME and decoded geometry, caps steps/results; image-workflow-client.tsx uses hydration gate, queue signal, shared export naming, P4.8 slots | server tools, cross-route handoff, instant stop, peak RAM, animated files |
| P4.5 | use-editor-session.ts and editor-history-state.ts preserve output references, replace/revoke active URLs, cap timeline 6 / 64 MiB with oversized latest exception | parameter/crop/zoom/custom names not versioned; no persistent files |
| P4.6 | processing-queue.ts one local worker operation, 20 waiting, 20 recent terminal metadata, owner abort and passive server monitor; workspace observer isolated from task result | source/final decode outside facade, remote cancel/retry, durable queue, decode deadline |
| P4.7 | semantic tokens, native color-scheme, theme-preference.ts explicit/System fallback, footer selector; both contrast tests passed in #28 | combined navigation/dialog/inspector colors, CSP and device/forced-colors review |
| P4.8 | personal-workspace.ts allowlists tool/operation and bounded metadata, tracking default off, favorites/preset storage; /workspace noindex and excluded from 138 URL sitemap | write-denial privacy edge case below, storage expiry physical cleanup, no account or image recovery |

## 3. Findings and acceptance blockers

- **P4-A01 / High, verification gap:** combined E2E suite absent on final merge SHA. This audit branch triggers full PR CI with combined source and an extra end-to-end scenario across dark theme, workflow presets, local queue, actual exported bytes, workspace activity and opt-out. Require clean CI; record exact tree/run, no assumption of success before logs.
- **P4-A02 / Medium, reproducible code-path concern:** in personal-workspace.ts write(), failed localStorage.setItem is silently ignored while cached state is updated. If an existing persisted tracking=true record is readable but writes fail, setTracking(false)/clearActivity can appear successful in memory while old activity survives in storage and returns after a full reload. No warning in privacy UI. Source-derived scenario, not reproduced in browser. Prioritize fail-closed tracking for current session, explicit durable-deletion failure feedback, safe removal attempt and deterministic storage denial tests; cannot guarantee deletion if browser denies both write/remove. Verify next reload behavior and avoid falsely promising erasure. Also expiry filtering is logical on read; physical old records may survive until a later successful write, documented limitation.
- **P4-A03 / Medium, observed flaky regression:** Firefox native picker test e2e/uploader.spec.ts timed out waiting for filechooser in #28's previous run 47369515624 (retry passed) and latest #29 47376058428 (retry passed). Do not remove native-picker coverage, raise retry count, or claim root cause proven. Inspect trace/error context and test actual repeated native picker in Firefox; isolate automation vs product defect.
- **P4-A04 / Medium, resource/cancellation:** queue slot wraps worker transport createImageBitmap plus dispatch; 120s timeout starts after decode, so a stalled decode can hold slot and stop state indefinitely. Workflow readBitmapSize before/after worker operation and source preview decode are outside queue, and ZIP/download buffers outside history budgets. These are source-reviewed design limits, not observed production incidents. Stress test 16MP, 10-image batch, oversized history, slow decode, navigation/abort and memory recovery; consider bounded decode timeout/late bitmap cleanup separately.
- **P4-A05 / Medium, accessibility/visual evidence:** no screenshots inspected, no manual device/screen reader tests. Validate 320/390/768/1280 widths, 200% zoom, EN/VI/DE, keyboard order, focus restoration, modal Escape, dark contrast (including gradients, overlays, disabled/focus and image checkerboards), touch scroll, reduced motion. #28 contrast token checks are not whole-site WCAG certification.
- **P4-A06 / High release gate:** production deployment reports live but no independent HTTP health/read-only SHA/PM2 check, live artifact processing, rollback test or production performance evidence. P0/P1 remaining gates and P3 release health/rollback/smoke remain open. Do not send test images to production backend without approved scope; staging/mocks are not live evidence.

## 4. Prioritized follow-up

1. Run and inspect this combined PR's full CI. Fix actual failures, no weakening assertions. Investigate recurring Firefox flake.
2. Fix P4-A02 privacy storage failure path with explicit UX and regression tests in focused PR.
3. Manual visual/device/a11y and memory stress QA; record artifacts and limitations. Compare raw performance baseline on same environment with P1 and budget, not just workflow exit status.
4. P3 production hardening: release SHA/health endpoint, deploy health and rollback, production smoke, approved backend/staging, performance and device/Search Console review. Verify live read-only state (date, current symlink, PM2) separately from deployment log.
5. Deferred P4 enhancements need owner priority; no broad feature expansion before acceptance.

## 5. Regression checklist

- [x] Eight PRs merged and their own latest CI successful.
- [x] Combined main build-release and 118 unit tests successful.
- [x] Combined source reviewed at pinned SHA.
- [ ] Combined full Chromium/Firefox/WebKit E2E and performance report inspected.
- [ ] Privacy storage-denial issue resolved and tested.
- [ ] Firefox picker flake investigated and manual picker verified.
- [ ] Manual UI/device/a11y and memory/queue stress evidence.
- [ ] Independent live production health/functional verification and P3 release gates.

Audit-only rollback: revert this PR; no runtime code/migration changes. Merging even documentation/test changes triggers existing main auto-deploy; owner decides when to merge. Update this report with verified results rather than marking all gates complete prematurely.


## 6. Evidence update — 2026-12-05, integrated main d87425f5f3cba8edb0fc5668d759de788d6837b9

- #30–33 merged. #30 combined integration 47388082181 passed (one Firefox retry). #31 privacy fallback 47455432894 clean 122 unit / 399 E2E. #32 final CI 47458939590 job 145479372669: 122 unit / 405 E2E, all passed. #33 CI 47457270134 job 145473784770: 127 unit / 408 E2E, all passed. Each tested its own PR tree; these are not yet proof of all four fixes on final combined tree.
- Main deploy 47467259295: build-release/deploy succeeded, 127 unit passed, release 58-d87425f5f3cba8edb0fc5668d759de788d6837b9 reported live. Deployment log only, not independent production verification.
- A01: combined original P4 regression executed successfully. New combined PR CI needed on the latest fixes; raw performance comparison remains open.
- A02: storage denial/fallback mitigated and automated tests passed. Durable deletion still cannot be guaranteed if storage rejects write and remove; manual shared-device/denied-storage QA remains.
- A03: native-picker mitigation and repeated-picker regression passed #32; prior failure traces investigated in #32. Manual Firefox OS dialog/cancel still not verified; exact root cause not proven.
- A04: shared bounded decoder, late bitmap disposal and synthetic memory/queue stress passed #33; not a measurement of peak RAM or real low-memory device behavior.
- A05: source review identifies focus loss when closing the batch inspector (focused element removed), and when clearing queue records (focused button disabled). Focus restoration changes and targeted browser reflow/keyboard regressions in P4.QA.5. Native preview dialog trigger gets aria-haspopup. No new dependency. See docs/optimges-p4-accessibility-reflow.md. CI pending; no actual visual/device/screen-reader sign-off.
- A06: independent production verification/P3 remains open.

Overall acceptance remains conditional. Do not use deploy success as proof of live processing or completed accessibility audit.


## 7. A05 automation update and A06 entry

#34 merged at main `f24a48bdfcb468f3e1bc837952a68c2f7e4a9387`; final CI 47468064071 completed successfully: 127 unit and 426 E2E passed, performance baseline step success. First run stopped at refs lint; fixed via stable control IDs and event-only focus restoration. No retries in final E2E summary. All A01–A05 automated follow-ups merged and passed. Manual accessibility, device, actual zoom, native OS picker and peak RAM evidence remain outstanding. Performance artifacts have not been compared.

P3.1 adds a public read-only frontend liveness endpoint with embedded build SHA and checks the actual packaged release before upload. This is enabling infrastructure for A06, not completed production verification. P3.2 activation health/rollback and P3.3 production smoke remain separate tasks.


## 8. A06 / P3.1 evidence and P3.2 entry

#35 merged at bc83c69da1cde5afb3917a395fa453ce38dc4172. CI 47470195083 passed 129 unit and 429 E2E; packaged standalone SHA check passed. Deployment 47473354745 passed package verification of main SHA and reported release 60-bc83c69 live. This is not independent production health evidence. P3.2 adds guarded activation, verified rollback and isolated artifact staging; see docs/optimges-p3-deploy-safety.md. Mock-PM2 tests and CI pending, no production fault injection. A06 remains open pending independent checks and remaining P3 gates.


## 9. P3 final integration entry — 2026-12-05

All six P3 PRs #35–40 merged at audited main 539a55e82d2b05904f22170a41ea6ba2b516ba75. Individual final CI green. #37 final run 47526407629 passed 152 unit and 432 E2E after trace-based favicon/blob and cookie isolation fixes. #40 final run 47505476280 passed 140 unit and 438 E2E. Final deploy 47532097828 passed 164 unit, packaged release identity and previous/candidate/final health on VPS; release 65-1-539a55e reported live. This is now actual guarded activation evidence (not just PM2 status), but not independent public HTTP/browser/backend verification or an observed production rollback. Public health/home/robots GET access remained unavailable in the audit session. Full combined regression pending integration PR. Latest local performance artifact 15935074874 inspected: 30/30 PASS, 12 proposed-margin flags against pre-P4 baseline; see audit for repeated findings. A01–A05 automated follow-ups merged; A06 and manual P0/P1/P3 gates remain conditional. Refer to [P3 final integration audit](optimges-p3-final-integration-audit.md) for the current register and next actions.
