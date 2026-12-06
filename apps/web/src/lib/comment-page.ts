import {
  commentOrigins,
  commentPathSlug,
  eligibleCommentTerm,
  giscusConfiguration,
} from "./giscus-settings";

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!
  );
}

const unavailableHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

/** No request query, cookie or provider credential is read, logged or forwarded. */
export async function commentPage(
  request: Request,
  environment: Record<string, string | undefined>
): Promise<Response> {
  const origins = commentOrigins(environment);
  const configuration = giscusConfiguration(environment);
  const url = new URL(request.url);
  const slug = commentPathSlug(url.pathname);
  if (
    environment.COMMENTS_ONLY !== "true" ||
    !origins ||
    !configuration ||
    !slug ||
    request.headers.get("host") !== new URL(origins.embed).host
  ) {
    return new Response("Not found", { status: 404, headers: unavailableHeaders });
  }
  let term: string | undefined;
  try {
    const api = new URL(environment.API_ORIGIN ?? "http://localhost:8080");
    if (
      !["http:", "https:"].includes(api.protocol) ||
      api.username ||
      api.password ||
      api.pathname !== "/" ||
      api.search ||
      api.hash
    )
      throw new Error("Invalid API origin");
    const response = await fetch(`${api.origin}/api/public/documents/${slug}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) term = eligibleCommentTerm(await response.json());
  } catch {
    /* Public lookup fails closed without logging request URLs or response content. */
  }
  if (!term)
    return new Response("Comments are unavailable for this article.", {
      status: 404,
      headers: unavailableHeaders,
    });

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const articleUrl = `${origins.site}/knowledge/${slug}`;
  const attributes = {
    "data-repo": configuration.repo,
    "data-repo-id": configuration.repoId,
    "data-category": configuration.category,
    "data-category-id": configuration.categoryId,
    "data-mapping": "specific",
    "data-term": term,
    "data-strict": "1",
    "data-reactions-enabled": "0",
    "data-emit-metadata": "0",
    "data-input-position": "bottom",
    "data-theme": "preferred_color_scheme",
    "data-lang": "ko",
  };
  const settings = Object.entries(attributes)
    .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
    .join(" ");
  // Only a bounded size is sent to the parent. The official loader owns its provider session.
  const resizeScript = `if(window.parent!==window){new ResizeObserver(()=>{const height=Math.min(10000,Math.max(100,document.documentElement.scrollHeight));window.parent.postMessage({knowledgeComments:{height}},${JSON.stringify(origins.site)});}).observe(document.body);}`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="giscus:backlink" content="${escapeHtml(articleUrl)}">
<title>글의 댓글 · Knowledge OS</title><style nonce="${nonce}">body{font:16px/1.6 system-ui,sans-serif;margin:1rem auto;max-width:60rem;padding:0 1rem}.giscus-frame{width:100%;border:0}a{color:#2455a6}</style></head>
<body><main aria-label="글의 댓글"><h1>이 글의 댓글</h1><p>GitHub로 로그인한 뒤 이 글에 댓글을 작성할 수 있습니다. 본문 안에서 로그인이 막히면 별도 댓글 창을 이용해 주세요.</p>
<p><a href="${escapeHtml(articleUrl)}" rel="noreferrer">원문으로 돌아가기</a> · <a href="${escapeHtml(`${origins.embed}/comments/${slug}`)}" target="_blank" rel="noopener noreferrer">별도 댓글 창 열기</a></p>
<div class="giscus"></div><noscript>댓글 로그인과 작성에는 JavaScript가 필요합니다. 원문은 계속 읽을 수 있습니다.</noscript>
<p>댓글이 표시되지 않으면 <a href="https://github.com/${escapeHtml(configuration.repo)}/discussions" rel="noreferrer">GitHub Discussions</a>에서 확인해 주세요.</p>
</main><script nonce="${nonce}">${resizeScript}</script><script nonce="${nonce}" src="https://giscus.app/client.js" ${settings} crossorigin="anonymous" async></script></body></html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Content-Security-Policy": [
        "default-src 'none'",
        `script-src 'nonce-${nonce}' https://giscus.app/client.js`,
        `style-src 'nonce-${nonce}' https://giscus.app/default.css`,
        "frame-src https://giscus.app",
        "connect-src 'none'",
        "img-src 'none'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        `frame-ancestors ${origins.site}`,
      ].join("; "),
    },
  });
}
