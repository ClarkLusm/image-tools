# Optimges V2 — Phase 2: Shared UI and Uploader

Based on Phase 1 (PR #4). The existing feature/ui-ux-improvements-v1 is not modified.

## Implemented
- A real native select button, explicit drag/drop target, localized formats/size/count constraints and mobile compact layout. Removed the interaction-priming shell so the visible picker hydrates directly; measure bundle and LCP before release.
- Clipboard file paste while focus is inside the uploader, using the same MIME/extension, file count, per-file and aggregate size policies. No global paste interception, URL import or clipboard permission request.
- Valid replacement updates preview and parent callback together. Cancelled/rejected replacement preserves existing selection. Blob URLs are revoked on selection change/unmount. Interactive crop previews disable dropzone drag handling after selection; picker remains available.
- Shared ToolFeedback (error, info, success, processing) and in-flow ToolActionBar with mobile sticky positioning and safe-area padding. Resize result is the first action-bar adoption, not a universal fixed footer. Resize also guards stale decode results and surfaces image decode failure.
- Processing location labels explicitly supplied by known tools: worker tools local; Compress, Target Compress, Upscale and SVG conversion server. Labels describe processing location only; no claim about backend retention.
- Existing callback signatures, preview customization, route, worker, API and translation contracts retained. Legacy automatic uploader modes continue triggering their tool callbacks.

## Verification
- Unit tests: MIME/extension matching, mixed rejection, size/count constraints and unlimited count.
- Playwright: actual keyboard/click picker, rejected and valid replacement, clipboard, mobile width, resize download, localized labels. Existing conversion and smoke tests remain.
- Manual QA still required: real mobile file picker and clipboard, drag/drop batch, crop gestures, screen-reader announcements, settings-trigger interactions, mixed batch errors, download bar and performance. No WCAG or bundle performance claim until verified.

## Deferred
Per-tool workspace migration, universal sticky action placement, retry/recompression controls, actual processing progress and global workflow state belong to Phase 3. Mixed rejection messages can be lost when an auto-processing tool remounts the uploader immediately; consolidate batch errors in the tool-owned file state in Phase 3. The clipboard helper validates file type metadata, not image contents; existing tools remain responsible for decode and backend validation.
