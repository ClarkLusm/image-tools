import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import {routing} from "@/i18n/routing";

const localize = createMiddleware(routing);

// The root metadata image is a public, unlocalized asset without a file
// extension. Keep it out of locale rewriting, just like favicon/robots.
export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/opengraph-image") return NextResponse.next();
  return localize(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
