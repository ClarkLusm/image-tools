import { releaseHealth } from "@/lib/release-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
};

export function GET() {
  // Liveness of this frontend process only: never call image-tools backend.
  return Response.json(releaseHealth(process.env.OPTIMGES_BUILD_SHA), { status: 200, headers });
}

export function HEAD() {
  return new Response(null, { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
}
