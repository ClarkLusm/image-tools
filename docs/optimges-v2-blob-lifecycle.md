# P2.3 — Object URL lifecycle and large-image QA

Date: 2026-12-04. Base: `45a717920126a393a86e1ff0c7adc1f1c3302408` (#18 and #19 merged). CI runs 47312618874 and 47312721552 concluded success. P0 and manual/live P1 gates remain open.

## Source audit

- Uploader owns its selected previews; selection change/unmount effect revokes them. Editor session owns source and result URLs and aborts/ignores late output; loadImage releases temporary decode URLs on load/error. Comparison shares editor session and replaces the result only on success.
- Converter and target batches own preview URLs in synchronous refs and release on remove, clear, replace or unmount. Auto converter appends, target replaces. Output blobs held in state are not object URLs until download.
- Compress formerly tracked only committed jobs in an effect, while async validation allocated URLs before creating a request controller. Navigation during validation could leave unowned URLs and continue to submit after unmount. This is a source-derived race, not a reproduced production incident. Fix: register URLs immediately in a per-component ownership set, revoke via idempotent release, abort validation on unmount, guard post-validation continuation and late API updates, and release all owned URLs on cleanup even before state commit. Preserve limits, quality, retries, API and UI.
- Download URLs intentionally retain 60 seconds to allow browser consumption. Not changed or counted as preview leaks; the added tests do not download. Remote jobs already submitted cannot be cancelled under current contract. Worker bitmap lifetime, heap, GC, large canvas limits and worker crash cleanup need separate profiling.

## Regression

Five cases per engine: repeated 2048×1024 editor select/replace/process/edit/reset, actual same-document unmount; comparison replacement/reset; conversion append/remove/clear/unmount; target batch replacement/removal/unmount without API; deterministic delayed compression decode then client navigation and release, assert no retained URLs or late API attempts. URL tracking wraps actual browser create/revoke without changing return values. Delayed decode is a test-only scheduling seam, not a mocked worker or API success. All API requests in cancellation and target cases blocked and counted. Diagnostic attachments contain counts and sum of encoded blob bytes only, not actual URLs, image content or heap memory.

The large fixture is synthetic and highly compressible: 2,097,152 pixels, approximately 8 MiB for one raw RGBA buffer, not a large encoded upload. No heap/peak RAM/GC guarantee or production performance claim. Actual mobile large/noisy photos, repeated download timers, compress retry after remote processing, worker crash/bitmap cleanup and real backend navigation require further evidence. Existing functional tests remain unchanged.

CI pending: expected 70 unit tests and 282 E2E (94 per engine) if both previous PR test additions are integrated; confirm actual log. Performance 30 samples. No runtime dependencies, worker algorithm, route, SEO, copy or deployment change. Revert PR to roll back; no migration. Main deploys production; owner approval required.

## CI typecheck follow-up

[Run 47314442392](https://github.com/ClarkLusm/image-tools/actions/runs/47314442392), job 144977744477: lint passed, TypeScript failed with TS2352 on three Window-to-ProbeWindow assertions (lines 10, 40, 198). Unit, build, E2E and performance steps did not run. Replace the casts with a test-module Window interface augmentation declaring the optional probe and explicit runtime checks for the installed probe and delayed decode gate. No any/unknown escape hatch, no weakened regression assertions, no production changes. New CI required to verify Typecheck and the full suite.
