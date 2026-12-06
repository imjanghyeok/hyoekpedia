import { publicSiteOrigin } from "../../lib/server-api";
export const dynamic = "force-dynamic";
export function GET() {
  return new Response(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /workspace",
      "Disallow: /api/workspace",
      "Disallow: /login",
      "Disallow: /oauth2",
      `Sitemap: ${publicSiteOrigin()}/sitemap.xml`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }
  );
}
