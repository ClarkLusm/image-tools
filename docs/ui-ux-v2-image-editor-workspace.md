# Phase 3C — Image Editor Workspace

Based on Phase 3B merged into main.

- Shared ImageEditorWorkspace uses ToolWorkspace, Uploader, Card, ToolActionBar and localized result preview/metadata. Keeps the uploader mounted during edit/export, supports edit-again without reselecting the source, and keeps source/result URLs separate.
- useEditorSession tracks decode, source, export, error, full-operation lock and URL cleanup. Stale decode or export results cannot replace a new session. Underlying worker operations are not cancellable; unmount discards results.
- Resize uses labeled numeric inputs, ratio lock, original-relative 25/50/75/100% shortcuts, positive integer validation, reset and output dimensions. The output preview is the actual exported blob, not a simulated live resize.
- Crop and Social Resize use one controlled percent crop canvas. Crop coordinates convert to natural image pixels (rounded/clamped edges) independent of the display size; ratio changes and reset center the crop. Existing crop presets and social dimensions remain unchanged.
- Social Resize retains crop-first, resize and optional Instagram JPEG optimization (0.88 then 0.82 above 1200 KB). Busy state spans all steps, output extension comes from the actual MIME type, optional optimization failure leaves resized output downloadable.
- Existing routes, SEO, worker algorithms and dependencies unchanged. Existing supported picker metadata retained. Real source decoding remains necessary; browser memory and canvas limits still apply.
- Result preview switches back to the original when Edit again is pressed; previous export is discarded. No undo history, zoom or advanced editing added. Keyboard crop behavior uses react-image-crop built-in controls; manual accessibility and touch QA still needed.

Verification: geometry unit tests, real browser resize/crop/Instagram export tests, existing uploader regression and smoke tests. Manual QA: drag/keyboard crop across breakpoint, portrait/large sources, mobile touch, invalid/corrupt input, Instagram optimization fallback, Facebook/TikTok/YouTube presets and cross-browser downloads. No local browser test performed by implementer.
