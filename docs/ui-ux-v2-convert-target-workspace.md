# Phase 3B — Convert and Target Compress

Based on Phase 3A merged into main. All shared format-convert routes adopt ToolWorkspace, BatchFileRow, FileStatus, ProgressBar, ResultSummary and ToolActionBar. Existing generic/format-specific pages continue to use the same props and route metadata.

- Auto conversion appends new selections and begins processing immediately; manual conversion still waits for the explicit Convert action and replaces the selection. SVG remains server-side, other formats use the existing worker. JPEG transparency warning reflects existing white-fill behavior.
- One stable uploader preserves mixed selection errors. Per-file quality snapshot, explicit apply-new-quality action, retry by original ID, remove/clear, accessible statuses and single/ZIP download. Controls are locked while processing or building ZIP.
- Target compression retains explicit start, existing 10-file/per-file limit, targetSizeKb API parameter and best-effort behavior. Rows distinguish actual output at/below target from larger output, even if original was already under target. Retry failed subset by original ID; preserve completed outputs. Suggestions link to existing resize/crop/format routes.
- ZIP filename allocation avoids silent overwrite, including case-insensitive duplicate names and existing suffixes.
- Blob URLs created on selection, revoked on removal/replacement/unmount. SVG and target polling receive abort signal; server submission and artifact fetch remain non-cancellable under existing API contract.

Known limitations: applying new quality replaces previous output, including if the new conversion fails. Target selection replaces the previous batch (explicit hint); quality and target settings are not a guarantee of exact output. Old route-specific client files that are not used by shared FormatConvertClient are not migrated here. No new dependencies, changes to worker algorithms or backend contracts.

Verification: existing CI plus real client-side PNG→JPG batch ZIP/quality test, mocked target partial-success/retry test and ZIP unit test. Manual QA: mobile layout and real SVG/target server, cross-browser picker, retry failures, filenames and screen-reader announcements.
