import { expect, test, type Page } from "@playwright/test";

const locales = [
  { code: "en", prefix: "", graph: "en_US" },
  { code: "vi", prefix: "/vi", graph: "vi_VN" },
  { code: "de", prefix: "/de", graph: "de_DE" },
] as const;

// Independent expected public inventory, not imported from the sitemap.
const staticRoutes = [
  "/", "/compress-image", "/resize-image", "/image-workflow", "/upscale-image", "/remove-metadata",
  "/remove-background", "/crop-image", "/convert-to-jpg", "/convert-to-jpg/png",
  "/convert-to-jpg/webp", "/convert-to-jpg/svg", "/convert-to-webp",
  "/convert-to-webp/jpg", "/convert-to-webp/png", "/convert-to-webp/svg",
  "/convert-to-png", "/convert-to-png/jpg", "/convert-to-png/webp",
  "/convert-to-png/svg", "/convert-to-svg", "/convert-to-svg/png", "/convert-to-svg/jpg", "/resize-instagram", "/resize-tiktok",
  "/resize-youtube", "/resize-facebook", "/blog", "/about", "/privacy", "/terms",
];
const routes = [
  ...staticRoutes,
  ...["10kb", "20kb", "30kb", "40kb", "50kb", "100kb", "200kb", "300kb", "500kb", "1mb", "2mb"].map(size => "/compress-image-to/" + size),
  ...["email-attachments", "gmail", "whatsapp", "telegram", "shopify-product", "etsy-listing", "wordpress", "linkedin-banner", "shopee-product", "tiktok-shop", "passport-photo", "visa-application", "cv-resume"].map(slug => "/compress-image/for/" + slug),
  ...["webp-vs-jpg-vs-png", "how-to-upload-webp-wordpress-shopify", "what-is-exif-and-why-remove-it", "how-to-check-if-photo-has-gps"].map(slug => "/blog/" + slug),
];
const localized = (prefix: string, path: string) => path === "/" ? prefix || "/" : prefix + path;
const indexable = locales.flatMap(({ prefix }) => routes.map(path => localized(prefix, path)));
const known = new Set([...indexable, ...locales.flatMap(({ prefix }) => [prefix + "/png-to-jpg", prefix + "/coming-soon", prefix + "/workspace"])]);

function siteOrigin(baseURL: string | undefined) {
  return new URL(process.env.NEXT_PUBLIC_SITE_URL || baseURL || "http://localhost:3100").origin;
}

// Next may serialize an absolute root metadata URL without its slash.
// Accept only this equivalent spelling; preserve exact paths, queries, hashes,
// origins and duplicate counts for all other URLs.
function normalizeRootUrl(value: string | null, origin: string) {
  return value === origin ? origin + "/" : value;
}

async function readHtml(page: Page, html: string) {
  return page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source, "text/html");
    const attributes = (selector: string, attr: string) => [...doc.querySelectorAll(selector)].map(node => node.getAttribute(attr) || "");
    const meta = (name: string) => attributes('meta[name="' + name + '"]', "content");
    const graph = (property: string) => attributes('meta[property="' + property + '"]', "content");
    return {
      lang: doc.documentElement.getAttribute("lang"),
      titles: [...doc.querySelectorAll("title")].map(node => node.textContent?.trim() || ""),
      description: meta("description"),
      canonical: attributes('link[rel="canonical"]', "href"),
      alternates: [...doc.querySelectorAll('link[rel="alternate"][hreflang]')].map(node => [node.getAttribute("hreflang"), node.getAttribute("href")]),
      robots: meta("robots"),
      graph: {
        title: graph("og:title"), description: graph("og:description"), url: graph("og:url"),
        locale: graph("og:locale"), image: graph("og:image"),
      },
      twitter: { card: meta("twitter:card"), title: meta("twitter:title"), description: meta("twitter:description"), image: meta("twitter:image") },
      links: attributes("a[href]", "href"),
    };
  }, html);
}

