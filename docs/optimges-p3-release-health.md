# P3.1 — Release identity & frontend health (P4-A06 prerequisite)

Base f24a48bdfcb468f3e1bc837952a68c2f7e4a9387, #34 merged. Actual CI 47468064071: 127 unit, 426 E2E all passed; performance step succeeded. A05 automated regression complete, manual device/accessibility/peak RAM and raw performance comparison still open.

## Contract
GET /api/health -> HTTP 200 JSON {service: "optimges-web", status: "ok", releaseSha: full lowercase 40-hex SHA or null for unidentified local build}. HEAD -> 200 empty. Cache-Control no-store; X-Robots-Tag noindex,nofollow. Existing locale middleware excludes api. Not listed in sitemap; no localized health route. Liveness only: never calls backend, no image/token/secret/env dump/hostname/path/time. Commit SHA deliberately public and not a secret. Next build config inlines one validated GITHUB_SHA, with GitHub production builds rejecting missing/invalid SHA. Runtime env and current symlink cannot redefine build identity. Does not prove readiness of the backend, all routes, or actual deployment.

## Verification
2 unit cases; 1 API E2E case per existing browser project; expected 129 unit / 429 E2E / 30 performance samples. Both PR CI and production build job package the normal artifact and run scripts/verify-release-health.mjs (extract archive to unique temp directory, loopback standalone, validate actual checkout SHA and strict response schema/headers, deliberately conflicting runtime SHA, HEAD, terminate and clean). No remote job or production network calls. Production packaging/verification gate runs before upload, not on live VPS. No new dependency or secrets/environment settings. No activation script, PM2, reverse proxy, retention or existing API/worker contracts changed. No actual CI result yet; not locally executed. Note Next build-time embedding must be verified by this archive test, not assumed.

## Next
P3.2 bounded post-activation health/SHA check and rollback to known-good previous release; address /tmp shared artifact selection, cancellation/race and release pruning in separately reviewed work. P3.3 independent public HTTP/local-only functional smoke after owner merge/deployment. Approved real backend smoke and P0/P1 device/a11y/performance gates remain outstanding. Revert focused PR to remove endpoint/check; no migration. Main auto-deploys; owner review and green CI before merge.
