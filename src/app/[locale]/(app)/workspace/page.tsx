import { createPageMetadata } from "@/app/lib/metadata";
import { pickText } from "@/lib/localized-text";
import PersonalWorkspaceClient from "./personal-workspace-client";

const title = { en: "Personal Workspace", vi: "Không gian cá nhân", de: "Persönlicher Arbeitsbereich" };
const description = { en: "Manage favorite tools, optional local activity and saved workflow settings on this device.", vi: "Quản lý công cụ yêu thích, hoạt động tùy chọn và cấu hình quy trình trên thiết bị này.", de: "Favoriten, optionale lokale Aktivitäten und Workflow-Einstellungen auf diesem Gerät verwalten." };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return createPageMetadata({ locale, path: "/workspace", title, description, robots: { index: false, follow: true } });
}
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <main className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:py-12">
    <h1 className="ui-page-title">{pickText(locale, title)}</h1>
    <p className="text-body">{pickText(locale, description)}</p>
    <PersonalWorkspaceClient />
  </main>;
}
