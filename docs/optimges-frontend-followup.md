# Owner-selected frontend follow-up — 2026-12-06

Base main `2a782b8cd2bbd5472831ae90274fc7b395882131`, #54 merged; CI 47633775667 success. Owner explicitly selected FE01, FE04, FE06, FE07, FE08, FE10; FE02, FE03, FE05, FE09 dropped. No additional product scope.

| Task | State |
| --- | --- |
| FE01 | Candidate: result preview next to original in existing batch inspector, one output object URL only while open, revoked on close/replacement/unmount, dimensions and decode-failure fallback. Existing source preview and actions unchanged. |
| FE04 | Candidate: explicit local JPG/PNG/WebP re-encode of successful editor result, actual MIME validation, white JPG background, 92% lossy quality, max 16 Mi pixels/8192 per side. Successful output appended to existing bounded history; failed conversion retains prior result. Existing filename policy applies, new result resets name draft. No backend processing or worker protocol change. |
| FE06 | Candidate: opt-in touch gesture mode on shared preview, two-pointer scale, single-finger pan, existing 25–400% bounds, disabled for unequal-size split. Browser/page zoom outside the surface and default native scroll preserved. Real touch device QA remains required; geometry unit tests are not hardware proof. |
| FE07 | Pending: parameter/crop/zoom history design and regression; do not equate existing output history with completed setting history. |
| FE08 | Pending: true windowing/virtualization with variable row heights and focus-safe accessibility; do not substitute pagination or CSS visibility and claim completion. |
| FE10 | Candidate: physical expiry cleanup on mount, focus, visible transition and hourly visible tick. Only workspace history has timestamps (30 days), not recent/favorite paths. No writes for absent/unchanged storage; never touch theme or preset keys; denied cleanup stops tracking in current tab and surfaces existing privacy-removal-failed warning. No cleanup while site is closed. |

Single combined commit for four related but independent candidates; full build/browser CI pending. No runtime dependencies, API contracts, worker algorithms, SEO or deploy workflow changes. EN/VI/DE labels; review mobile, keyboard, zoom and download actual bytes. Local full checkout/pnpm unavailable. FE07 and FE08 remain explicitly queued. P3 external acceptance remains blocked/deferred as in current audit. Revert commit if necessary.
