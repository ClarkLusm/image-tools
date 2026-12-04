# P2 — Legacy converter audit and cleanup

Date: 2026-12-04. Baseline: `efe2598b4ead00e538535f60d3849853f36ddc9f` (PR #17 merged). PR #17 [CI 47306936952](https://github.com/ClarkLusm/image-tools/actions/runs/47306936952), job 144952245799, passed 70 unit tests and 249 E2E tests; performance step passed and artifact exists. Owner requested proceeding to the next task. P0 and residual P1 manual/live gates remain open; this isolated cleanup does not waive them.

## Audit evidence

The handoff P2 first item and Phase 3B document identify three old route-specific clients. The complete recursive main tree was not truncated. GitHub default-branch code search (top 50) for each of `convert-to-jpg-client`, `convert-to-png-client`, `convert-to-webp-client` returned the handoff document only; searches for `ConvertToJpgClient`, `ConvertToPngClient`, `ConvertToWebpClient` returned their definitions only. Search is indexed, not an exhaustive local git grep; no source consumer was found. Current generic JPG/PNG/WebP pages import FormatConvertLandingPage, which imports FormatConvertClient with autoProcessOnSelect. Representative nested format pages import FormatConvertClient directly. PR #17 CI verifies canonical routes for all three locales and the temporary png-to-jpg redirect. The old modules use single-file state, old controls and direct worker calls; they are not Next route entrypoints.

## Change

Delete only the three unreferenced client modules. Keep all page.tsx files, shared FormatConvertClient, generic and nested routes, localized png-to-jpg alias, worker algorithms and dependencies. No production or UI changes intended; no public route removed. No branch cleanup or V1 branch merge.

Add four E2E cases per engine: all twelve JPG/PNG/WebP generic/nested routes plus alias in EN/VI/DE verify final path, locale, heading and shared multiple-file picker; generic PNG conversion verifies real JPEG input, PNG bytes, dimensions, local processing and clear. Existing JPEG batch ZIP and quality regression, 135-route SEO inventory and performance lab remain enabled. New CI pending; no claims about actual new test pass or WebP encoder output. Browser/device native picker and real backend acceptance still separate.

## Rollback and remaining tasks

Revert this focused PR to restore the unused modules. No migration. Main pushes trigger production deployment; owner approval required. Next P2 tasks: JPEG EXIF/GPS and WebP metadata regression, blob URL lifecycle/large-image memory, separately reviewed V1 branch audit. Do not merge stale branches wholesale or remove runtime dependencies as part of this cleanup.

## CI follow-up

[Run 47310158880](https://github.com/ClarkLusm/image-tools/actions/runs/47310158880): 70 unit tests and 258/261 E2E passed; Firefox failed three locale route cases only at the alias, receiving 304 instead of 200 after its canonical destination had already been visited. The new test disables browser HTTP cache using Playwright routing (all requests continue unchanged), separately verifies the real HTTP 307 and same-origin localized destination through APIRequestContext, and retains the browser's HTTP 200, final path, locale, heading and multiple picker assertions. No production caching/redirect change or test skip. New CI required; performance was skipped in the failed run.
