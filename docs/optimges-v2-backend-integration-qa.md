# P1 — Real backend integration and failure-mode QA

Baseline: 13c6c6bdd450a4111e93b27e7cf52c4ebe3fcc9e (PR #13 and #14 merged). Date: 2026-12-04.

## Status

Live service verification BLOCKED: owner-approved non-production API URL and access are not available. No live jobs submitted; no production requests, configuration changes or deployment. Existing mocked browser tests and the new offline helper tests do not prove real backend behavior.

Source reviewed: image-tools-api.ts, its unit tests, compress/target/SVG/upscale clients, existing E2E and handoff. Backend repository/service internals are not available in this frontend audit.

## Opt-in direct API contract smoke

Use a local/test backend with owner authorization, Node 22 and installed Chromium:

~~~sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
# Set an approved non-production base ending /v1 in your shell; do not commit it.
export OPTIMGES_QA_API_URL=http://localhost:3000/v1
export OPTIMGES_QA_ENV=non-production
export OPTIMGES_QA_ALLOW_JOBS=yes
pnpm test:backend:live
~~~

The example localhost URL is illustrative, not an identified staging endpoint. The command is excluded from normal PR CI and production deployment. The operator must verify the target and cost/quota before execution; the hostname guard cannot detect all production aliases or DNS routing. The known optimges.com domain and all subdomains are deliberately refused, including staging aliases there; use an approved isolated service via localhost or another authorized test origin. No credentials in URL, no redirects, no cross-origin artifacts. If the service uses a separate approved object store, stop and review instead of weakening the guard.

Sequential requests, at most 14 submissions, no load testing, synthetic PNG fixtures 64×64 and 512×512, bounded request/stream/poll/download times and 16 MiB artifact cap. Upscale 8× uses only a 64×64 source. A timeout does not cancel remote work: do not rerun blindly; inspect service state via authorized operator. No automatic retry of POST. The face-enhance fixture has no real face; tests mode acceptance/dimensions, not enhancement quality.

JSON stdout contains only fixed case names, status, elapsed time, numeric HTTP/status/progress, SSE counts, dimensions, byte sizes and known MIME values. No raw URL, job ID, token, body, server error, original image or trace. Save the output privately for review if needed. Failed cases omit raw exception details. For diagnosis use authorized service logs with secrets redacted. Never enable verbose HTTP debug logs or shell tracing. Browser is used only for synthetic PNG generation and raster decoding, not UI/network; SVG validation checks MIME and markup only, not vector quality or full XML validation.

## Case matrix

| Case | Harness | Live status |
| --- | --- | --- |
| Compress batch, duplicate original names, result index mapping, MIME/dimensions | Direct API | BLOCKED |
| Recompress changed quality | Direct API | BLOCKED |
| Target 100 KB with below/above-target source, measure actual bytes | Direct API; above target is best effort, not automatic failure | BLOCKED |
| SVG conversion and artifact | Direct API | BLOCKED |
| Upscale 2/4/8× standard and face-enhance | Direct API | BLOCKED |
| Authenticated status, bounded SSE + polling fallback | Direct API; no SSE event for completed job makes run non-green | BLOCKED |
| Corrupt SVG input rejection/terminal failure; valid retry | Direct API | BLOCKED |
| Mixed valid/corrupt compression | Direct API; whole-job rejection/failure is recorded and makes run non-green for partial-success acceptance | BLOCKED |
| Missing token on own job only | Direct API | BLOCKED |
| UI ZIP filenames, retries, progress, CORS, actual browser SSE, download, locales | Manual browser with real API | BLOCKED |
| Expired job, explicit cancellation/navigation, configured limits and slow response | Manual approved test environment with operator-controlled fixtures | BLOCKED |

## Manual frontend integration (no mocks)

Build frontend against the same approved API and local site URL, start locally. Use browser UI, small synthetic images and the existing test cases as a guide. Verify duplicate names are unique in ZIP, actual dimensions/MIME, partial success and retry only failed files, target best-effort text, changing quality and reprocessing, SVG download, all upscale factors/modes, job lifecycle and locale header, CORS and SSE reconnect/polling. Test navigation away and verify no stale result; aborting local wait is not remote cancellation. For expiry, server limits, large/slow response and terminal failure use operator-provided test fixtures or controlled test configuration; do not modify production or force outages. Record expected/actual, severity, time, browser versions, sanitized logs and screenshots with no job tokens or signed URLs.

## Acceptance and rollback

New offline helper tests are part of normal unit CI; live report must be run and inspected on an approved environment before declaring backend QA passed. P0 remains open. No new runtime dependency, API/worker change, UI, SEO, i18n or deployment workflow change. Revert QA-only PR if necessary; no migration. Main merge triggers deployment; owner approval required.


## P3.4 update

See [P3.4 real backend acceptance](optimges-p3-backend-integration.md). The same opt-in command now reports explicit PASS/FAIL/BLOCKED, stops further POSTs if a submission or job status is uncertain, verifies terminal SSE/poll agreement and raster signatures, and adds owned-job negative authorization probes and native browser CORS status checks. No approved live service has been identified; actual execution remains blocked.
