import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const term = `knowledge-${"a".repeat(64)}`;
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("COMMENTS_ONLY", "false");
  vi.stubEnv("APP_BASE_URL", "https://site.example");
  vi.stubEnv("GISCUS_EMBED_ORIGIN", "https://comments.example");
  vi.stubEnv("API_ORIGIN", "http://api.example");
  vi.stubEnv("GISCUS_REPO", "example/discussions");
  vi.stubEnv("GISCUS_REPO_ID", "R_123");
  vi.stubEnv("GISCUS_CATEGORY", "Announcements");
  vi.stubEnv("GISCUS_CATEGORY_ID", "DIC_123");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

it("adds only exact giscus sources for eligible public details and strips a caller-supplied eligibility header", async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ indexable: true, commentTerm: term })));
  const result = await proxy(
    new NextRequest("http://site.example/knowledge/public-note", {
      headers: { cookie: "private-session", "x-knowledge-comments": "forged" },
    })
  );
  const policy = result.headers.get("Content-Security-Policy")!;
  expect(policy).not.toContain("https://giscus.app/client.js");
  expect(policy).not.toContain("https://giscus.app/default.css");
  expect(policy).toContain("frame-src https://comments.example");
  expect(policy).not.toContain("github.com");
  expect(policy).toContain("connect-src 'self';");
  expect(result.headers.get("x-middleware-request-x-knowledge-comments")).toBe(term);
  expect(fetchMock).toHaveBeenCalledWith(
    "http://api.example/api/public/documents/public-note",
    expect.objectContaining({ headers: { Accept: "application/json" }, cache: "no-store" })
  );
});

it("does not fetch or expand policy when config is missing or the route is not a native detail", async () => {
  for (const path of ["/", "/library", "/journal", "/workspace", "/knowledge/note/revisions"]) {
    const response = await proxy(new NextRequest(`http://site.example${path}`));
    expect(response.headers.get("Content-Security-Policy")).not.toContain("giscus.app");
  }
  vi.stubEnv("GISCUS_CATEGORY_ID", "");
  const response = await proxy(new NextRequest("http://site.example/knowledge/public-note"));
  expect(response.headers.get("Content-Security-Policy")).not.toContain("giscus.app");
  vi.stubEnv("GISCUS_CATEGORY_ID", "DIC_123");
  vi.stubEnv("GISCUS_REPO", "https://not-a-repository.example");
  const malformed = await proxy(new NextRequest("http://site.example/knowledge/public-note"));
  expect(malformed.headers.get("Content-Security-Policy")).not.toContain("giscus.app");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("fails closed for unlisted, private/missing and provider lookup errors", async () => {
  for (const response of [
    new Response(JSON.stringify({ indexable: false, commentTerm: null })),
    new Response(null, { status: 404 }),
    new Response(null, { status: 503 }),
  ]) {
    fetchMock.mockResolvedValueOnce(response);
    const result = await proxy(
      new NextRequest("http://site.example/knowledge/hidden", {
        headers: { "x-knowledge-comments": term },
      })
    );
    expect(result.headers.get("Content-Security-Policy")).not.toContain("giscus.app");
    expect(result.headers.get("x-middleware-request-x-knowledge-comments")).toBeNull();
  }
  fetchMock.mockRejectedValueOnce(new Error("network unavailable"));
  expect(
    (await proxy(new NextRequest("http://site.example/knowledge/public-note"))).headers.get(
      "Content-Security-Policy"
    )
  ).not.toContain("giscus.app");
});

it("isolated instance rejects every non-wrapper route and mutation before API rewrites", async () => {
  vi.stubEnv("COMMENTS_ONLY", "true");
  for (const path of [
    "/",
    "/workspace",
    "/api/workspace/owner",
    "/api/owner/login",
    "/_next/static/app.js",
    "/comments/invalid_slug",
    "/comments/note/extra",
  ]) {
    const result = await proxy(
      new NextRequest(`https://comments.example${path}`, {
        headers: { host: "comments.example", "next-router-prefetch": "1" },
      })
    );
    expect(result.status).toBe(404);
  }
  expect(
    (
      await proxy(
        new NextRequest("https://comments.example/comments/note", {
          method: "POST",
          headers: { host: "comments.example" },
        })
      )
    ).status
  ).toBe(404);
  expect(
    (
      await proxy(
        new NextRequest("https://comments.example/comments/note", {
          headers: { host: "site.example" },
        })
      )
    ).status
  ).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("scopes WASM permission to the trusted Worker and keeps every page without eval permission", async () => {
  const worker = await proxy(new NextRequest("https://site.example/visual-runtime/code-worker.js"));
  const policy = worker.headers.get("Content-Security-Policy")!;
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(policy).toContain("connect-src 'none'");
  expect(policy).toContain("worker-src 'none'");
  expect(worker.headers.get("Cache-Control")).toBe("no-store");
  expect(worker.headers.get("Link")).toContain('rel="license"');
  vi.stubEnv("NODE_ENV", "production");
  const page = await proxy(new NextRequest("https://site.example/knowledge/article"));
  const csp = page.headers.get("Content-Security-Policy")!;
  expect(csp).toContain("worker-src 'self'");
  expect(csp).not.toContain("unsafe-eval");
  expect(csp).not.toContain("wasm-unsafe-eval");
  vi.stubEnv("COMMENTS_ONLY", "true");
  expect(
    (
      await proxy(
        new NextRequest("https://comments.example/visual-runtime/code-worker.js", {
          headers: { host: "comments.example" },
        })
      )
    ).status
  ).toBe(404);
});
