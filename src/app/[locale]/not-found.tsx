import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";

export default async function NotFoundPage() {
  const locale = await getLocale();

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
      <p className="mb-3 rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">
        404
      </p>
      <h1 className="mb-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        {pickText(locale, {
          en: "Page not found",
          vi: "Không tìm thấy trang",
          de: "Seite nicht gefunden",
        })}
      </h1>
      <p className="mb-8 max-w-md text-base text-body">
        {pickText(locale, {
          en: "The page you are looking for does not exist or may have been moved. Try one of our image tools below.",
          vi: "Trang bạn đang tìm không tồn tại hoặc đã được di chuyển. Hãy thử một trong các công cụ ảnh bên dưới.",
          de: "Die gesuchte Seite existiert nicht oder wurde verschoben. Probiere eines unserer Bildtools unten aus.",
        })}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/" className={buttonVariants({ variant: "primary" })}>
          {pickText(locale, {
            en: "Back to home",
            vi: "Về trang chủ",
            de: "Zur Startseite",
          })}
        </Link>
        <Link href="/compress-image" className={buttonVariants({ variant: "secondary" })}>
          {pickText(locale, {
            en: "Compress Image",
            vi: "Nén ảnh",
            de: "Bild komprimieren",
          })}
        </Link>
        <Link href="/resize-image" className={buttonVariants({ variant: "secondary" })}>
          {pickText(locale, {
            en: "Resize Image",
            vi: "Đổi kích thước ảnh",
            de: "Bildgröße ändern",
          })}
        </Link>
      </div>
    </main>
  );
}
