# P3 Final Integration Audit — Optimges V2

Audit date 2026-12-05 (UTC timestamps in GitHub). Audited main `539a55e82d2b05904f22170a41ea6ba2b516ba75`, tree `93ffe8bd26ee37b4ddedabd227d550c722478ce2`. Repository owner merged #35–40. This is the current acceptance register; implementation complete is not production acceptance. Do not open P5 or silently expand P4.

## 1. Verified integration and deployment evidence

| Workstream | PR | Final CI run | Result |
|---|---:|---:|---|
| Release identity | 35 | 47470195083 | Merged, CI success |
| Guarded activation/rollback | 36 | 47488452130 | Merged, CI success |
| Production smoke harness | 37 | 47526407629 | Merged, 152 unit / 432 E2E passed |
| Backend acceptance harness | 38 | 47493993718 | Merged, CI success |
| Performance evidence | 39 | 47502796945 | Merged, CI success |
| Device/GSC evidence | 40 | 47505476280 | Merged, 140 unit / 438 E2E passed |

Actual final PR state and run conclusions verified. #37 final source/trace corrections (isolated API cookie jar, versioned favicon, native same-origin Blob read) passed all 27 named checks on all three engines in localhost CI. #40 emulated touch/device regression green. Separate PR trees do not prove final combined E2E. CI is pull_request-only.

