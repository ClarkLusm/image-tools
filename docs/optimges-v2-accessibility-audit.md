# P1 — Accessibility audit and initial remediation

Date: 2026-12-04. Base: `14dba36510d451d161398d21a84a0e23a55b722c`. Owner requested P1 before P0 closure; no P0 waiver. PR #13 cross-browser is green (210/210 on run 47266938053) but was still unmerged when this branch was created. This branch uses current main and its Chromium-only CI; retest against all three engines after integration, without silently excluding failures.

## Findings (source audit, not manual AT certification)

| ID | Severity (proposed) | Reproduction / actual | Expected / change |
| --- | --- | --- | --- |
| A11Y-01 | Medium | Repeated navigation in locale layout precedes every page; no keyboard bypass link. Tab from document start must traverse header controls. | Localized skip link first in DOM; native fragment focus to the shared content wrapper, without adding a second main landmark. |
| A11Y-02 | Medium | Desktop disclosure uses absolute positioning with no max-height or overflow. At short desktop viewport, lower items can extend below viewport. | Bound dropdown to viewport and allow scrolling; preserve Escape and focus return. |
| A11Y-03 | Medium | Existing muted foreground approximately #64748b on #f1f5f9 and #e6f4f8 has calculated contrast 4.34:1 and 4.23:1 respectively. | Darken only muted text token; normal text target 4.5:1. Brand and control border unchanged. |
| A11Y-04 | Low / risk | Sticky header has no global scroll padding; focus or anchor scrolling can land behind it. | Add 4.5rem top scroll padding; actual focus visibility still requires manual verification, including sticky mobile actions. |

## Regression tests

e2e/accessibility.spec.ts: EN/VI/DE first-tab skip navigation on home and resize route, focus transfer and next tab in content, short desktop disclosure keyboard traversal/Escape, computed token contrast, reduced-motion transition duration. No new dependencies. Existing uploader, navigation, FAQ, crop and comparison tests remain intact. CI pending: do not claim the new checks passed until logs inspected. No browser screenshots collected in this environment.

## Remaining audit gates

| Area | Evidence / status |
| --- | --- |
| Desktop/mobile navigation | Existing E2E covers Escape, outside click, locale routing and viewport overflow. New bypass/short viewport tests pending. |
| Dialog / drawer | Native dialog source and SSR semantics reviewed; no live usage harness exercised. Manual focus entry, containment, Escape and restoration still needed. |
| Upload / clipboard / errors | Existing E2E and role alert/status reviewed. Actual screen-reader announcements and native clipboard not verified. |
| Batch / progress / retry | Progressbar and status source reviewed. Live announcements, per-file errors and keyboard focus transitions need manual audit. |
| Crop / comparison | Native comparison range and existing crop implementation reviewed. Real keyboard crop handles/touch and screen-reader labels need manual audit. |
| Contrast | Calculated source token issue fixed; actual token regression pending; all rendered states, overlays, non-text controls not exhaustively audited. |
| Zoom / touch / focus | Existing viewport/44px header tests and new short viewport tests are not real 200% browser zoom or real touch. Sticky mobile action overlap, focus order after processing/reset, and target sizes remain open. |
| Screen readers | NVDA/Firefox or Chrome, VoiceOver/Safari and TalkBack/Chrome not run. |
| Reduced motion | Source global rule reviewed; regression pending. |

Manual report must record browser/device/OS/AT version, steps, expected/actual, severity and screenshots or sanitized logs. Test 200% zoom and 320 CSS px reflow separately, keyboard-only from start to download/reset, real native picker/paste, focus visibility around sticky surfaces, dialog and crop/slider. No WCAG 2.2 AA conformance or complete P1 accessibility acceptance claim.

## Scope / rollback

No API, workers, routes, SEO metadata, production workflows, algorithm or runtime dependency changes. Visible additions are only focus-only skip link, menu overflow when necessary, muted text contrast and scroll padding. All three locales included. Revert this PR to roll back; no migration. Main merges trigger production deployment; owner approval required.