for (const locale of locales) {
  test("HTTP metadata and internal route integrity: " + locale.code, async ({ request, page, baseURL }) => {
    test.setTimeout(180_000);
    const origin = siteOrigin(baseURL);
    const headers = { "accept-language": "en-US,en;q=0.9" };
    const titles = new Map<string, string>();
    for (const path of routes) {
      const route = localized(locale.prefix, path);
      await test.step(route, async () => {
        const response = await request.get(route, { maxRedirects: 0, headers });
        expect.soft(response.status(), route + " HTTP").toBe(200);
        if (response.status() !== 200) return;
        const data = await readHtml(page, await response.text());
        expect.soft(data.lang, route + " initial HTML lang").toBe(locale.code);
        expect.soft(data.canonical.map(value => normalizeRootUrl(value, origin)), route + " canonical").toEqual([origin + route]);
        expect.soft(data.alternates.map(([language, href]) => [language, normalizeRootUrl(href, origin)]).sort(), route + " hreflang").toEqual([
          ...locales.map(item => [item.code, origin + localized(item.prefix, path)]),
          ["x-default", origin + localized("", path)],
        ].sort());
        expect.soft(data.titles, route + " title count").toHaveLength(1);
        expect.soft(data.titles[0]?.trim() ?? "", route + " title").not.toBe("");
        expect.soft(data.description, route + " description count").toHaveLength(1);
        expect.soft(data.description[0]?.trim() ?? "", route + " description").not.toBe("");
        expect.soft(data.robots.join(",").toLowerCase(), route + " robots").not.toContain("noindex");
        expect.soft(data.graph.url.map(value => normalizeRootUrl(value, origin)), route + " og:url").toEqual([origin + route]);
        expect.soft(data.graph.locale, route + " og:locale").toEqual([locale.graph]);
        for (const values of [data.graph.title, data.graph.description, data.graph.image, data.twitter.title, data.twitter.description, data.twitter.image]) {
          expect.soft(values.some(value => value.trim().length > 0), route + " social metadata").toBe(true);
        }
        expect.soft(data.twitter.card, route + " twitter:card").toContain("summary_large_image");
        // Track duplicate titles as audit evidence without silently changing page copy.
        const prior = titles.get(data.titles[0]);
        if (prior) test.info().annotations.push({ type: "seo-duplicate-title", description: prior + " and " + route });
        titles.set(data.titles[0], route);
        const unknown = data.links.flatMap(href => {
          try {
            const url = new URL(href, origin + route);
            if (url.origin !== origin) return [];
            const normalized = url.pathname.replace(/\/$/, "") || "/";
            return known.has(normalized) ? [] : [normalized];
          } catch { return []; }
        });
        expect.soft([...new Set(unknown)], "Unknown internal links on " + route).toEqual([]);
      });
    }

    const alias = locale.prefix + "/png-to-jpg";
    const response = await request.get(alias, { maxRedirects: 0, headers });
    expect(response.status(), alias).toBe(307);
    expect(new URL(response.headers().location, origin).href).toBe(origin + locale.prefix + "/convert-to-jpg/png");
    const placeholder = await request.get(locale.prefix + "/coming-soon", { maxRedirects: 0, headers });
    expect(placeholder.status()).toBe(200);
    const meta = await readHtml(page, await placeholder.text());
    expect(meta.lang).toBe(locale.code);
    expect(meta.robots.join(",").toLowerCase()).toContain("noindex");
    expect(meta.robots.join(",").toLowerCase()).toContain("nofollow");
    const workspace = await request.get(locale.prefix + "/workspace", { maxRedirects: 0, headers });
    expect(workspace.status()).toBe(200);
    const privateMeta = await readHtml(page, await workspace.text());
    expect(privateMeta.lang).toBe(locale.code);
    expect(privateMeta.robots.join(",").toLowerCase()).toContain("noindex");
    expect(privateMeta.canonical).toEqual([origin + locale.prefix + "/workspace"]);
  });

  test("PNG-to-JPG links visibly to the general converter: " + locale.code, async ({ page }) => {
    const label = {
      en: { nav: "More JPG conversion options", link: "Convert other images to JPG" },
      vi: { nav: "Các lựa chọn chuyển sang JPG khác", link: "Chuyển định dạng khác sang JPG" },
      de: { nav: "Weitere JPG-Konvertierungsoptionen", link: "Andere Bilder in JPG umwandeln" },
    }[locale.code];
    await page.goto(localized(locale.prefix, "/convert-to-jpg/png"));
    const options = page.getByRole("navigation", {name: label.nav});
    const link = options.getByRole("link", {name: label.link, exact: true});
    await expect(options).toBeVisible();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", localized(locale.prefix, "/convert-to-jpg"));
  });

  test("rendered JSON-LD aligns with localized canonical paths: " + locale.code, async ({ page, baseURL }) => {
    test.setTimeout(90_000);
    const origin = siteOrigin(baseURL);
    for (const path of ["/", "/resize-image", "/image-workflow", "/convert-to-jpg/png", "/compress-image-to/100kb", "/compress-image/for/gmail", "/blog", "/blog/webp-vs-jpg-vs-png"]) {
      const route = localized(locale.prefix, path);
      await test.step(route, async () => {
        await page.goto(route);
        const scripts = page.locator('script[type="application/ld+json"]');
        const required = path === "/" ? ["BreadcrumbList", "ItemList", "FAQPage"]
          : path === "/blog" ? ["BreadcrumbList", "ItemList"]
          : path.startsWith("/blog/") ? ["BreadcrumbList", "BlogPosting"]
          : ["BreadcrumbList", "SoftwareApplication", "HowTo", "FAQPage"];
        await expect.poll(async () => {
          const raw = await scripts.allTextContents();
          return raw.map(value => {
            try { return JSON.parse(value)["@type"]; } catch { return "invalid"; }
          });
        }).toEqual(expect.arrayContaining(required));
        const schemas = (await scripts.allTextContents()).map(value => JSON.parse(value));
        const breadcrumb = schemas.find(value => value["@type"] === "BreadcrumbList");
        expect(breadcrumb.itemListElement[0].item).toBe(origin + localized(locale.prefix, "/"));
        expect(breadcrumb.itemListElement.at(-1).item).toBe(origin + route);
        if (path === "/") {
          const catalog = schemas.find(value => value["@type"] === "ItemList");
          expect(catalog.itemListElement).toHaveLength(18);
          const urls = catalog.itemListElement.map((item: { url: string }) => item.url);
          expect(new Set(urls).size).toBe(18);
          for (const url of urls) {
            const parsed = new URL(url);
            expect(parsed.origin).toBe(origin);
            expect(indexable).toContain(parsed.pathname);
            expect(parsed.pathname.startsWith(locale.prefix + "/")).toBe(true);
          }
        } else if (path === "/blog") {
          const postList = schemas.find(value => value["@type"] === "ItemList");
          expect(postList.itemListElement).toHaveLength(4);
        } else if (path.startsWith("/blog/")) {
          const posting = schemas.find(value => value["@type"] === "BlogPosting");
          expect(posting).toMatchObject({ inLanguage: locale.code, mainEntityOfPage: { "@id": origin + route } });
        } else {
          const application = schemas.find(value => value["@type"] === "SoftwareApplication");
          const howTo = schemas.find(value => value["@type"] === "HowTo");
          expect(application).toMatchObject({ inLanguage: locale.code, url: origin + route, mainEntityOfPage: origin + route });
          expect(howTo).toMatchObject({ inLanguage: locale.code, url: origin + route });
        }
      });
    }
  });
}

