import { ReactNode } from "react";
import Script from "next/script";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { FAQAccordion } from "@/app/components/shared/faq-accordion";
import ToolJsonLd from "@/app/components/seo/tool-jsonld";
import { getRequestLanguage } from "@/app/lib/i18n-server";
import { getToolLayoutLookup } from "@/app/lib/tool-layout-lookup";
import { resolveSupportedLanguage } from "@/app/lib/metadata";
import {
  createMessageTranslator,
  getNamespaceMessages,
} from "@/app/lib/namespace-messages";
import { localizeReactTree } from "@/app/lib/react-translation";
import { translateLookupText } from "@/app/lib/translation-lookup";

interface Step {
  title: string;
  description: string;
}

interface FAQ {
  q: string;
  a: string;
}

interface ToolLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  steps: Step[];
  faqs: FAQ[];
  relatedTools: { name: string; path: string }[];
  collapseHeaderOnActiveImage?: boolean;
  schemaPath?: string;
  locale?: string;
}

export async function ToolLayout({
  title,
  description,
  children,
  steps,
  faqs,
  relatedTools,
  collapseHeaderOnActiveImage = true,
  schemaPath,
  locale,
}: ToolLayoutProps) {
  const languageCode = locale
    ? resolveSupportedLanguage(locale)
    : await getRequestLanguage();
  const messages = await getNamespaceMessages(languageCode, "tool-layout");
  const t = createMessageTranslator(messages);
  const lookup = await getToolLayoutLookup(languageCode);
  const localizedTitle = translateLookupText(title, languageCode, lookup);
  const localizedDescription = translateLookupText(
    description,
    languageCode,
    lookup,
  );
  const localizedSteps = steps.map((step) => ({
    title: translateLookupText(step.title, languageCode, lookup),
    description: translateLookupText(step.description, languageCode, lookup),
  }));
  const localizedFaqs = faqs.map((faq) => ({
    q: translateLookupText(faq.q, languageCode, lookup),
    a: translateLookupText(faq.a, languageCode, lookup),
  }));
  const localizedRelatedTools = (relatedTools ?? []).map((tool) => ({
    name: translateLookupText(tool.name, languageCode, lookup),
    path: tool.path,
  }));
  const localizedChildren = localizeReactTree(children, languageCode, lookup);
  const faqSchema =
    localizedFaqs && localizedFaqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: localizedFaqs.map((faq) => ({
            "@type": "Question",
            name: faq.q,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.a,
            },
          })),
        }
      : null;

  return (
    <div
      className="tool-layout min-h-screen bg-background flex flex-col"
      data-collapse-header-on-active-image={
        collapseHeaderOnActiveImage ? "true" : undefined
      }
    >
      {faqSchema && (
        <Script
          id={`faq-${localizedTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}
      <ToolJsonLd
        title={localizedTitle}
        description={localizedDescription}
        steps={localizedSteps}
        locale={languageCode}
        path={schemaPath}
        scriptIdBase={`tool-${localizedTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      />
      <main className="flex-1 py-8 lg:py-12">
        <div className="mx-auto w-full max-w-[1200px] px-4 xl:px-0">
          {/* Header Section */}
          <div className="tool-layout-header mb-6 text-center md:mb-8">
            <h1 className="page-title-gradient mb-3 text-3xl font-display font-extrabold tracking-tight md:text-4xl">
              {localizedTitle}
            </h1>
            <p className="mx-auto max-w-2xl text-base text-muted-foreground">
              {localizedDescription}
            </p>
          </div>

          {/* Main Tool Area */}
          <div className="mb-14">{localizedChildren}</div>

          {/* Content Grid */}
          <div className="grid gap-12 md:grid-cols-12 lg:gap-20">
            <div className="space-y-16 md:col-span-12">
              {/* How it works */}
              <section className="mx-auto max-w-4xl">
                <h2 className="mb-8 text-center text-2xl font-display font-bold text-foreground">
                  {t("ui.howItWorks")}
                </h2>
                <div className="space-y-6">
                  {localizedSteps.map((step, index) => (
                    <div key={index} className="flex gap-4">
                      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                        {index + 1}
                      </div>
                      <div>
                        <h3 className="mb-1 text-lg font-semibold text-foreground">
                          {step.title}
                        </h3>
                        <p className="text-muted-foreground">
                          {step.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* FAQs */}
              <section className="mx-auto max-w-5xl">
                <h2 className="mb-8 text-center text-2xl font-display font-bold text-foreground">
                  {t("ui.frequentlyAskedQuestions")}
                </h2>
                <FAQAccordion items={localizedFaqs} />
              </section>

              {/* Related Tools */}
              {localizedRelatedTools.length > 0 && (
                <section className="mx-auto max-w-5xl border-t border-border pt-10">
                  <h2 className="mb-6 text-center text-xl font-display font-bold text-foreground">
                    {t("ui.relatedTools")}
                  </h2>
                  <nav
                    aria-label={t("ui.relatedTools")}
                    className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    {localizedRelatedTools.map((tool) => (
                      <Link
                        key={tool.path}
                        href={tool.path}
                        prefetch={false}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
                      >
                        <span className="truncate">{tool.name}</span>
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        />
                      </Link>
                    ))}
                  </nav>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
