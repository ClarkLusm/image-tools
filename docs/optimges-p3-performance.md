# P3.5 — Performance evidence and production lab

Base bc83c69da1cde5afb3917a395fa453ce38dc4172. #36 CI 47488452130 passed 139 unit/429 E2E; #38 CI 47493993718 passed 136 unit/429 E2E; both open. #37 CI 47493618109 failed all three engines at browser resize navigation (redirect blocked after locale HTTP checks); prior metadata, aliases, sitemap and robots checks passed. Not resolved by this PR. No deploy/route/API/UI changes.

## Actual evidence: before and after initial P4
Downloaded and inspected both CI ZIP reports, raw samples and summaries. Source [#21 run 47323320625](https://github.com/ClarkLusm/image-tools/actions/runs/47323320625), artifact 15835262111, measured commit 6e6d98afc4fb53c7c7814f4793f37e434f1f1d5e (synthetic PR merge, 2026-12-04T11:18:44Z); [#38 run 47493993718](https://github.com/ClarkLusm/image-tools/actions/runs/47493993718), artifact 15921599428, measured commit 3637ab67d9a8300b7b873d70074ec1d86c8aa4ae (synthetic PR merge, 2026-12-05T07:34:22Z). Both 30/30 PASS, Node v22.23.5, Linux, Chromium 159.0.8154.6, identical reported profiles/settle/cache. Different GitHub runners, hardware/load not attested. Compare local lab only, not field or causal P4 proof.

| Mobile emulated median | #21 | #38 | Change |
|---|---:|---:|---:|
| Homepage LCP ms | 796 | 652 | -18.1% |
| Compress LCP ms | 800 | 652 | -18.5% |
| Resize LCP ms | 788 | 664 | -15.7% |
| Crop LCP ms | 780 | 660 | -15.4% |
| Upscale LCP ms | 804 | 652 | -18.9% |
| Homepage CLS | .23855 | 0 | improved |
| Homepage observed blocking ms | 38 | 68 | +30 ms |
| Resize upload ready ms | 94.61 | 126.96 | +34.2% |
| Resize processing ms | 496.80 | 645.39 | +29.9% |
| Resize live blob URLs after reset | 1 | 1 | unchanged |

Desktop JS transfer bytes: home 253081→284230 (+12.3%), compress 282131→318349 (+12.8%), resize 254649→293062 (+15.1%), crop/upscale 267175→306319 (+14.7%). Mobile observed blocking rises on all five routes (38–47→68–80 ms); mobile resize/upload, JS transfer and blocking time warrant investigation. Desktop LCP 132–140 ms vs 136–144 ms prior. Independent recomputation from raw artifact rows using the proposed margins flagged 11 metric/route/profile pairs: five desktop JS transfers, four mobile blocking-time pairs (home, compress, resize, upscale), and mobile resize upload/processing. All applicable common metrics present. This is REVIEW evidence, not a controlled regression attribution. Do not infer heap or actual hydration duration from blob/interaction/long-task metrics. No visual or feature removals based on this screening. Next isolate shared client bundle/queue/theme/workspace cost and decoding path using controlled repeated same-host measurements, before a focused optimization PR.

## Reproducible comparison
Download both performance-baseline artifacts before retention expires, extract separate performance-report.json files, then:
```bash
node scripts/compare-performance.mjs before/performance-report.json after/performance-report.json
```
Requires complete raw 30-sample localhost schema 1 reports, matching profiles, browser, Node, platform, cache/settle. Recomputes medians, blocks duplicates/missing/nonfinite data or incompatible reports. REVIEW when increase meets max(relative, absolute) margin: LCP 20%/250ms, CLS .05, JS transfer 10%/20KiB, blocking 25%/25ms, resize 25%/100ms, upload 25%/25ms; other metrics in code. Nonzero for REVIEW or BLOCKED; advisory screen, not wired as PR hard gate and not field targets. Compare repeated same-host runs before attributing causality.

## Production lab (operator-approved; no backend jobs)
```bash
pnpm exec playwright install chromium
OPTIMGES_PRODUCTION_PERF=yes OPTIMGES_EXPECTED_SHA="<full deployed commit SHA>" node scripts/production-performance.mjs
```
Exact https://optimges.com only; initial/final exact health SHA, 5 routes × 2 profiles × 3 sequential fresh contexts, existing network/CPU emulation and 1500ms settle, stop on failure. Page-target CDP Fetch guard blocks external, unexpected, mutating and prefetch requests at request stage including redirects; native browser network timing, not route.fetch proxy. Service workers disabled, no upload/resize processing on live site, only homepage local search; no expected workers. Guard is not a general sandbox for arbitrary browser/worker traffic; use trusted site only. Third parties and prefetch intentionally blocked; results not directly comparable to historical localhost or normal user traffic. Production schema 2 report is separate and refused by local comparator. Counts and raw samples include LCP/FCP/TTFB/CLS, observed blocking, JS transfer/encoded/decoded bytes, search timing, observed Event Timing max/count (not INP), coarse Chromium JS heap snapshots (not peak RAM). Missing measurements explicit, no raw URLs or tokens. Report ignored by git. No automatic production execution; no Lighthouse or field data access. No claim of live performance PASS. Field p75 targets LCP <=2.5s, INP <=200ms, CLS <=0.1; need owner-authorized CrUX/RUM/Search Console and actual mobile/desktop evidence. Lab is not equivalent to Lighthouse or field data.

## CI and acceptance
6 new unit tests, no change to existing default lab methodology except exporting helpers. Expected 135 unit/429 E2E independently; combined #36–#38 plus this PR 156 unit/432 E2E. New CI pending. Production run, same-host replication, Lighthouse/field data, peak RAM/device and optimization verification remain open. No new dependencies, secrets, workflows or runtime changes. P3.6 device/Search Console next, P4-A06 remains conditional. Revert QA-only PR; owner merges and main auto-deploys.


## Final audit update

Final #37 local lab artifact 15935074874 (run 47526407629, synthetic merge b3126c5de3dd7d446df6db3ef712fd4e2a0cba88, 2026-12-05T13:52:36.841Z): 30/30 PASS, same reported environment/profiles as prior reports. Pre-P4 comparison flags 12 pairs, vs #38 6 pairs. Desktop JS transfer unchanged vs #38 and remains +12–15% vs #21; mobile blocking median home 38→68→98ms; upload 94.609→126.960→159.523ms; resize 496.803→645.386→534.928ms (latest within proposed margin vs #21). This supports investigating common bundle/main-thread work and upload readiness; timing differences across runners are not causal. The guard in production-performance also lacked the exact versioned favicon exception that #37 traces confirmed. Audit PR aligns this exception and HTTP protocol boundary, adds shared regression cases; it does not run the production lab or change runtime code. See [P3 final integration audit](optimges-p3-final-integration-audit.md).


## Post-#53 production lab failure accounting

The opt-in production lab now counts HTTP 4xx/5xx, non-304 redirects and transport failures of allowed page requests as sample failures. Intentional blocked external/prefetch traffic is excluded from these counters; existing unexpected/mutation, guard, worker and runtime-error rules remain. Only aggregate counts are emitted, no raw URLs. This is page-target observation during the sample, not proof of worker/network isolation. Shared health/image proxy checks are aligned with smoke. Local lab methodology, comparison budgets and production opt-in remain unchanged; no production lab was executed.
