# Optimges SEO rollout handoff (code-only)

## Scope and guardrails
This branch changes application SEO behavior only. Do **not** merge, deploy, change DNS/CDN/VPS, or update secrets without operator approval. Run all checks in `package.json` on the **production build locally** before approval.

## Canonical domain redirect (operator action, not applied)
The repository does not define the live web server's hostname redirect. On the TLS-terminating Nginx virtual host for `www.optimges.com`, use a dedicated redirect server, rather than a second app or an internal rewrite:

```nginx
server {
    listen 443 ssl;
    server_name www.optimges.com;
    # Retain the existing valid certificate/key and TLS settings managed by the operator.
    # ssl_certificate ...;
    # ssl_certificate_key ...;
    return 308 https://optimges.com$request_uri;
}
```

Ensure the www hostname has valid TLS first, and that the existing port-80 HTTP-to-HTTPS policy does not introduce a second redirect hop. If the current edge is a CDN, configure the same single-hop **host-only** 308 redirect there instead of layering it over Nginx. The `$request_uri` retains path and query. Do not install both rules; avoid query stripping, loops, and accidental `/vi` or `/de` rewrites.

Post-rollout, operators should use `curl -sS -D - -o /dev/null 'https://www.optimges.com/vi/compress-image?source=qa'` and verify the first response is **308**, `Location: https://optimges.com/vi/compress-image?source=qa`, with only one redirect. Also check `/de/convert-to-jpg/png?x=1` and `/?x=1`. Check HTTPS certificates and that the apex returns 200 without a redirect.

## Verify release locally
From a clean checkout of this PR branch, configure the *local* `NEXT_PUBLIC_IMAGE_TOOLS_API_URL` and `NEXT_PUBLIC_SITE_URL=http://localhost:3100` as the CI workflow does. Run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm i18n:check`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` (Playwright Chromium/Firefox/WebKit). The E2E suite contains SEO route integrity and the local-only production smoke contract. **Never run** the opt-in production smoke CLI without release authorization.

Test: English `/`, `/compress-image`, `/convert-to-jpg` with `Accept-Language: vi-VN` or `de-DE` and a conflicting `NEXT_LOCALE` cookie must remain English and HTTP 200. Explicit `/vi` and `/de` must work and the language menu must navigate to the selected language. Inspect one canonical and EN/VI/DE/x-default hreflang for each, and verify `/png-to-jpg` aliases and unprefixed `/opengraph-image` still work.

Placeholder blog pages at `/blog`, `/vi/blog`, `/de/blog` retain HTTP 200, `noindex, follow`, canonical and hreflang. Their URLs must **not** appear in sitemap, leaving **135** entries (from **138**); keep robots.txt permissive so Googlebot can see `noindex`. **When real articles are published**, remove `noindex` and restore exactly these three canonical blog URLs to sitemap as part of the editorial launch.

## Search Console measurement
The source code contains no Search Console performance evidence; do not invent baseline statistics or forecast traffic. After an approved rollout and crawl, inspect the domain property in Google Search Console:
- Indexing > Pages: track indexed vs excluded URLs, especially all three blog URLs, language variants and any alternate/canonical anomalies.
- Performance > Search results: compare **last 28 days** and **last 90 days** with their preceding equivalent windows. Export per-page URL, segment by English (no prefix), Vietnamese (`/vi/`), and German (`/de/`); track impressions, clicks and CTR (clicks/impressions), along with query mix and average position for context.
- Compare the homepage, `/compress-image`, `/convert-to-jpg`, `/convert-to-jpg/png`, `/compress-image-to/50kb`, and `/compress-image-to/100kb` individually and by language. Account for crawl and reporting delay; do not claim a traffic lift without data.

No host redirect has been deployed, and no live-site verification is claimed.
