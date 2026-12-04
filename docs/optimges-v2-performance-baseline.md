# P1 — Performance baseline and optimization

Base: `b9b5d0b0dfaedcb8039095b441fcf54ba70017de` (PR #15 merged). Date: 2026-12-04. P0 and live backend validation remain open. PR #15 CI run [47294536146](https://github.com/ClarkLusm/image-tools/actions/runs/47294536146) passed 61 unit tests and 228 E2E tests; those are functional results, not performance data.

## Measure before optimizing

This PR adds measurement instrumentation and a repeatable lab profile. No runtime optimization or performance improvement is claimed. Field p75 data, Lighthouse scores and before/after measurements are currently unavailable. CI runs the new lab after functional tests and publishes `performance-report.json` as an artifact. The first report is the baseline for follow-up changes, not a production benchmark.

| Metric | Field p75 target | Field result |
| --- | --- | --- |
| LCP | <= 2500 ms | unavailable |
| INP | <= 200 ms | unavailable |
| CLS | <= 0.1 | unavailable |

### Local lab protocol

Node 22 / Playwright Chromium from the existing lockfile. Build with the local public configuration:

~~~sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_SITE_URL=http://localhost:3100 NEXT_PUBLIC_IMAGE_TOOLS_API_URL=http://localhost:3000/v1 pnpm build
pnpm exec playwright install chromium
pnpm perf:lab
~~~

Port 3100 must be free; the command copies public and static assets into the generated standalone build, starts its standalone server on localhost:3100 and stops it. No API service is needed. The browser permits only GET/HEAD on the dedicated loopback origin, blocks service workers and all external browser requests (including analytics and backend jobs), uses synthetic 320x160 PNG, and never visits production. Use a local build with no live API/analytics configuration. CI does not upload raw traces or image data for this lab. Startup and sample diagnostics contain stage, HTTP status, attempt count and allowlisted error categories; raw server output and response bodies are not persisted.

- Five routes: home, compress, resize, crop, upscale. Three cold-context samples per route and profile, 30 total, sequential.
- Desktop: 1440x900, DPR 1, CPU 1x, 20 Mbps down / 10 Mbps up, 20 ms CDP latency.
- Mobile-emulated: 390x844, DPR 2, touch/mobile viewport, CPU 4x slowdown, 1.6 Mbps down / 750 kbps up, 150 ms CDP latency. Not a real device.
- Cache disabled, wait for load and visible heading then 1500 ms observation window. Record Chromium version, commit, date, profile, sample-level metrics and median (not p75).
- Initial LCP, FCP, TTFB, CLS (largest observed session window), document/JS/font transfer bytes and count, observed long-task blocking time. Null means unavailable. Resource transfer bytes are not full bundle analysis or parsed/uncompressed sizes; disabled cache and external blocking affect results.
- After initial capture, measure homepage search to matching results and local resize upload-ready and processing-to-preview wall time (automation overhead included). These are sampled interactions, **not INP**. Track worker creation and live object URL counts on resize/reset (not heap memory). Do not compare different hardware, browser builds or profiles as though identical.
- No speed threshold fails CI; incomplete samples fail collection and must be reviewed. Missing metric values are not converted to zero. Review report availability and variability before making claims.

## Source audit / follow-up hypotheses

| Area | Current evidence | Next action |
| --- | --- | --- |
| Font | next/font Inter, latin subset; no runtime Google font request implied by source | Inspect actual font resources, locale glyph coverage/fallback and layout shift before changing subsets. |
| Hydration/analytics | Root client analytics uses pathname/search params in Suspense; script afterInteractive, localhost excluded | Measure production third-party cost and client hydration separately; local blocked analytics cannot quantify it. |
| Bundle | JSZip is imported dynamically at download; ReactCrop is dynamic; worker initialized lazily | Compare actual JS resources and inspect Next build manifest/chunks; avoid eager imports. |
| Blob lifetime | Uploader revokes previews on replacement/unmount; editor revokes source/result; loadImage revokes decode URL | Measure reset lifecycle and heap on repeated cycles; download URL intentionally has 60-second grace; do not shorten without download compatibility tests. |
| Worker | Singleton decodes bitmap before transferring; worker reused | Measure decode/processing and memory first. Investigate worker failure cleanup separately if reproduced. |
| Image previews | Local blob previews preserve source pixels; crop/resize worker paths remain | Measure large-image interaction and memory with an approved local fixture; no large-load production testing. |

## Remaining evidence and acceptance

- Run actual Lighthouse using an owner-approved installed CLI/version and same browser/profile on the same local build (home, compress, resize, crop, upscale). Record exact version, flags, throttle method, date, three runs and scores/metrics; use JSON reports. Example with the local server already running: `lighthouse http://localhost:3100/ --output=json --output-path=./home-mobile.json --chrome-flags="--headless"`; desktop use `--preset=desktop`. Default Lighthouse throttling differs from the Playwright profile: compare like with like only. No Lighthouse installation or execution is included here; do not label the lab metrics as Lighthouse scores.
- Production field data: authorized CrUX/RUM/Search Console or analytics access, mobile/desktop, time window and URL/origin scope. No private credentials or analytics identifiers in reports. If unavailable, record explicitly.
- Production lab: only with an approved browser/network environment; distinguish external resources and cache conditions. No backend jobs or load tests.
- After baseline, isolate one optimization at a time and rerun same profile before/after. Keep functionality, SEO content, routes, locales and existing E2E. No WCAG or field CWV pass claim.
- Manual repeated large image/heap snapshots, actual mobile devices, real INP and hydration profiling remain open.

No application runtime, dependency, API/worker/SEO/i18n or production deployment configuration change. CI adds local lab only. Revert this PR if needed; no migration. Main merge triggers deployment; owner approval required.

## CI startup failure follow-up

[Run 47297489851](https://github.com/ClarkLusm/image-tools/actions/runs/47297489851), job 144920520281: 64/64 unit and 228/228 E2E passed; perf:lab exited 1 after about 31 seconds without any sample lines. This is consistent with the old readiness loop timing out, but swallowed exceptions and discarded server output prevent proving the exact original cause. E2E logs also warned that next start is not the supported launcher for output: standalone. The lab now uses the generated standalone server with required static/public assets, explicit loopback HOSTNAME and PORT, a bounded 60-second startup deadline, explicit English readiness request, and stage-level sanitized diagnostics. The 30 samples, profiles and failure criteria are unchanged. New CI is required to confirm collection; no performance improvement claimed.

## Second CI startup failure (HTTP 307)

[Run 47300180764](https://github.com/ClarkLusm/image-tools/actions/runs/47300180764), job 144929477089: 65 unit tests and the E2E step succeeded; standalone emitted its Ready marker, but readiness received HTTP 307 repeatedly (119 attempts before timeout). No performance samples were collected. The previous lab used 127.0.0.1 while the successful E2E suite and CI build public site URL used localhost. The redirect destination was not logged, so the exact cause of the redirect is not proven. Align the lab origin, binding and readiness with localhost, keep English request headers, manually follow at most four same-origin redirects, reject loops/external locations/incorrect final paths, and require final HTTP 200. Preflight all five canonical routes before sampling. Each browser sample also checks final local origin and path. Do not treat 307 as success, extend the startup deadline or bypass collection. Two added unit tests cover readiness and redirect safety. New CI is required to confirm the fix. All 30 measurements and profiles remain required.
