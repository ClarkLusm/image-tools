# Owner-selected frontend follow-up — 2026-12-06

Base main `2a782b8cd2bbd5472831ae90274fc7b395882131`, #54 merged; CI 47633775667 success. Owner explicitly selected FE01, FE04, FE06, FE07, FE08, FE10; FE02, FE03, FE05, FE09 dropped. No additional product scope.

| Task | State |
| --- | --- |
| FE01 | Candidate: result preview next to original in existing batch inspector, one output object URL only while open, revoked on close/replacement/unmount, dimensions and decode-failure fallback. Existing source preview and actions unchanged. |
| FE04 | Candidate: explicit local JPG/PNG/WebP re-encode of successful editor result, actual MIME validation, white JPG background, 92% lossy quality, max 16 Mi pixels/8192 per side. Successful output appended to existing bounded history; failed conversion retains prior result. Existing filename policy applies, new result resets name draft. No backend processing or worker protocol change. |
| FE06 | Candidate: opt-in touch gesture mode on shared preview, two-pointer scale, single-finger pan, existing 25–400% bounds, disabled for unequal-size split. Browser/page zoom outside the surface and default native scroll preserved. Real touch device QA remains required; geometry unit tests are not hardware proof. |
| FE07 | Implemented candidate in final batch below; CI pending. |
| FE08 | Implemented candidate in final batch below; CI pending. |
| FE10 | Candidate: physical expiry cleanup on mount, focus, visible transition and hourly visible tick. Only workspace history has timestamps (30 days), not recent/favorite paths. No writes for absent/unchanged storage; never touch theme or preset keys; denied cleanup stops tracking in current tab and surfaces existing privacy-removal-failed warning. No cleanup while site is closed. |

Single combined commit for four related but independent candidates; full build/browser CI pending. No runtime dependencies, API contracts, worker algorithms, SEO or deploy workflow changes. EN/VI/DE labels; review mobile, keyboard, zoom and download actual bytes. Local full checkout/pnpm unavailable. FE07 and FE08 are addressed in the final batch below. P3 external acceptance remains blocked/deferred as in current audit. Revert commit if necessary.


## Final selected batch

#55 merged at `c574ef5d1e3415d27095b2fd0f12f6df1b510c25`, CI 47642439813 success (185 unit tests, 483 E2E; actual job log inspected). FE07 and FE08 candidates:

- FE07: independent bounded 40-state setting history (resize dimensions/lock, crop aspect/selection, social presets/crop/optimization, background thresholds, upscale factor/model). Coalesce crop gestures and input edits, branch after undo, reset on source replacement/reset. Separate preview zoom history, coalesced pinch, reset on preview key or comparison mode change. Existing successful-output timeline remains independent; settings undo never changes exported bytes or submits another job. No new image buffers or persistence, no interception of text undo. Crop selection history restores percent coordinates; preview zoom history does not restore scroll/pan position. Metadata removal has no editable parameters. EN/VI/DE.
- FE08: variable-height row virtualization for lists exceeding 12 images (including compact compression, generic conversion and target compression). ResizeObserver measurements (bounded cache), overscan, focused-row retention, semantic list positions, explicit show-all fallback for sequential keyboard/assistive navigation. Existing filter/sort/selection/inspector/ZIP processing uses full underlying state; row mount/unmount owns no blob URLs. Small lists unchanged; no new dependencies. Offscreen heights estimated until measured; scrollbar may adjust as measurements arrive.
- Regression tests: atomic settings/branching/bounds, resize/crop/zoom browser controls, measured window and focus retention geometry, appended converter list and full-list selection. Require full CI, mobile/device and AT review; no local test runner or real-device proof. No further selected coding task beyond these six; excluded FE02/03/05/09 stay dropped. Existing external release gates unchanged.


## Owner UI cleanup after #56

Remove the tool-header Add to favorites / Remove from favorites controls globally (EN/VI/DE), including the now-unused client component and its imports. Retain existing saved favorites and their removal/clear actions in Personal Workspace; no automatic deletion of user data. Replace obsolete empty-state instructions with "No favorite tools saved." Keep activity, privacy, presets and theme unchanged. Update existing E2E tests to assert header button absence and legacy favorites compatibility; retain cross-tab and privacy coverage. No new feature scope. CI pending.


## Remove Background UX refresh — RB01–RB08

Owner requested implementing the UX review. Baseline main `88494f11fb93f6b6c3ac55009caf11cf2880528a` (#57 merged).
- RB01/RB02: upload-only empty state, existing accessible picker/validation and local-processing notice; auto process after successful decode with defaults 44/18; indeterminate progress; explicit retry on failure.
- RB03/RB07: dedicated responsive workspace, download/result summary first in sidebar (immediately after preview on narrow layouts), collapsed Refine edges, Download settings and Output history; compact optional zoom controls. Other shared-tool callers retain existing defaults. No sticky overlay or simulated percentage.
- RB04: 350 ms debounce for settings changes, wait until slider pointer gesture finishes, one attempt per current source/settings identity unless explicitly retried; existing editor session serializes jobs and preserves prior result on failure. Disable download/format conversion/history navigation while a refinement is queued/running. Changing output history alone never reprocesses. Keep comparison mode/split/preview backdrop across refinements, reset on source replacement. New uploads reset defaults. No algorithm/worker/API changes.
- RB05: checkerboard/white/black/gray display-only background; exported bytes are not modified by preview choice.
- RB06: CTA uses actual MIME (PNG/JPG/WebP); existing true conversion and sanitized naming/history retained; warn JPG fills white. PNG remains the automatic output.
- RB08: shorten user-facing guide, clarify color-based border-connected removal and limitations, retain routes/metadata, FAQ/HowTo and related-tool links. EN/VI/DE copy. No P5 or new model/dependencies.
- Updated existing comparison, URL-lifecycle and advanced-preview regressions; added pure auto-request/MIME tests. Browser CI and real-device review pending; no full local build or live production interaction. Full-resolution reprocessing uses existing worker/memory limits; not an instant downscaled preview or AI segmentation. Auto preview runs after setting undo/redo in this page only, output-version navigation is independent. User may download the explicitly labelled previous result after a failed refinement. No new deploy workflow.
