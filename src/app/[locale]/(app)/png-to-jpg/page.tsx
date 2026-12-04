import { redirect } from "next/navigation";
import { buildLocalePath, resolveSupportedLanguage } from "@/app/lib/metadata";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(buildLocalePath(resolveSupportedLanguage(locale), "/convert-to-jpg/png"));
}
