# P3.3 — Production smoke (read-only / local processing only)

Base bc83c69da1cde5afb3917a395fa453ce38dc4172. #35 merged; deploy 47473354745 reported release 60-bc83c69 live. #36 still open at branch creation; its actual CI 47488452130 passed 139 unit and 429 E2E. No deploy files or audit document shared with #36 modified. Attempted public HTTP access from assistant session failed; no independent live evidence yet.

## Operator run (after verified release deployment)
Install dependencies and Chromium in an authorized environment, then run:
```bash
pnpm exec playwright install chromium
OPTIMGES_PRODUCTION_SMOKE=yes OPTIMGES_EXPECTED_SHA=<full-deployed-commit-sha> pnpm test:production:smoke
```
Replace placeholder with exact main deployment commit. The CLI fixes origin to https://optimges.com; no arbitrary target, no secrets, no automatic live run on PR, no retry hiding errors. Fresh isolated browser context, service workers disabled, read-only HTTP GET/HEAD to allowlisted pages/assets, no automatic redirects for HTTP probes, abort third-party requests and unexpected/mutating browser requests, suppress Next prefetch, refuse redirects in browser interception, fail on any observed unexpected same-origin request, redirect or mutation. Public asset allowlist matches current repository images. External GET blocks (e.g. analytics) counted separately. Browser route interception is a test guard, not a general sandbox or proof of all possible browser/network traffic; do not use it with untrusted application code. No backend job submission, no real images, no signed URLs or raw response bodies in report. One synthetic local PNG 80x40 -> 40x20 actual download, validate filename, PNG signature/dimensions, hash and mobile reflow. No production database/account/storage changes; normal public HTTP access may produce server logs.

Check exact release SHA before and after, 18 raw HTTP pages (6 each EN/VI/DE) with title, description, Open Graph locale, canonical, hreflang and workspace noindex (root HTML lang is synchronized by client on this app; rendered English lang checked in resize flow); 3 legacy redirects; 138 unique sitemap entries with required representative URLs and exclusions; robots sitemap; actual local worker resize and download; unexpected requests/runtime error count. 27 named checks on a complete run. Fail fast, exit nonzero, sanitized JSON report on stdout; no screenshot or trace of user data. Local regression uses same runner on localhost, never points the general test suite to production. Does not check all 138 routes individually, live backend, PM2, Nginx config, all browsers on live site, field performance or rollback. P3.4 backend requires separate approved non-production/production scope. Record exact date, SHA and output after operator run; A06 not signed off until independent verification. CI expected 133 unit / 432 E2E independently; with #36 143 unit / 432 E2E, 30 performance samples. CI pending. No local execution. Owner review before merge (main auto-deploys).


## CI correction — run 47493618109

All three browser engines failed at local resize browser navigation, including retries. Lint/typecheck/unit/build/package verification passed; all initial health, 18 metadata, 3 alias, sitemap and robots checks passed. Report recorded denied.redirect=1 before resize. Likely cause from source review: BrowserContext.request shares browser cookies; the final DE metadata/alias probes can set NEXT_LOCALE and make the subsequent English navigation redirect. Prior log lacked destination/cookie evidence, so exact redirect is not proven. Separate standalone Playwright APIRequestContext from the browser context for all HTTP probes; dispose both. Verify empty browser cookie jar before first navigation. Preserve strict redirect refusal and all 27 checks. Add sanitized redirect status/known-route categories (never raw Location, cookies, tokens or bodies), bounded to 8, and fixed check reason or coarse error category. Add diagnostic sanitization unit test and explicit E2E cookie isolation assertions. No middleware, locale configuration, runtime or network permission changes. CI must revalidate the actual integrated tree. No production run.


## CI correction — run 47508576242 (trace-confirmed)

150/150 unit, 430/432 E2E passed. Chromium smoke passed; Firefox completed actual 40x20 PNG export but network guard failed with two same-origin denials. WebKit timed out at source dimension readiness, not navigation. Redirects=0 and browser cookie count=0 on both failing engines. Inspected downloaded Playwright artifact 15927469328, including original and retry traces:
- Firefox network trace: two aborted GET image requests to /favicon.ico?favicon.03b30d3e.ico.
- WebKit network trace: two aborted same-origin blob object URL image GETs in each run; trace timeout at runSmoke line 221 (waiting for source dimensions).
- Permit only Next's versioned favicon query syntax (hex content hash) on the exact favicon path. Permit only GET of current-origin UUID blob URLs via native route.continue, not route.fetch. Blob reads are browser-local and do not broaden HTTP/backend permissions. Arbitrary queries, cross-origin blobs, other schemes, mutations, backend routes and HTTP redirects remain refused. Add two unit regressions based on exact trace shapes. Add bounded sanitized request categories and resize substep diagnostics to future reports. Preserve all 27 checks, exact file-byte validation, three engines and existing timeouts. No production runtime or API changes. CI on the corrected head required; no production acceptance claim.


## Merged result

Final #37 CI 47526407629: 152 unit / 432 E2E all passed, packaged health PASS, local performance report 30/30 PASS. #37 merged; latest audited main 539a55e82d2b05904f22170a41ea6ba2b516ba75 includes all P3 work. These smoke runs used localhost, not optimges.com. Production run remains BLOCKED until operator can perform the approved CLI against exact deployed SHA. See [P3 final integration audit](optimges-p3-final-integration-audit.md).


## Post-#52 acceptance hardening

The same 27 named checks now require raw HTML `lang` for every probed locale, exact 138 canonical sitemap URLs (not just count and a representative subset), well-formed sitemap XML, and zero HTTP errors (4xx/5xx) on allowed browser requests. The browser guard still refuses redirects, mutations, unapproved same-origin paths and third-party requests; no production run or new backend access. Reports record only bounded sanitized path categories, not response bodies or arbitrary URLs. CI exercises the unchanged operator scope on loopback only. Existing resize download validation remains.


## Post-#53 public asset and shared HTTP contract

Current operator smoke has 29 named checks (previous 27 plus exact unlocalized Open Graph PNG 1200×630 and favicon ICO header/directory). Fixed public GET probes only, no redirects, no new uploads/jobs, no raw bodies saved. Both production guards now require one each of url/w/q for Next image proxy and allowlisted relative asset, positive integer width and quality 1–100. Both health adapters require exact JSON media type, no-store and noindex directives and exact release SHA/body schema. These checks validate basic asset signatures/dimensions and header contracts, not complete decoding, indexing or production acceptance. CI runs the smoke on loopback. Operator live execution remains deferred.
