# Phase 3A — Compress / shared batch workspace

Phase 3 is split into reviewable PRs. This PR establishes the batch workspace pilot, not the complete tool migration.

- Shared ToolWorkspace, BatchFileRow, FileStatus, ProgressBar and ResultSummary.
- Compress retains automatic upload, 10 MB/file, 50 MB/upload, 20-file API chunks and current backend contracts.
- Results list owns previews; uploader stays mounted so mixed rejection messages survive selection.
- Quality is captured per request, presets indicate actual selected quality, controls are disabled during processing.
- Explicit retry of valid failed originals and recompress of results with changed quality. Replacements keep row order; invalid original formats/decodes cannot be retried. Aggregate retry >50 MB is rejected; individual retry remains available.
- Single successful result remains downloadable even when other files failed; ZIP contains successful files only. Size increase is shown rather than presented as savings.
- Responsive action bar and localized labels, accessible progress and icon controls.

Manual QA: confirm settings visibility on mobile, server error/partial success, retry, duplicate filenames in ZIP, cancellation/navigation, keyboard, sticky action placement and slow network. Browser tests use a mocked API; verify real server integration separately.

Deferred: Convert and Target Compress adoption, Image Editor (Resize/Crop/Social), Before/After (Remove Background/Upscale), full workflow cancellation and global state. No backend or dependency changes.
