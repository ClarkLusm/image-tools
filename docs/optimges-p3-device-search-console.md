# P3.6 — Device and Search Console QA

Base bc83c69da1cde5afb3917a395fa453ce38dc4172 (#35 merged). Latest observed PR runs: #36 47488452130 PASS (139 unit/429 E2E), #37 47493618109 FAIL (three engines at browser resize navigation; all previous metadata, aliases, sitemap and robots checks passed), #38 47493993718 PASS (136 unit/429 E2E), #39 47502796945 PASS (135 unit/429 E2E). #36–39 open at branch creation. Separate branch; no package.json or deployment change. No live device, Google account or backend verification undertaken. Public GET attempts to /api/health, /robots.txt and /sitemap.xml were unavailable through the session; no HTTP status or live identity established. Prior 138-route inventory already tested in local CI; no inference about Google indexing. Source review: root layout renders html lang="en" and HtmlLangSync sets actual locale in a client effect. Rendered language is covered by the new test, but VI/DE initial HTML language remains an accessibility/SSR risk. Do not hide it by asserting only post-hydration state as proof of raw localized HTML. Follow up separately with locale-root architecture review and no-JS/AT regression; no SEO or layout architecture change in this QA PR.

## Device regression
e2e/p3-device-qa.spec.ts: fresh touch-capable local-only browser contexts (Chromium/WebKit isMobile, Firefox touch-capable desktop-engine context because Firefox does not support isMobile). 390x844 portrait and 844x390 landscape, DPR 2, light/dark, reduced motion. Touch tap mobile nav, route-preserving EN→VI→DE language switch and rendered html lang; short landscape menu reflow. Touch crop 1:1 with orientation change and actual PNG download dimensions/signature, adjust again. Touch preview dialog zoom/close, resize result and queue dialog, state preserved. Screenshots attached to CI for review, not pixel baselines. File input uses setInputFiles, not OS photo picker. These are viewport and input simulations, not real iOS/Android browser or rotation hardware. Existing all-engine 138 indexable URL SEO/canonical/hreflang/robots tests, workspace exclusions, JSON-LD, P4 reflow, keyboard and contrast coverage preserved. Expected 134 unit/438 E2E independently (146 per engine); combined #36–#39 and this branch 161 unit/441 E2E, 30 local perf samples. CI pending.

## Real-device acceptance checklist (not executed)
Record release SHA, date/time, browser version, OS/version, actual device model and screen/zoom, light/dark/system, expected/actual, evidence ID, PASS/FAIL/BLOCKED for each case. Use authorized local/staging build; production read/local-only after explicit approval; no backend submissions without approved test environment. Small synthetic non-sensitive images only.
- Android Chrome + TalkBack, iOS Safari + VoiceOver, iPad Safari, Windows Chrome/Firefox + NVDA, macOS Safari + VoiceOver. Cover portrait/landscape, browser zoom 200% desktop, text scaling, 320 CSS px, touch scrolling, sticky controls, safe-area/browser toolbar, reduced motion and native light/dark.
- Native file/photo picker select/cancel/reselect same file, clipboard paste from OS, HEIC/unsupported input friendly error, no silent result loss; real photo download/share/save, check filename, MIME and pixel dimensions. Check crop touch handles, zoom/pan, comparison slider, keyboard focus and scroll, live-region announcements, contrast/forced colors. Test cancel/reset/navigation, retry and queue focus, workflow presets and local storage privacy/denial. Use P3.4 approved backend for live compression/upscale, never infer remote cancellation. Real low-memory device stress and memory/thermal performance not covered by simulated tests.
- Record unresolved issues with severity and reproducible steps, attach sanitized screenshots or video; no user files, token, signed URL, email or account data. Do not declare WCAG compliance from these tests.

## Search Console — authorized manual capture
Use URL-prefix property https://optimges.com/ and Google Search (Web) only. No Search Console account/export available to this session. Do not create verification tokens, change ownership, submit sitemap/index requests or request removals without explicit owner authorization. Consult official help: [Performance overview](https://support.google.com/webmasters/answer/7576553), [aggregation](https://support.google.com/webmasters/answer/17011364), [Page indexing](https://support.google.com/webmasters/answer/7440203), [URL Inspection](https://support.google.com/webmasters/answer/9012289), [Core Web Vitals](https://support.google.com/webmasters/answer/9205520).
1. Record deploy SHA and actual rollout date (Search Console calendar dates). Export Performance chart totals for equal, non-overlapping 28 complete finalized days before and after rollout (exclude rollout day; wait until sufficient finalized post-release data; don't compare partial periods). Same search type and filters; no query/country/appearance filters. Capture total clicks, impressions, average position separately for all devices and device filters Mobile/Desktop/Tablet. For language sections use separate page filters: VI URL regex ^https://optimges[.]com/vi(/|$), DE similarly, EN use a page filter excludes regex ^https://optimges[.]com/(vi|de)(/|$) in this URL-prefix property. Other legacy/unexpected English-prefix routes may be counted; EN is an unprefixed page cohort, not detected page language. Apply identical filter in both periods. Copy chart aggregates separately; do not sum page-table rows or average CTR/position across scopes. Device scopes and page scopes overlap; no aggregate reconstruction. No exports of queries or account identifiers needed.
2. Record Sitemaps report status/last read/discovered pages for existing /sitemap.xml; compare expected 138 canonical URLs with actual indexed counts, noting Google can discover aliases/other URLs. Capture Page indexing counts/reasons including duplicate, crawled/discovered not indexed, redirect, soft 404, blocked/noindex. Inspect representative canonical home, resize, compress, convert-to-jpg/png, target 100kb, workflow across EN/VI/DE, plus aliases, workspace and coming-soon. Record user-declared vs Google-selected canonical, indexed vs live inspection, last crawl; expected aliases excluded/redirect and private workspace noindex. Noindex/canonical HTML tests don't prove actual Google decisions. Missing crawl or insufficient data = BLOCKED, not a pass. Indexed canonical is not a guarantee of visibility.
3. Record Mobile/Desktop CWV groups, available field LCP/INP/CLS, dates and report source; missing URL-level data explicitly unavailable. Do not substitute P3.5 local lab numbers. Compare organic clicks/impressions/CTR/position with seasonal/contextual caveats. Investigate changed indexing or traffic, not automatic metadata rewrite. No automated submission or authentication.

## Offline report comparator
Manually normalize owner-exported chart totals for each period into a local JSON file, not a committed artifact. Example **schema only** (null values deliberately not evidence):
```json
{
  "schemaVersion": 1,
  "property": "https://optimges.com/",
  "searchType": "web",
  "finalized": false,
  "filterSet": "p3.6-v1",
  "period": {"start": "YYYY-MM-DD", "end": "YYYY-MM-DD"},
  "rows": [
    {"scope":"all","clicks":null,"impressions":null,"position":null},
    {"scope":"mobile","clicks":null,"impressions":null,"position":null},
    {"scope":"desktop","clicks":null,"impressions":null,"position":null},
    {"scope":"tablet","clicks":null,"impressions":null,"position":null},
    {"scope":"en-pages","clicks":null,"impressions":null,"position":null},
    {"scope":"vi-pages","clicks":null,"impressions":null,"position":null},
    {"scope":"de-pages","clicks":null,"impressions":null,"position":null}
  ]
}
```
Only set finalized true after confirming all data complete, matched filters and actual chart totals; use numeric nonnegative counts, position numeric >=1 or null if zero impressions. Script compares dates, exact property/scope and completeness; recomputes CTR = clicks/impressions and differences in percentage points, uses reported position directly. Missing/invalid observations = BLOCKED; advisory REVIEW if >=20% decrease with baseline >=100 clicks or >=1000 impressions. OBSERVED is not SEO acceptance. No inferred zeros, no causality or indexing/CWV proof. The script validates input shape, not authenticity of operator attestation. Run with date of actual release:
```bash
node scripts/compare-search-console.mjs /private/before.json /private/after.json YYYY-MM-DD
```
Nonzero exit for REVIEW/BLOCKED, never runs in live CI. Keep private evidence out of git; store summary with owner approval.

## Acceptance and next steps
P3.6 implementation only. Five new unit cases, nine browser test executions, no new dependencies, runtime/UI/API/SEO/worker/deploy changes. Full CI pending, actual screenshots not yet inspected. P3.3 remains failing, P3.2/3.4/3.5 not merged, actual P0/P1/P3/A06 acceptance open: independent production smoke, approved backend, field performance and real devices/AT/Google indexing. Reconcile branches and green combined CI before owner merge. No migration, revert focused QA-only PR; main auto-deploys.


## Merged result

Final #40 CI 47505476280: 140 unit and 438 E2E all passed. #40 merged. Combined main deploy 47532097828 passed 164 unit and guarded VPS activation. These do not establish real device, assistive technology, Google indexing or field CWV acceptance. Initial server HTML lang for VI/DE remains a follow-up requiring a focused architecture review. Current gates and next steps: [P3 final integration audit](optimges-p3-final-integration-audit.md).
