import { NextRequest, NextResponse } from "next/server";
import {
  commentOrigins,
  commentPathSlug,
  eligibleCommentTerm,
  giscusConfiguration,
} from "./lib/giscus-settings";

async function commentsForRequest(request: NextRequest): Promise<string | undefined> {
  if (!giscusConfiguration(process.env) || !commentOrigins(process.env)) return undefined;
  const match = request.nextUrl.pathname.match(
    new RegExp("^/knowledge/([a-z0-9]+(?:-[a-z0-9]+)*)$")
  );
  if (!match) return undefined;
  try {
    const origin = new URL(process.env.API_ORIGIN ?? "http://localhost:8080");
    if (
      !["http:", "https:"].includes(origin.protocol) ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    )
      return undefined;
    const response = await fetch(
      `${origin.origin}/api/public/documents/${encodeURIComponent(match[1])}`,
      {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(1500),
      }
    );
    return response.ok ? eligibleCommentTerm(await response.json()) : undefined;
  } catch {
    return undefined;
  }
}

export async function proxy(request: NextRequest) {
  const origins = commentOrigins(process.env);
  const path = request.nextUrl.pathname;
  if (process.env.COMMENTS_ONLY === "true") {
    // Apply to ALL paths and methods before Next rewrites, including private API paths.
    if (
      !origins ||
      request.headers.get("host") !== new URL(origins.embed).host ||
      !commentPathSlug(path) ||
      !["GET", "HEAD"].includes(request.method)
    ) {
      return new NextResponse("Not found", {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
          "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        },
      });
    }
    return NextResponse.next();
  }
  if (path.startsWith("/playground/apps/")) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (["/visual-runtime/code-worker.js", "/visual-runtime/media-worker.js"].includes(path)) {
    if (!["GET", "HEAD"].includes(request.method))
      return new NextResponse("Not found", { status: 404 });
    const response = NextResponse.next();
    response.headers.set(
      "Content-Security-Policy",
      [
        "default-src 'none'",
        path.endsWith("code-worker.js")
          ? "script-src 'self' 'wasm-unsafe-eval'"
          : "script-src 'self'",
        "connect-src 'none'",
        "worker-src 'none'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ].join("; ")
    );
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Link", '</third-party-notices.txt>; rel="license"');
    return response;
  }
  if (path.startsWith("/comments")) return new NextResponse("Not found", { status: 404 });
  if (/^\/(api(?:\/|$)|_next\/(static|image)|favicon\.ico)/.test(path)) return NextResponse.next();
  const commentTerm = await commentsForRequest(request);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDevelopment = process.env.NODE_ENV === "development";
  const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    path.startsWith("/workspace/") ? "img-src 'self' data: blob:" : "img-src 'self' data:",
    ...(path.startsWith("/workspace/") ? ["media-src blob:"] : []),
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    ...(commentTerm ? [`frame-src ${origins!.embed}`] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDevelopment ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-knowledge-comments");
  if (commentTerm) requestHeaders.set("x-knowledge-comments", commentTerm);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = { matcher: ["/:path*"] };