test("sitemap and robots expose exactly the canonical route inventory", async ({ request, page, baseURL }) => {
  const origin = siteOrigin(baseURL);
  const response = await request.get("/sitemap.xml", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const urls = await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Invalid sitemap XML");
    return [...doc.getElementsByTagName("loc")].map(node => node.textContent?.trim());
  }, await response.text());
  expect(urls).toHaveLength(177);
  expect(new Set(urls).size).toBe(177);
  expect(urls.sort()).toEqual(indexable.map(path => origin + path).sort());
  const robots = await request.get("/robots.txt", { maxRedirects: 0 });
  expect(robots.status()).toBe(200);
  const text = await robots.text();
  expect(text).toContain("User-Agent: *");
  expect(text).toContain("Allow: /");
  expect(text).not.toMatch(/^Disallow:\s*\/(?:vi\/|de\/)?blog(?:\/|$)/m);
  expect(text).toContain("Sitemap: " + origin + "/sitemap.xml");
});


test("locale root renders correct language without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, locale: "en-US" });
  try {
    const page = await context.newPage();
    for (const locale of locales) {
      for (const path of ["/", "/resize-image"]) {
        const response = await page.goto(localized(locale.prefix, path));
        expect(response?.status()).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", locale.code);
        await expect(page.locator("h1").first()).toBeVisible();
      }
    }
  } finally {
    await context.close();
  }
});


test("root metadata assets remain unlocalized and unknown localized pages return 404", async ({ request }) => {
  const headers = { "accept-language": "de-DE,de;q=0.9" };
  const og = await request.get("/opengraph-image", { maxRedirects: 0, headers });
  expect(og.status()).toBe(200);
  expect(og.headers()["content-type"]).toContain("image/png");
  const bytes = await og.body();
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
  const favicon = await request.get("/favicon.ico", { maxRedirects: 0, headers });
  expect(favicon.status()).toBe(200);
  expect(favicon.headers()["content-type"]).toMatch(/^image\//);
  expect((await favicon.body()).length).toBeGreaterThan(0);
  for (const prefix of ["/vi", "/de"]) {
    const missing = await request.get(prefix + "/__p3_unknown_route__", { maxRedirects: 0, headers });
    expect(missing.status()).toBe(404);
  }
});


test("unprefixed URLs ignore conflicting Accept-Language and NEXT_LOCALE", async ({ browser, baseURL }) => {
  for (const cookieLocale of ["vi", "de"]) {
    const context = await browser.newContext({ baseURL, locale: "de-DE", extraHTTPHeaders: { "accept-language": "vi-VN,vi;q=0.9" } });
    try {
      await context.addCookies([{ name: "NEXT_LOCALE", value: cookieLocale, url: baseURL! }]);
      const page = await context.newPage();
      for (const path of ["/", "/compress-image", "/convert-to-jpg"]) {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        expect(new URL(page.url()).pathname).toBe(path);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
      }
      for (const [prefix, lang] of [["/vi", "vi"], ["/de", "de"]] as const) {
        const response = await page.goto(prefix + "/compress-image");
        expect(response?.status()).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
      }
    } finally { await context.close(); }
  }
});
