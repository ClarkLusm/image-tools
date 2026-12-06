import type { Metadata } from "next";
import {Suspense, type ReactNode} from "react";
import { Inter } from "next/font/google";
import { GoogleAnalytics } from "@/app/components/analytics/google-analytics";
import { THEME_BOOTSTRAP } from "@/app/lib/theme-preference";
import "../globals.css";
import {hasLocale, NextIntlClientProvider} from "next-intl";
import {getMessages, setRequestLocale} from "next-intl/server";
import {notFound} from "next/navigation";
import {routing} from "@/i18n/routing";
import { WorkspaceTracker } from "@/app/components/shared/workspace-tracker";
import {Navbar} from "@/app/components/layout/navbar";
import {Footer} from "@/app/components/layout/footer";
import { HtmlLangSync } from "@/app/components/layout/html-lang-sync";
import { createPageMetadata, type LocaleMetadataParams, resolveSupportedLanguage } from "@/app/lib/metadata";
import { SITE_NAME } from "@/app/lib/site";
import { pickText } from "@/lib/localized-text";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({locale}));
}

export async function generateMetadata({
  params,
}: LocaleMetadataParams): Promise<Metadata> {
  const {locale} = await params;
  const languageCode = resolveSupportedLanguage(locale);

  return {
    ...(await createPageMetadata({
      locale: languageCode,
      path: "/",
      title: {
        en: `${SITE_NAME} — Fast, Free Image Tools`,
        vi: `${SITE_NAME} — Bộ công cụ ảnh nhanh và miễn phí`,
        de: `${SITE_NAME} — Schnelle, kostenlose Bildtools`,
      },
      description: {
        en: "Fast, free, and secure image tools. Compress, convert, resize, crop, and optimize images in seconds.",
        vi: "Bộ công cụ ảnh nhanh, miễn phí và an toàn để nén, chuyển đổi, resize, crop và tối ưu ảnh chỉ trong vài giây.",
        de: "Schnelle, kostenlose und sichere Bildtools. Bilder in Sekunden komprimieren, konvertieren, skalieren, zuschneiden und optimieren.",
      },
    })),
    title: {
      default:
        languageCode === "vi"
          ? `${SITE_NAME} — Bộ công cụ ảnh nhanh và miễn phí`
          : languageCode === "de"
            ? `${SITE_NAME} — Schnelle, kostenlose Bildtools`
            : `${SITE_NAME} — Fast, Free Image Tools`,
      template: `%s | ${SITE_NAME}`,
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{locale: string}>;
}) {
  const {locale} = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = (await getMessages()) as {common: unknown};

  return (
    <html lang={locale} suppressHydrationWarning>
      <head><script id="optimges-theme-init" dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} /></head>
      <body className={`${inter.variable} ${inter.className} antialiased`}>
        <Suspense fallback={null}>
          <GoogleAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
        </Suspense>
        <NextIntlClientProvider locale={locale} messages={{common: messages.common}}>
          <HtmlLangSync locale={locale} />
          <WorkspaceTracker />
          <div className="flex min-h-screen flex-col">
            <a href="#page-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-4 focus:z-[60] focus:rounded-ui-md focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-primary focus:shadow-ui-popover">
              {pickText(locale, { en: "Skip to main content", vi: "Chuyển đến nội dung chính", de: "Zum Hauptinhalt springen" })}
            </a>
            <Navbar />
            <div id="page-content" tabIndex={-1} className="flex-1">{children}</div>
            <Footer />
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
