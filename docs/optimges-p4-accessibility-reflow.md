# P4.QA.5 — Accessibility and responsive regression (A05)

Base d87425f5f3cba8edb0fc5668d759de788d6837b9; #32/#33 merged, final PR CI 47458939590 (122 unit/405 E2E clean) and 47457270134 (127 unit/408 E2E clean). Deploy 47467259295 succeeded, 127 unit and release 58-d87425f reported live. This is not independent production evidence.

## Focused changes
Batch inspector close restores focus to originating row control, or filter when original row is no longer mounted. Queue clear moves focus to close button before disabling Clear finished. Preview trigger announces native dialog. Queue heading can wrap. No changes to image processing, API, storage, routing, SEO, or deployment. Source-derived focus risks; not previously reproduced on real devices.

## Automated evidence to collect
5 tests per engine: workspace/queue reflow in EN/VI/DE × Light/Dark × 320/390/768/1280 CSS pixels, native modal bounds and Escape/focus return, workflow at 320 dark; actual 800x400 local preview with keyboard scroll contained in dialog, neutral checkerboard and dark surface; batch long filename at 320 with visible/filtered inspector focus return and terminal queue clear. Reduced-motion emulation used. Screenshots attached for inspection; not pixel baselines. Existing contrast, integrated workflow/export/privacy, worker stress and picker tests retained. Expected final merged base 127 unit, 411 E2E; plus 15 executions = 426 E2E (142/browser), 30 perf samples. Confirm actual counts from CI. No local full execution or rendered screenshot inspection yet. Width-based reflow is not actual browser zoom or mobile device emulation. Manual 200% zoom, actual touch/OS picker, screen reader, forced colors, real contrast of overlays/gradients, memory and raw performance comparison still open. No WCAG certification.

## Acceptance
A05 conditional pending clean CI and manual visual/a11y review. P0/P1/P3 and A06 independent production/rollback/backend gate remain open. Revert focused PR; no migration. Owner merge after green CI. Main auto-deploys.

## CI correction — run 47467630720

Job 145508266740 stopped at ESLint: 20 `react-hooks/refs` errors in batch-manager.tsx. Returning a DOM ref as part of the manager object caused render-time ref analysis to propagate to the manager's other properties. Replace exported DOM refs with manager-scoped React useId strings for the filter and row controls. Resolve elements in closeInspector's event handler only; retain row/filter focus behavior and existing E2E assertions. No ESLint suppression, retry escalation or test removal. CI on the new head pending; typecheck/build/E2E were skipped in the failed run.
