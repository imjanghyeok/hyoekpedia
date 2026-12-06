import { publicFeedResponse } from "../../lib/public-feed-response";
export const dynamic = "force-dynamic";
export function GET() {
  return publicFeedResponse("sitemap");
}
