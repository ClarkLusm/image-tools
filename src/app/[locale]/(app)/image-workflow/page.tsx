import { ToolLayout } from "@/app/components/layout/tool-layout";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { createPageMetadata } from "@/app/lib/metadata";
import { SITE_URL } from "@/lib/site";
import { pickText } from "@/lib/localized-text";
import ImageWorkflowClient from "./image-workflow-client";

const title = { en: "Image Workflow", vi: "Quy trình xử lý ảnh", de: "Bild-Workflow" };
const description = {
  en: "Resize, remove embedded metadata and convert multiple images in a single local browser workflow. Upload once and download the final results.",
  vi: "Đổi kích thước, xóa metadata nhúng và chuyển định dạng nhiều ảnh trong một quy trình chạy cục bộ. Chọn ảnh một lần và tải kết quả cuối.",
  de: "Mehrere Bilder in einem lokalen Browser-Workflow skalieren, eingebettete Metadaten entfernen und konvertieren. Einmal auswählen und Endergebnisse herunterladen.",
};
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return createPageMetadata({ locale, path: "/image-workflow", title, description });
}
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const heading = pickText(locale, title);
  return <ToolLayout locale={locale} schemaPath="/image-workflow" title={heading} description={pickText(locale, description)}
    steps={[
      { title: tr("Choose images", "Chọn ảnh", "Bilder auswählen"), description: tr("Select JPG, PNG or WebP images.", "Chọn ảnh JPG, PNG hoặc WebP.", "JPG-, PNG- oder WebP-Bilder auswählen.") },
      { title: tr("Arrange steps", "Sắp xếp bước", "Schritte anordnen"), description: tr("Set the operations in the order you want.", "Đặt thao tác theo thứ tự mong muốn.", "Vorgänge in der gewünschten Reihenfolge festlegen.") },
      { title: tr("Run and export", "Chạy và xuất ảnh", "Ausführen und exportieren"), description: tr("Download the final files or a ZIP.", "Tải tệp cuối hoặc ZIP.", "Enddateien oder ZIP herunterladen.") },
    ]}
    faqs={[{ q: tr("Are images sent to a server?", "Ảnh có được gửi lên máy chủ không?", "Werden Bilder an einen Server gesendet?"), a: tr("This workflow runs locally in the browser. Only the step configuration can be saved on this device.", "Quy trình này chạy cục bộ trong trình duyệt. Chỉ cấu hình bước có thể được lưu trên thiết bị.", "Dieser Workflow läuft lokal im Browser. Nur die Schritteinstellungen können auf diesem Gerät gespeichert werden.") }]}
    relatedTools={[{ name: "Resize Image", path: "/resize-image" }, { name: "Convert to JPG", path: "/convert-to-jpg" }]}>
    <BreadcrumbsJsonLd locale={locale} scriptId="breadcrumbs-image-workflow" items={[{ name: "Home", url: SITE_URL + "/" }, { name: heading, url: SITE_URL + "/image-workflow" }]} />
    <ImageWorkflowClient />
  </ToolLayout>;
}
