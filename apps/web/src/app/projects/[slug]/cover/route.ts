import { serverApiOrigin } from "@/lib/server-api";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const response = await fetch(
      `${serverApiOrigin()}/api/public/projects/${encodeURIComponent(slug)}/cover`,
      { cache: "no-store" }
    );
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!response.ok || !type || !["image/png", "image/jpeg", "image/webp"].includes(type))
      return new Response(null, {
        status: response.status === 404 ? 404 : 502,
        headers: { "Cache-Control": "no-store" },
      });
    return new Response(response.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
