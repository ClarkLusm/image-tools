# P1 — SEO and route integrity

Date: 2026-12-04. Base: `c70df67a27dff9acd89df32b74617544482e8e0c` (PR #16 merged). PR #16 CI [47301876699](https://github.com/ClarkLusm/image-tools/actions/runs/47301876699): 67 unit tests, 228 browser tests, five preflight routes and 30 local performance samples passed. Performance artifact exists; no metric values, production CWV, or before/after improvement claim.

## Source audit and remediation

| ID | Severity (proposed) | Evidence from source | Change |
| --- | --- | --- | --- |
| SEO-01 | Medium | sitemap staticRoutes repeats eight use-case slugs also emitted by COMPRESS_USE_CASE_ENTRIES; three locales = 24 duplicates | Emit each use-case only from the dynamic catalog |
| SEO-02 | Medium | legacy png-to-jpg page hard-codes English redirect target | Preserve requested locale using buildLocalePath; retain temporary redirect and original URLs |
| SEO-03 | Medium | breadcrumb entries use unprefixed SITE_URL even on VI/DE pages | Resolve same-site breadcrumb URLs to current locale, preserve external links |
| SEO-04 | Low | ToolLayout schemaPath omitted on many tool pages | Pass canonical logical route for SoftwareApplication and HowTo |
| SEO-05 | Low | robots sitemap concatenation could double slash if configured site URL ends in slash | Reuse canonical URL builder |

No content removal, new public routes, metadata title/description rewrite, indexing policy change, API or worker changes.

## Inventory and evidence

45 canonical routes per locale: 28 static pages (home, 7 other core tools, 12 JPG/PNG/WebP conversion landing pages, SVG conversion, four social resize pages, blog/about/privacy/terms; see explicit E2E inventory), nine target-size pages and eight use-case pages. 135 canonical URLs; three legacy alias URLs and three noindex coming-soon URLs are excluded from sitemap.

Local production-build regression coverage: HTTP 200 without redirects for all 135 indexable pages, exact canonical and four hreflang URLs, nonempty title/description and social tags, no noindex, sitemap uniqueness and exact inventory, robots and legacy redirect locale preservation, coming-soon noindex, internal HTML anchor route inventory, representative rendered JSON-LD per locale and homepage catalog. Existing search/category/locale switching tests preserved. CI pending; no new PASS claim until logs inspected. Inspect report for each failed route and fix independently.

## Remaining acceptance gates

Production HTTP and metadata crawl, actual Google indexing/Search Console/organic performance, real mobile behavior, external links, rich result eligibility and language quality are not verified by local tests. Do not claim search rankings or indexability based solely on valid metadata. Search Console needs owner-authorized access. P0 production and live backend remain open. Performance field data/Lighthouse and actual optimizations still require follow-up. No deployment or environment changes. Revert PR if needed; main merge triggers deployment and requires owner approval.

## CI follow-up: root URL serialization

[Run 47304737882](https://github.com/ClarkLusm/image-tools/actions/runs/47304737882), job 144944782220: 240/249 E2E passed; all nine failures (three locale HTTP inventory cases on each engine) stopped at their homepage's canonical or hreflang comparison. Next rendered the English root as `http://localhost:3100` rather than `http://localhost:3100/`. These are equivalent absolute root URLs; rendered JSON-LD, sitemap/robots and existing tests passed. The previous assertion was too strict about root spelling. Normalize only the exact bare configured origin to origin plus slash for HTML canonical, hreflang and og:url comparisons. Non-root trailing slashes, unexpected paths, origins, query strings, fragments and duplicate tags still fail. Use soft assertions within the HTTP route inventory so a failed route/metadata check remains a test failure but does not conceal later routes; non-200 pages are recorded as failed and not parsed. No production code changes, skips or timeout increases. The nine inventory cases did not reach their remaining routes on the previous run, so a new CI is required to validate all 135 URLs. Performance collection was skipped due to E2E failure and must run again.
