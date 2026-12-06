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
