# P2.2 — Metadata removal regression

Date: 2026-12-04. Base: `efe2598b4ead00e538535f60d3849853f36ddc9f` (PR #17 merged). PR #18 remained open at branch creation; this workstream does not depend on its code. Owner explicitly requested P2.2. P0 and residual P1 gates remain open.

## Fixtures and evidence

Two deterministic synthetic 16×8 RGB images generated with Pillow: JPEG (851 bytes), lossless WebP (512 bytes). EXIF orientation=1, ImageDescription and Artist markers, GPS IFD with latitude/longitude reference N/E and three zero rationals each; WebP also contains XMP with a synthetic description. Coordinates 0°, 0° are dummy values, not a real user's location. Independent Pillow read-back confirmed both image dimensions, description and parsed GPS tags/coordinates; WebP also contained EXIF and XMP. The fixed bytes are embedded in e2e/fixtures/metadata-images.ts; no runtime or test dependency added.

## Regression

Two Playwright tests per engine: validate actual source container, EXIF GPS IFD, markers and WebP feature flags/XMP; run the current real local worker through the UI; read the downloaded bytes; verify extension and signature/container, no retained GPS IFD or source markers, decode to original dimensions and compare central pixel with tolerance for lossy encoding; block and assert no image-tools API requests; reset to uploader. Existing PNG tEXt and corrupt/recovery tests unchanged.

WebP output may be PNG when the browser's canvas encoder does not support WebP. The test records actual output MIME and explicit fallback annotation; PNG fallback is not evidence of successful WebP encoding. Existing outputExtension derives filename from actual Blob MIME. JPEG must remain JPEG. Browser encoders can generate new benign metadata (e.g. resolution, color profile, JFIF); tests target original EXIF/GPS and representative XMP markers, not the absence of every possible metadata field.

## Limitations / acceptance

No forensic sanitization guarantee: no exhaustive IPTC, ICC, maker-note, thumbnail, all EXIF fields, steganography, orientation variants, animated WebP, malformed containers, embedded payloads or visible personal information coverage. Re-encoding may alter quality, color, size, and format. Source fixtures are small synthetic images, not representative of all cameras or devices. No claim of pixel-perfect equivalence. JPEG scan metadata beyond first SOS is not exhaustively parsed; targeted tests do not replace specialist validation.

New CI pending: expected 70 unit tests and 255 E2E (85 per engine) on current main baseline; 30 performance samples. After PR #18 integration count changes. Inspect attachment for actual output format on each engine; report fallback separately. No production/runtime/UI/API/worker changes, route changes, dependency or migration. Revert this QA-only PR to roll back. Owner approval before merge (main deploys production). P2.3 memory and blob lifecycle is next.

## CI follow-up: Firefox WebP download

[Run 47311030702](https://github.com/ClarkLusm/image-tools/actions/runs/47311030702): 70 unit and 254/255 E2E passed. JPEG on all three engines and WebP on Chromium/WebKit passed. Firefox WebP reached output preview but no Playwright download event arrived within 30 seconds, including retry. The log does not establish whether the application's anchor was activated or the browser chose internal handling. Firefox supports internal WebP viewing (Mozilla bugs 1662792 and 1670651), so CI now explicitly selects save-to-disk handling for WebP in the Firefox test profile. This changes automation preferences only, not application behavior or user settings. The test still requires an actual download event, on-disk file, expected filename, source metadata removal and decoded output verification. It additionally verifies downloaded bytes equal the real preview blob, captures the actual MIME, byte count and observed download anchor click (no URL or image content in diagnostics), and uses a bounded event wait so diagnostic attachment can be collected on failure. No mock, fallback to preview-only success, test skip or timeout increase. New CI required to confirm the hypothesis. Native Firefox default-profile/manual download behavior remains unverified; if still failing, inspect diagnostics before changing runtime. Performance collection was skipped due to E2E failure.
