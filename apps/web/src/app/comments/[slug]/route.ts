import { commentPage } from "../../../lib/comment-page";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return commentPage(request, process.env);
}
