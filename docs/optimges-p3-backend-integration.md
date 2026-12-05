# P3.4 — Real backend integration acceptance

Base bc83c69da1cde5afb3917a395fa453ce38dc4172 (#35 merged). #36 CI 47488452130 passed 139 unit/429 E2E, still open. #37 initial CI 47490517641 stopped at Playwright import.meta module loading; separate CLI/runner fix on #37, no production smoke result yet. P3.4 independent of both branches. Existing P1 direct API smoke remains the entry point; no API, worker, UI, SEO, deployment, dependency or secret changes.

## Changes
- Explicit non-production opt-in and known production-domain denylist unchanged; operator must confirm actual target, DNS, environment and authorization. No live API access or production POST. At most 14 sequential attempted POSTs (existing 13 planned). Ambiguous submission/monitoring failures latch submission ledger; no further POST or automatic retry until operator inspects server. A timeout is not remote cancellation.
- Verify exact terminal status agreement between SSE and authenticated polling, bounded JSON/response bytes, bounded polling deadline, output raster MIME signature and dimensions including recompress/target. Target size best-effort observation; mixed whole-request/job failure is FAIL. Completed job with no terminal SSE is BLOCKED even if polling succeeds.
- Check missing and wrong token on fresh owned job status/stream and owned job-scoped artifact with authenticated positive controls (no probing other jobs; extra signature parameters or non-job-scoped artifact require manual review). Native Chromium CORS status GET with x-job-token and EN/VI/DE x-locale from a synthetic loopback document origin. Require distinct browser/API origins. No real frontend navigation or browser POST. Local origin configurable via OPTIMGES_QA_BROWSER_ORIGIN, default http://localhost:3100. Browser does not prove actual application EventSource behavior or UI integration.
- Sanitized JSON includes case names, status, known reason, timing, counts, numeric HTTP evidence, MIME/dimensions and submission ledger; no raw job IDs, token, URL, response body, signed artifact or trace. Exit nonzero for FAIL or BLOCKED. No retry to force green.

## Operator run
Use owner-approved non-production service only:
```bash
pnpm exec playwright install chromium
export OPTIMGES_QA_ENV=non-production
export OPTIMGES_QA_ALLOW_JOBS=yes
export OPTIMGES_QA_API_URL=http://localhost:3000/v1
export OPTIMGES_QA_BROWSER_ORIGIN=http://localhost:3100
pnpm test:backend:live
```
Example local URL is not an identified running service. Confirm backend ready, quota, and CORS allowlisted origin first. Run once and inspect sanitized report, not repeated attempts after uncertainty. For real frontend integration, build frontend against same approved API and perform P1 manual matrix (duplicate filenames/ZIP, partial failure/retry, quality changes, target best-effort, SVG, upscale, navigation/SSE fallback, queue). Controlled expired job/slow responses/limits and real face-enhancement quality require backend operator fixtures and authorization. No production job permission assumed.

## Verification
7 new offline unit/regression cases, including a real local HTTP SSE stream (synthetic server only), ledger, report status, byte signatures, local-origin guard and bounded response. Expected 136 unit / 429 E2E independently; with #36/#37 150 unit / 432 E2E, 30 performance samples. CI pending; actual live service, real frontend integration, expiry/limits and backend runtime logs remain BLOCKED. Do not claim P3.4 acceptance or A06 completed. No migration; revert QA-only PR. Owner review before merge.
