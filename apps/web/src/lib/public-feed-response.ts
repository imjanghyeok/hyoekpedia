import "server-only";
import { getPublicKnowledgePage } from "./public-server";
import { publicSiteOrigin } from "./server-api";
import { discoveryDocuments, rssXml, sitemapXml } from "./public-feeds";

export async function publicFeedResponse(kind: "rss" | "sitemap"): Promise<Response> {
  try {
    const origin = publicSiteOrigin();
    const documents = await discoveryDocuments(getPublicKnowledgePage, kind === "rss");
    const xml = kind === "rss" ? rssXml(origin, documents) : sitemapXml(origin, documents);
    return new Response(xml, {
      headers: {
        "Content-Type":
          kind === "rss" ? "application/rss+xml; charset=utf-8" : "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    // No partial projection and no logging of upstream payloads or request information.
    return new Response("Public discovery is temporarily unavailable.", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "60" },
    });
  }
}
