# Phase 3D — Before / After workspace

Base: Phase 3C merged into main.

- Shared ImageComparisonWorkspace reuses ToolWorkspace, Uploader, Card, ToolActionBar, and the editor session. It keeps the same source and last successful result while settings are changed or another attempt runs. Failed reprocessing leaves the previous export available, with its applied settings and filename.
- ComparisonCanvas has Original / Compare / Result modes, a 44px native range control below the canvas for mouse, touch and keyboard, localized labels, and separate clipped checkerboard layers so transparent pixels cannot reveal the wrong source underneath. Both images use the same contain-fit frame. The slider resets for a new successful result. This is a fitted comparison, not a 1:1 pixel inspection/zoom tool. The home marketing slider is unchanged.
- Remove Background remains the existing local color-based worker (threshold 8–120, softness 0–60, defaults 44/18); no AI claim or algorithm change. PNG output is decoded for actual dimensions, and the source can be processed again.
- Upscale retains 2/4/8 factors, standard/face-enhance modes, 10 MB per file, existing submission/polling/SSE/artifact APIs. Requested dimensions are estimates; displayed result dimensions are decoded from actual output. Filename uses applied scale and actual blob MIME extension. Real server progress, submitting and preparing-result states remain distinct.
- Editor session now supplies AbortSignal to its callback; existing callers remain compatible. Unmount aborts waiting and ignores late results. Existing submission/download/worker operations themselves are not cancellable; no remote cancellation endpoint introduced.
- Existing routes, SEO metadata, API contracts, worker algorithms and dependencies unchanged. Settings persist across replacement; Process Another resets defaults.

Verification: E2E uses real local background removal on a synthetic image and checks alpha pixels, dimensions, native slider keyboard/modes, mobile overflow, settings reprocessing and no API calls. Mocked upscale test checks payload, actual vs estimated dimensions, preserving a previous result on failure and retry/download. CI and manual QA (touch, screen reader, SSE/live API, large images, transparent WebP/PNG, wide/tall images) required. No local build/browser run performed.