[Main deployment 47532097828](https://github.com/ClarkLusm/image-tools/actions/runs/47532097828): build-release 164/164 unit (30 test files), lint/typecheck/i18n/build/package and packaged health success; SHA exact 539a55e82d2b05904f22170a41ea6ba2b516ba75. VPS deploy at 14:46 UTC recorded previous release exact-health PASS (0870f6e6..., attempt 1), candidate health PASS (attempt 2), candidate final after PM2 save PASS (attempt 1), live release 65-1-539a55e. Some SHA characters masked in deployment log by CI; package job identifies exact SHA. No actual rollback occurred. This is actual loopback liveness and guarded activation evidence, not public Nginx/TLS, backend readiness, independent VPS inspection or complete journey. No production workflow dispatched by audit. Public read-only access attempts to /api/health, /robots.txt and / failed in available session tool; no public HTTP status or outage inference.

Expected integration suite before audit fixes: 164 unit, 441 E2E (147/engine), 30 perf samples. This PR adds 4 guard integration unit cases; expected 168/441/30. Require exact CI evidence for combined tree before merge; do not report anticipated counts as achieved. Main auto-deploys even documentation changes. Owner decides merge.

## 2. Acceptance register (current, supersedes historical queue)

| Gate | Evidence | Status / remaining |
|---|---|---|
| P0 release | Actual guarded VPS activation above | PARTIAL: independent public smoke and representative local journeys, approved backend |
| P1 browser/accessibility | Chromium/Firefox/WebKit, keyboard/contrast/reflow/touch/picker regression | AUTOMATED PASS individually; real OS picker, AT, zoom, real touch and overlays BLOCKED |
| P1/P2 SEO/routing | 138 canonical sitemap URLs, EN/VI/DE metadata and aliases, prior CI | AUTOMATED PASS individually; raw locale lang issue and Google decisions open |
| P1 backend | Direct QA harness and mocked UI tests | BLOCKED: approved real service, fixture/limits/expiry, UI journey, quality, authorized logs |
| P1/P3.5 perf | 3 inspected lab artifacts; review findings below | REVIEW; no same-host repeats, production lab, Lighthouse, field p75 or peak RAM |
| P2 debt | Reviewed V1 branch, converter consolidation, EXIF/GPS/WebP, URL lifecycle/decoder | IMPLEMENTED; unsupported formats, real memory and forensic scope not proven |
| P4.1–4.8 | Eight initial features merged; A01–A05 automated follow-ups #30–34 merged | IMPLEMENTED; manual/production gates and explicitly deferred scope remain |
| P3.1/3.2 | Packaged SHA; actual VPS previous/candidate/final checks | PASS for observed activation; production rollback fault injection not executed/authorized |
| P3.3 | #37 actual local smoke runner all browsers green | BLOCKED live: exact public health + same smoke on operator-approved environment |
| P3.4 | Offline tests, owned-job token/SSE/polling/CORS harness | BLOCKED real backend; no automatic production jobs |
| P3.5 | Comparator and read-only production lab CLI merged | REVIEW lab; BLOCKED live metrics/field |
| P3.6 | Touch-capable browser simulation and offline GSC comparator merged | BLOCKED physical devices/AT and Search Console owner export |
| P4-A06 | All P3 code merged and activation logged | CONDITIONAL: unresolved P0/P1/P3 evidence; no full release sign-off |

## 3. Performance recheck with raw artifacts

Recomputed medians from 30 raw successful samples per run; all three reports schema 1, Node v22.23.5, Chromium 159.0.8154.6, Linux and identical reported profiles/cache/settle. Hardware/runner load not attested; no causal claim. Sources:
- Before P4 run 47323320625 / artifact 15835262111, tested synthetic merge 6e6d98afc4fb53c7c7814f4793f37e434f1f1d5e.
- #38 run 47493993718 / artifact 15921599428, tested synthetic merge 3637ab67d9a8300b7b873d70074ec1d86c8aa4ae.
- Latest #37 run 47526407629 / artifact 15935074874, tested synthetic merge b3126c5de3dd7d446df6db3ef712fd4e2a0cba88, captured 2026-12-05T13:52:36.841Z. This is not final main.

| Median | Before P4 | #38 | Latest #37 |
|---|---:|---:|---:|
| Mobile homepage LCP ms | 796 | 652 | 652 |
| Mobile homepage CLS | .23855 | 0 | 0 |
| Mobile homepage observed blocking ms | 38 | 68 | 98 |
| Mobile resize upload ready ms | 94.609 | 126.960 | 159.523 |
| Mobile resize processing ms | 496.803 | 645.386 | 534.928 |
| Desktop homepage JS transfer bytes | 253081 | 284230 | 284230 |
| Desktop resize JS transfer bytes | 254649 | 293062 | 293062 |

Using P3.5 screening margins, latest vs before flags 12 pairs: desktop JS all five routes, mobile observed blocking all five routes, mobile home search and resize upload ready. Latest vs #38 flags six (mobile blocking five + upload ready). Resize processing no longer exceeds the prior margin, but remains slower than pre-P4 median. JS transfer growth +12–15% reproduced on distinct runners; timing variance needs controlled same-machine repetition. Do not claim production LCP/INP/CLS from these or optimize by removing features/SEO. Save artifacts before expiry. Existing lab methodology preserved. Field p75 thresholds LCP <=2.5s, INP <=200ms, CLS <=.1; no field data available.

## 4. Source-derived cross-phase finding and small correction

P3.3 trace-established favicon query is not accepted by P3.5 production lab guard (same allowlisted /favicon.ico but rejects search). Fix exact Next versioned favicon query and HTTP-only protocol check in performance-evidence.mjs; no arbitrary queries, unsafe image proxies, backend paths or mutations permitted. Four new shared-policy tests exercise production/loopback origin, known favicon, negative requests, native blob only in smoke path. Chromium performance harness does not upload/process images and should not permit blob reads. No production runner execution; source risk, not a measured production failure. Existing per-tool QA tests unchanged.

Separate issue P3.6 noted: root layout initial html lang=en; locale layout changes it via client effect. VI/DE no-JS and AT initial language correctness needs focused locale-root architecture evaluation; preserve static generation, metadata, locale aliases, theme bootstrap, analytics, robots/sitemap/API route behavior. No runtime layout change in this PR.

## 5. Ordered remaining work

- **P3-A01 — combined integration CI (this PR):** verify exact merged-tree regression, packaged health, performance artifact and retry/trace evidence. Address observed failures only; no skipping. Audit record remains pending until CI read.
- **P3-A02 — independent public verification (highest external release gate):** operator runs `OPTIMGES_PRODUCTION_SMOKE=yes OPTIMGES_EXPECTED_SHA="<actual full live SHA>" pnpm test:production:smoke` on approved network after verifying latest release; 27 checks. Smoke only exercises resize among local operations; complete P0 crop/format/metadata/background local-only journey and VPS read-only symlink/PM2 identity separately. No live backend POST by this smoke. Attach sanitized report to acceptance register.
- **P3-A03 — approved backend acceptance:** owner identifies non-production URL/quota/CORS and controlled fixtures; run existing opt-in backend harness once; complete frontend UI failure/retry/ZIP, limits/expiry and upscale quality. Distinguish missing evidence from FAIL, stop new jobs if uncertain. Production job authorization is separate.
- **P3-A04 — performance regression investigation:** same-host before/after repeated lab with matched profiles; analyze shared client chunks/navbar, hydration/main-thread work and decode/upload path, then small optimization PR(s) with regression and measurements. Separate production lab with exact SHA and no backend requests; gather field data/Lighthouse/device memory if authorized.
- **P3-A05 — server-rendered locale language:** focused design/fix with raw HTML EN/VI/DE, no-JS, canonical, sitemap/alias/health and theme regressions. Do not add per-request dynamic rendering merely to set lang without measuring impact; review Next locale root layout architecture and public route contracts.
- **P3-A06 — manual closure:** real device/AT matrix, actual zoom/native file dialog, storage-denial and peak memory tests, Search Console owner exports and actual indexing/CWV evidence. Retain physical evidence limitations and record dates/versions/expected vs actual. Final P0–P4 sign-off only when gates evidenced or owner explicitly accepts documented risk. These workstreams may proceed independently where prerequisites are met; no new product phase until acceptance/owner decision.

See [handoff](optimges-v2-agent-handoff.md), [P4 audit](optimges-p4-final-integration-audit.md), [deployment](optimges-p3-deploy-safety.md), [smoke](optimges-p3-production-smoke.md), [backend](optimges-p3-backend-integration.md), [performance](optimges-p3-performance.md), [device/GSC](optimges-p3-device-search-console.md). Audit changes docs/QA guard/unit tests only; no app code, secrets, dependencies, deployment workflow, API/SEO routes or worker change. Revert this PR if necessary; no migration. No actual production or live backend run performed in this task.


## 6. P3-A02 — 2026-12-06 verification attempt (PARTIAL / BLOCKED)

Latest main at inspection: `479efcdc76f139057dfb8cbe67eb049401febd49` (PR #46 merged after #42–45). PR #46 [CI 47547306142](https://github.com/ClarkLusm/image-tools/actions/runs/47547306142) succeeded with 468 E2E executions. [Deployment 47592456329](https://github.com/ClarkLusm/image-tools/actions/runs/47592456329), build-release job 145901733859 and deploy job 145902028117, both success. Actual log inspection: packaged standalone health PASS for exact full SHA at 01:20:06 UTC; previous release health PASS (83b834e..., attempt 1), candidate health PASS (479efcd..., attempt 2), final candidate health PASS (attempt 1); release `71-1-479efcdc76f139057dfb8cbe67eb049401febd49` reported live at 01:20:50 UTC. This is deployment/loopback evidence, not independent public verification.

| Check | Result / evidence |
| --- | --- |
| Exact packaged SHA and guarded activation | PASS, deployment logs above |
| Direct public GET /api/health | BLOCKED: local curl exits 6, DNS resolution failure in execution environment |
| Public web content | PARTIAL: indexed/extracted EN/VI/DE home and EN resize/crop/JPG/metadata/background pages accessible through web retrieval; EN home still shows legacy Start with Compress rather than latest quick-compress layout, VI/DE also legacy. Retrieval can be cached; no direct HTTP status, headers or release SHA. Possible stale index/cache or live mismatch, not established outage or confirmed wrong deployment. |
| robots.txt, sitemap.xml | BLOCKED: web retrieval could not access them; no direct HTTP evidence |
| 27-check guarded production smoke | NOT RUN: no verified public release SHA; direct DNS blocked and pnpm unavailable in execution environment |
| Independent VPS symlink / PM2 | NOT RUN: no authorized shell access in this session |
| Local-only production resize/crop/format/metadata/background download journeys | NOT RUN: no reachable live browser environment |
| Header flag/theme/shortcut UI and mobile / SEO canonical/hreflang | NOT RUN on latest public release |
| Server compression, target compression, SVG, upscale | OUT OF SCOPE: no production backend POST, jobs or uploads attempted |

Operator continuation from approved network, in checkout of the release under test (install repository dependencies and Chromium if needed):

```bash
curl --fail --silent --show-error --max-time 10 https://optimges.com/api/health
# Only proceed if public health says status ok, service optimges-web and full SHA
# matches the currently deployed release. Recheck main/deploy if a newer release exists.
OPTIMGES_PRODUCTION_SMOKE=yes OPTIMGES_EXPECTED_SHA=479efcdc76f139057dfb8cbe67eb049401febd49 pnpm test:production:smoke
```

Capture sanitized report and exact SHA/time. If public SHA differs or is missing, investigate release routing/CDN/cache and health before continuing; do not purge caches, redeploy or rollback merely on web extraction evidence. Complete synthetic local-only crop, JPG conversion, metadata removal and background removal with actual output validation and no server job submissions; independently inspect VPS current symlink/PM2 status if authorized. Check current UI on mobile/desktop and EN/VI/DE. P3-A02 and P4-A06 remain open. No app code, production configuration, deployment or backend mutations performed during this audit. Documentation-only PR is for evidence review; merging into main automatically triggers a new deployment and SHA, so recheck release identity on the next operator run.


## 7. Owner direction and P3-A04 baseline refresh — 2026-12-06

Owner requested closing P3-A02 and moving on after #47 merged. **P3-A02 CLOSED / DEFERRED by owner decision, not PASS.** The missing independent public SHA, 27-check smoke, local-only production journeys, browser UX and independent VPS inspection in section 6 remain unverified risks for final sign-off. No new production checks or uploads in this follow-up. P4-A06 remains conditional. Main at inspection: `12c725f46277055365cc3d0db0c48eda59ad1cce`.

**P3-A03 BLOCKED / deferred:** repository provides a harness and example localhost endpoint, not a confirmed authorized non-production service, quota, CORS or controlled fixtures. No backend jobs attempted. Proceed with independent P3-A04 while prerequisites are missing.

**P3-A04 IN PROGRESS:** inspected raw JSON in four downloaded GitHub artifacts, each 30/30 PASS; identical recorded schema, Node v22.23.5, Linux, Chromium 159.0.8154.6, profiles, localhost origin, cache, sample count and settle. These are distinct runner measurements, not same-host controlled experiments or live field data.

| Source | Run | Artifact | Measured commit |
| --- | --- | --- | --- |
| pre-P4 | 47323320625 | 15835262111 | 6e6d98afc4fb53c7c7814f4793f37e434f1f1d5e |
| #37 | 47526407629 | 15935074874 | b3126c5de3dd7d446df6db3ef712fd4e2a0cba88 |
| #46 | 47547306142 | 15944708146 | 8c54755222bc739802aad04175c7bcc17048d9e1 |
| #47 | 47596930734 | 15965297563 | cdbce1f887b2fff55663961aa3bb143dc4fdbf0c |

#46 and #47 CI each passed 468 E2E. Recomputed raw medians (JS in bytes, time in ms):

| Metric | pre-P4 | #37 | #46 | #47 |
| --- | ---: | ---: | ---: | ---: |
| Desktop home JS | 253081 | 284230 | 225853 | 225853 |
| Desktop compress JS | 282131 | 318349 | 355142 | 355142 |
| Desktop resize JS | 254649 | 293062 | 329262 | 329262 |
| Desktop crop/upscale JS (each) | 267175 | 306319 | 342208 | 342208 |
| Mobile home LCP | 796 | 652 | 660 | 644 |
| Mobile home blocking | 38 | 98 | 85 | 44 |
| Mobile resize blocking | 44 | 100 | 89 | 51 |
| Mobile resize upload ready | 94.609 | 159.523 | 143.406 | 120.254 |
| Mobile resize processing | 496.803 | 534.928 | 527.090 | 578.377 |
| Mobile resize live blob URLs after reset | 1 | 1 | 1 | 1 |

Using the existing comparator margins independently on raw samples: pre-P4→#47 9 REVIEW metric/route/profile pairs (8 JS transfer pairs on four tool routes, mobile resize upload); #37→#47 8 (the same JS pairs); #46→#47 zero; no missing applicable metrics. Desktop home JS is down ~10.8% vs pre-P4, while tool routes are up ~26–29%. #46/#47 have identical desktop JS counts in bytes but notably different timing, consistent with runner noise; causality not established. Initial settled-window resource transfer is not total session cost or necessarily the same set of loaded chunks; do not attribute changes to the home redesign without tracing.

Source review identifies candidates, not proven root causes: shared locale layout mounts WorkspaceTracker, navbar includes processing queue/theme controls, and compact compressor imports shared batch/export/API code. Investigate which chunks are actually loaded before changing lazy boundaries. This PR adds local-only per-sample `metrics.jsChunks` diagnostics (known static chunk basename, transfer/encoded/decoded bytes and request count; bounded 100, no URL/query). Existing summary/comparison metrics and production guard unchanged; no app runtime changes. Unit coverage for aggregation/filter/boundary. CI pending; local pnpm/Playwright unavailable.

### Controlled next experiment

On an approved machine use two clean detached Git worktrees with the verified pre-change and candidate commits. Build both with identical Node/pnpm/browser, lockfile, localhost environment variables (see CI); install Chromium once, no live API. Run `pnpm perf:lab` sequentially in ABBA order (baseline, candidate, candidate, baseline) on port 3100; copy each `performance-report.json` outside the worktree before the next run overwrites it. Record CPU/OS/load, exact SHA and all raw reports. For chunk diagnostics on both revisions use the identical reviewed diagnostic runner change without modifying the app code, and record that harness revision separately. Compare matched raw reports with `node scripts/compare-performance.mjs <before> <after>`; REVIEW is advisory. Use chunk names/decoded sizes and browser CPU profiling to select a single optimization, then repeat the same experiment and existing functional matrix. Do not claim an optimization or production CWV gain until measured. No workflow, production, dependency or deployment changes authorized by this PR.


## 8. P3-A04.1 measured prefetch result and A04.2 shared queue candidate

Owner merged #48 and #49; base for the next experiment is main `a5329db695f38a2a256618e831cf00345703c17d`. Reopened raw [#49 paired benchmark](https://github.com/ClarkLusm/image-tools/actions/runs/47599125252), artifact 15966144744. Both before/after comparator results WITHIN_BUDGET; four 30-sample reports (ABBA on one runner), candidate measured commit `e2b8b6894a0de19d9c97408a23543fc50cda061a`. Desktop candidate sample lists show the two large common chunks `7b142307f1408a5b.js` (70,133 transfer / 223,447 decoded bytes) and `bac48c8095c33b96.js` (30,916 transfer / 111,376 decoded bytes) on all five routes. Hashes alone do not establish package attribution. Prior experiment reduced initial transfer on tool pages by ~38 KB by removing automatic prefetch on the two home brand links. The home navigation latency trade-off remains unmeasured.

A04.2 candidate: keep the queue store, live counts, trigger, modal shell, close and Escape/focus restoration synchronous. Move dialog-only translated details, operation labels, task list and controls into an interaction-loaded component. No queue scheduling, cancellation, tracking, storage, job, SEO, theme or dependency changes. During chunk loading the modal remains closable; failed loading shows a localized retry and does not alter tasks. Existing queue tests plus first-open/reopen/focus regression. This is a source-derived candidate, not attribution of either large measured hash to queue code.

Reuse the branch-scoped ABBA workflow from #49, with exact merged baseline and unchanged measurement runner and lockfile. Capture four raw reports and comparisons. After measurement, in disposable baseline worktree only, enable browser source maps for a separate diagnostic build and export sanitized source membership (app-relative module paths or package names only; no raw source maps or source contents). Do not treat source membership as per-module transfer size. If chunk filenames differ from measured build or maps are unavailable, attribution remains unresolved. No deployment build configuration changed. Source-map diagnostics are best effort and separate from the benchmark verdict. Review first-open latency trade-off, byte savings and functional CI before merging; no measured benefit claimed yet. Remove or disable branch-specific workflow once the experiment is reviewed.


## 9. P3-A04.2 measured result and A04.3 workspace dependency boundary

Owner merged #50, current baseline `5bd34fd46fcad116044cb5cb0112507d2d50b2ae`. [Paired run 47607198171](https://github.com/ClarkLusm/image-tools/actions/runs/47607198171), artifact 15970395457: inspected four raw 30-sample reports, before commit a5329db695f38a2a256618e831cf00345703c17d, candidate 04495d6f3ee9e44c264b594a1ccd4b87fb5bb1e0. Both before/after and both repeat comparator statuses WITHIN_BUDGET. Median JS transfer bytes identical across repeats:

| Route | Desktop before | Desktop after | Mobile before | Mobile after |
| --- | ---: | ---: | ---: | ---: |
| Home | 225862 | 224779 | 220911 | 219828 |
| Compress | 316891 | 315976 | 219789 | 218707 |
| Resize | 291011 | 290419 | 261596 | 260701 |
| Crop | 303957 | 303178 | 264780 | 263698 |
| Upscale | 303957 | 303178 | 218143 | 217042 |

Modest savings 592–1101 bytes; first-open queue latency not measured. Ordinary CI 47607198172 passed. Separate source-map report had 33 maps, zero exact measured chunk filename matches: cannot attribute measured shared hashes to specific modules or claim module-level transfer size. Do not repeat an unmatched diagnostic build as proof.

A04.3 source-derived candidate: the globally imported activity store previously imported preset schema from image-workflow (which also imports bitmap decoding and filename/export logic). Move preset storage into workflow-preset-storage and pure schema into workflow-preset; workspace and workflow screens import those modules directly, with existing image-workflow schema re-exports maintained for compatibility. Keep existing three localStorage keys, validation, opt-in behavior, privacy deletion, storage failure handling, and queue recordOutcome unchanged. Global WorkspaceTracker now subscribes to the boolean tracking flag instead of the whole workspace snapshot, avoiding renders for favorites and activity changes when tracking is unchanged. No async storage transition, no dependency or backend changes. Tests preserve existing privacy cases and add legacy slot, invalid preset, independent keys, denial behavior. Reuse exact ABBA method with merged #50 baseline; remove unmatched map experiment from scoped workflow. No measured A04.3 benefit claimed until paired artifact and functional CI inspected. Production/field data remain unverified.


## 10. Consolidated P3 follow-up (owner requested one commit / one branch update)

Baseline main `6d7caf0b13b15dc832d665cfaee21aa6c541ed8c`, #51 merged. [CI 47611430802](https://github.com/ClarkLusm/image-tools/actions/runs/47611430802) PASS. [Paired run 47611430815](https://github.com/ClarkLusm/image-tools/actions/runs/47611430815), artifact 15971926689, inspected all four reports, 120/120 successful. Candidate measured SHA 2677f7528d013e5e389396182e5bac541cab0e36. Both before/after and both repeat comparisons WITHIN_BUDGET. Desktop JS transfer bytes, prior → #51: home 224779→223968, compress 315976→316824, resize 290419→291589, crop/upscale 303178→303539. Mobile: home 219828→218490, compress 218707→217377, resize 260701→261171, crop 263698→263190, upscale 217042→215710. Small mixed changes; no broad performance gain claim.

- A04.4: reuse Intl.Collator for one name sort; memoize derived view/selection while dependencies unchanged. Preserve numeric locale sort, stable duplicate ordering, original processing order, hidden selections, retries, archive/export behavior and compact homepage. Independent Node 22.16.0 synthetic 100 names × 200 sorts, three EN/VI/DE equivalence assertions: 472.24 ms old vs 18.51 ms new (single local microbenchmark, not app or browser evidence). New unit case checks accented/numeric/duplicate names across locales.
- A04.5: reuse existing editor source URL for dimension read; no extra temporary object URL, unchanged HTMLImageElement dimension semantics, current-source guard and reset/replacement ownership. Existing worker BitmapDecoder timeout/cap/transfer semantics unchanged. Extend actual browser lifecycle test to assert two allocations per selection in the resize editor. No claim of eliminating native decoding, reducing peak RAM or accelerating real browser decode.
- A04.6: combined ABBA experiment against exact merged #51, same runner, unchanged lockfile and harness, separate prerender guard. This measures combined effects, not isolated causal attribution for each change. Require actual paired reports and regression CI; no production/field/Lighthouse or first-open latency proof. Prior measured largest chunks still lack matching module attribution.
- A05: move root document to existing static locale segment (see https://nextjs.org/docs/app/guides/internationalization and https://next-intl.dev/docs/routing/setup). Keep font, stylesheet, theme bootstrap, analytics, metadata, provider and client language sync. No per-request headers lookup or route/URL change. Extend raw HTML assertions across all 138 canonical URLs plus workspace/placeholder and no-JS home/resize EN/VI/DE; paired workflow checks original localized prerender entries remain. Confirm build, default 404 behavior, redirects, favicon/social metadata, health, client locale switch/theme and existing browser tests before merge.
- A06: **BLOCKED** actual Android/iOS/AT/native picker/zoom, real-device peak memory and authorized GSC exports remain unavailable. Keep operator checklist in device/Search Console dossier. Automated tests are not acceptance of manual gates. P3-A03 still lacks approved non-production service; P3-A02 owner-deferred, not PASS. P4-A06 remains conditional.

One combined candidate commit; no dependencies, backend jobs or deployment changes. Full local build/Playwright unavailable (no installed pnpm/checkout). CI and paired measurement pending, not a completion claim. Review together, revert the single candidate commit if necessary. Do not merge on failed CI or unreviewed performance regressions.


## 11. Post-#52 evidence and five acceptance-hardening follow-ups

Owner merged #52. Main `72a6b83b82699d5ed2988b379569f32beb336370`. [PR CI 47614684830](https://github.com/ClarkLusm/image-tools/actions/runs/47614684830): 477 E2E passed, 32 unit test files passed. [Deployment 47627294592](https://github.com/ClarkLusm/image-tools/actions/runs/47627294592): 173 unit tests and exact packaged health PASS; previous, candidate and final candidate health PASS; release 77-1-72a6b83b82699d5ed2988b379569f32beb336370 live at 08:21:40 UTC on 2026-12-06. This is VPS activation/loopback evidence, not independent public smoke.

[Paired benchmark 47614684838](https://github.com/ClarkLusm/image-tools/actions/runs/47614684838), artifact 15972514378: four actual 30-sample reports, 120/120 PASS; baseline 6d7caf0b13b15dc832d665cfaee21aa6c541ed8c, measured synthetic candidate b60e6638f26c1cef521db6f89b6460ba9487350a, all four comparisons WITHIN_BUDGET. Intel Xeon Platinum 8573C, Linux x86_64, Node 22.23.5, pnpm 10.34.9. Prerender check 147 baseline localized entries, missing zero. Pooled six-sample medians per revision (JS transfer bytes):

| Route | Desktop before | Desktop after | Mobile before | Mobile after |
|---|---:|---:|---:|---:|
| Home | 223968 | 222338 | 218490 | 216860 |
| Compress | 316824 | 315334 | 217377 | 215745 |
| Resize | 291589 | 290061 | 261171 | 259575 |
| Crop | 303539 | 302028 | 263190 | 261602 |
| Upscale | 303539 | 302028 | 215710 | 214022 |

Mobile home LCP 656→650ms, blocking 92→87ms; mobile resize LCP 660→658ms, blocking 76→78.5ms. Combined experiment, no isolated causal attribution; small JS reduction 1490–1688 bytes. A04.4–A04.6 implementation and local combined comparison accepted within screening margins, A05 raw HTML/no-JS tests and prerender check passed in CI. Field/production timing, unmatched module attribution and first-open latency remain unverified.

The ordered plan has no five new product tasks after A06. Owner requested a further five-task batch; keep within existing P3 acceptance work, not P5. Follow-ups:
1. Offline paired report validator: exact expected distinct revisions, strictly ordered capture timestamps and all four comparisons including repeat stability. Run `node scripts/compare-paired-performance.mjs <extracted-dir> <baseline-sha> <candidate-sha>`; REVIEW/BLOCKED nonzero. Timestamps do not attest host identity. Retire old branch-only benchmark workflow (ordinary 30-sample PR lab remains); use reusable CLI for authorized future experiments.
2. Guarded production smoke asserts raw document language for 18 representative EN/VI/DE HTTP pages (post-A05), with mismatch tests.
3. Guarded smoke checks exact independent canonical sitemap inventory of 138 URLs, well-formed XML, and regression fixtures rejecting substitutions/duplicates.
4. Guarded smoke counts allowed browser HTTP 4xx/5xx as failure, not just transport exceptions, mutations/redirects or page errors; sanitized diagnostics only. No additional production permission or backend upload.
5. Root route regression: avoid locale rewrite of exact /opengraph-image in proxy; verify actual PNG bytes and 1200×630 dimensions, favicon content and localized unknown route 404 under German Accept-Language. Existing 138 route suite/health checks retained.

No live operator smoke, production performance run, authorized backend, physical device/AT or GSC export was available in this session. A02 remains owner-deferred, A03/A06 BLOCKED and P4-A06 CONDITIONAL. New batch pending actual CI; no test pass or live endpoint claim from code inspection alone. No dependencies or deploy workflow changed, no direct main push. Revert the focused commit if needed.


## 12. Post-#53 evidence and final operator-probe hardening

Owner merged #53, baseline main `fb89ee81786798d68ea7d729ce6e6e9d1706dda6`. [CI 47627750933](https://github.com/ClarkLusm/image-tools/actions/runs/47627750933): inspected job 146013005809, 177 unit tests (32 files), 480 E2E passed. [Deployment 47633329284](https://github.com/ClarkLusm/image-tools/actions/runs/47633329284): build-release 177 unit and packaged exact SHA health PASS; previous release, candidate and final candidate health PASS; release 78-1-fb89ee81786798d68ea7d729ce6e6e9d1706dda6 live at 09:30:42 UTC on 2026-12-06. Not independent public smoke.

Downloaded actual #53 performance artifact 15979076100: 30/30 PASS, measured synthetic commit a4b890173ba4aad4b600415081b04c8f9634bd3b, 2026-12-06T08:33:47.109Z. Matched recorded Node 22.23.5, Chromium 159.0.8154.6, Linux, profiles, cache and settle vs #52 after-1. Recomputed medians: JS transfer identical across all ten route/profile groups; desktop home 222338, compress 315334, resize 290061, crop/upscale 302028 bytes; mobile home 216860, compress 215745, resize 259575, crop 261602, upscale 214022. Mobile home LCP 648→644ms, observed blocking 85→51ms; resize upload ready 126.73→102.07ms, processing 579.89→539.73ms. No metric crossed existing review margins against #52 after-1 in this cross-runner screening. No causal improvement claim. #53 metadata route regression and smoke tests passed in CI, not live public verification.

Five follow-ups chosen under the existing P3 acceptance scope, not a new P5:
1. Align both image proxy request guards: reject duplicate/missing/extra parameters and invalid widths/qualities, keep exact public asset allowlists; no wider network access.
2. Align smoke and production lab release health checks: exact JSON media type, no-store and noindex directives, exact SHA and body schema. Preserve localhost null SHA for local smoke.
3. Production lab resource failure accounting: allowed HTTP errors, redirects and transport failures count toward failed sample; no URL logging, intentional external/prefetch blocks excluded. No live run.
4. Extend existing opt-in smoke to 29 checks with direct public Open Graph/favicons, PNG IHDR and ICO directory validation; no other uploads or API requests. Loopback regression required.
5. Refresh the handoff current queue and acceptance record using verified #53 evidence. No automatic or indefinite expansion of audit work; next real acceptance work needs operator access/owner evidence, not additional synthetic passes.

No runtime, dependencies, deployment workflow or backend contracts changed. Full CI pending; no local pnpm/Playwright installed. A02 remains owner-deferred, A03/A06 BLOCKED, P4-A06 CONDITIONAL; no P5 authorized. No real production probe, device/AT, Search Console or backend test executed by this batch. Revert the single commit if necessary.
