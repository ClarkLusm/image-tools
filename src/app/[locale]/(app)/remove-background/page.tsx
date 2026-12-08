import { pickText } from "@/lib/localized-text";
import { ToolLayout } from "@/app/components/layout/tool-layout";
import BreadcrumbsJsonLd from "@/app/components/seo/breadcrumbs-jsonld";
import { SITE_URL } from "@/lib/site";
import RemoveBackgroundClient from "./remove-background-client";
import {
  createPageMetadata,
  resolveSupportedLanguage,
} from "@/app/lib/metadata";
import ToolNextActions from "@/app/components/tools/tool-next-actions";
import { getToolNextActions } from "@/app/lib/tool-next-actions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  return createPageMetadata({
    locale,
    path: "/remove-background",
    title: {
      en: "Remove Background Online (Free) - Background Remover Tool",
      vi: "Xóa nền online miễn phí - Công cụ tách nền ảnh",
      de: "Hintergrund online entfernen (kostenlos) - Hintergrundentferner",
    },
    description: {
      en: "Remove background from image online free with a fast background remover tool for product photos, avatars, thumbnails, and clean PNG exports.",
      vi: "Xóa nền ảnh online miễn phí với công cụ tách nền nhanh cho ảnh sản phẩm, avatar, thumbnail và file PNG trong suốt sạch hơn.",
      de: "Hintergrund kostenlos online aus Bildern entfernen mit einem schnellen Tool für Produktfotos, Avatare, Thumbnails und saubere PNG-Exporte.",
    },
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const languageCode = resolveSupportedLanguage(locale);
  const nextActions = getToolNextActions("remove-background", languageCode);
  const tr = (en: string, vi: string, de: string) => pickText(languageCode, { en, vi, de });

  return (
    <ToolLayout
      locale={locale}
      schemaPath="/remove-background"
      title="Remove Background from Image Online"
      description={tr("Remove simple backgrounds from your images automatically. Refine the edges if needed and download a transparent PNG. Your images stay on your device.", "Tự động xóa nền đơn giản khỏi ảnh. Tinh chỉnh đường viền nếu cần rồi tải PNG trong suốt. Ảnh luôn ở trên thiết bị của bạn.", "Entferne einfache Bildhintergründe automatisch. Verfeinere bei Bedarf die Kanten und lade ein transparentes PNG herunter. Deine Bilder bleiben auf deinem Gerät.")}
      steps={[
        {
          title: "Upload Image",
          description:
            tr("Choose a JPG, PNG or WebP image up to 20 MB. Background removal starts automatically.", "Chọn ảnh JPG, PNG hoặc WebP tối đa 20 MB. Xóa nền tự động bắt đầu.", "Wähle ein JPG-, PNG- oder WebP-Bild bis 20 MB. Die Hintergrundentfernung startet automatisch."),
        },
        {
          title: "Refine Background Detection",
          description:
            tr("Compare the result with the original. Open Refine edges if needed; the preview updates automatically after adjustments.", "So sánh kết quả với ảnh gốc. Mở Tinh chỉnh đường viền nếu cần; xem trước tự cập nhật sau khi chỉnh.", "Vergleiche das Ergebnis mit dem Original. Öffne bei Bedarf die Kantenverfeinerung; die Vorschau aktualisiert sich nach Änderungen automatisch."),
        },
        {
          title: "Download Transparent PNG",
          description:
            "Export the cleaned result as PNG and continue into crop, resize, or compression if needed.",
        },
      ]}
      faqs={[
        {
          q: "What is background removal?",
          a: "Background removal is the process of separating the subject from the surrounding backdrop so the final image keeps only the person, product, or object you want to highlight. It is one of the fastest ways to make visuals feel cleaner and more professional without complex design software.",
        },
        {
          q: "How does background removal work?",
          a: tr("The tool estimates the background color from the image border and removes similar connected pixels. It runs locally and is not an AI subject-segmentation model.", "Công cụ ước lượng màu nền từ viền ảnh và xóa các điểm ảnh có màu tương tự nối với viền. Xử lý cục bộ, không phải mô hình AI phân tách chủ thể.", "Das Werkzeug schätzt die Hintergrundfarbe am Bildrand und entfernt ähnliche zusammenhängende Pixel. Es arbeitet lokal und nutzt kein KI-Modell zur Motivsegmentierung."),
        },
        {
          q: "What images work best?",
          a: tr("Images with a solid or simple background and a contrasting subject work best. Hair, shadows, transparent objects, complex scenes and foreground colors matching the background may need further editing.", "Ảnh có nền màu đơn giản và chủ thể tương phản cho kết quả tốt nhất. Tóc, bóng đổ, vật trong suốt, cảnh phức tạp và chủ thể trùng màu nền có thể cần chỉnh thêm.", "Bilder mit einfarbigem oder einfachem Hintergrund und kontrastreichem Motiv funktionieren am besten. Haare, Schatten, transparente Objekte, komplexe Szenen und ähnliche Farben können weitere Bearbeitung erfordern."),
        },
        {
          q: "Is this the same as cropping?",
          a: "No. Cropping changes the visible frame, while background removal separates foreground from background. If the subject is already isolated but framed badly, crop is the next step. If the subject needs to be cut out from its surroundings, background removal is the right tool.",
        },
        {
          q: "Are my files uploaded?",
          a: "No. This background removal flow runs locally in your browser, which makes it faster to test and easier to trust for privacy-sensitive work.",
        },
      ]}
      relatedTools={[
        { name: "Crop Image", path: "/crop-image" },
        { name: "Resize Image", path: "/resize-image" },
        { name: "Compress Image", path: "/compress-image" },
        { name: "Upscale Image", path: "/upscale-image" },
        { name: "Convert to PNG", path: "/convert-to-png" },
      ]}
    >
      <div className="space-y-10">
        <BreadcrumbsJsonLd locale={locale}
          scriptId="breadcrumbs-remove-background"
          items={[
            { name: "Home", url: `${SITE_URL}/` },
            { name: "Remove Background", url: `${SITE_URL}/remove-background` },
          ]}
        />

        <RemoveBackgroundClient />

        <ToolNextActions
          title={nextActions.title}
          description={nextActions.description}
          items={nextActions.items}
        />

        <section className="space-y-4" aria-label={tr("Background removal tips", "Mẹo xóa nền", "Tipps zur Hintergrundentfernung")}>
          <h2 className="text-2xl font-display font-bold text-foreground">{tr("Quick Background Removal Guide", "Hướng dẫn nhanh về xóa nền", "Kurzanleitung zur Hintergrundentfernung")}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            <article className="rounded-ui-lg border border-border bg-surface p-4">
              <h3 className="font-semibold">{tr("Choose a simple background", "Chọn nền đơn giản", "Einfachen Hintergrund wählen")}</h3>
              <p className="mt-2 text-sm leading-6 text-body">{tr("Product photos, logos and graphics with a contrasting solid background are good starting points. Use cutouts for consistent product listings, thumbnails, avatars or marketing graphics. Avoid relying on this color-based tool for complex portraits.", "Ảnh sản phẩm, logo và đồ họa có nền đơn sắc tương phản là lựa chọn phù hợp. Dùng ảnh tách nền cho danh mục sản phẩm đồng nhất, thumbnail, avatar hoặc đồ họa quảng cáo. Không nên phụ thuộc vào công cụ dựa trên màu này cho chân dung phức tạp.", "Produktfotos, Logos und Grafiken mit kontrastreichem einfarbigem Hintergrund eignen sich gut. Nutze Freisteller für einheitliche Produktangebote, Vorschaubilder, Avatare oder Marketinggrafiken. Für komplexe Porträts solltest du dich nicht allein auf dieses farbbasierte Werkzeug verlassen.")}</p>
            </article>
            <article className="rounded-ui-lg border border-border bg-surface p-4">
              <h3 className="font-semibold">{tr("Check the edges", "Kiểm tra đường viền", "Kanten prüfen")}</h3>
              <p className="mt-2 text-sm leading-6 text-body">{tr("Switch between white, dark and checkerboard preview backgrounds to spot unwanted halos or missing subject pixels. Preview colors never change the exported image.", "Đổi giữa nền trắng, tối và ô caro khi xem trước để phát hiện viền thừa hoặc phần chủ thể bị mất. Màu xem trước không thay đổi ảnh xuất.", "Wechsle zwischen weißem, dunklem und Schachbrett-Vorschauhintergrund, um Farbsäume oder fehlende Motivpixel zu erkennen. Vorschaufarben ändern das exportierte Bild nicht.")}</p>
            </article>
            <article className="rounded-ui-lg border border-border bg-surface p-4">
              <h3 className="font-semibold">{tr("Keep transparency", "Giữ nền trong suốt", "Transparenz erhalten")}</h3>
              <p className="mt-2 text-sm leading-6 text-body">{tr("Download PNG to keep transparency. WebP can also preserve transparency when supported. JPG uses a white background. Use the download settings only when you need a different format.", "Tải PNG để giữ nền trong suốt. WebP cũng có thể giữ nền trong suốt nếu được hỗ trợ. JPG dùng nền trắng. Chỉ mở cài đặt tải xuống khi cần đổi định dạng.", "Lade PNG herunter, um die Transparenz zu erhalten. WebP kann bei Unterstützung ebenfalls Transparenz erhalten. JPG nutzt einen weißen Hintergrund. Öffne die Download-Einstellungen nur für ein anderes Format.")}</p>
            </article>
          </div>
        </section>
      </div>
    </ToolLayout>
  );
}
