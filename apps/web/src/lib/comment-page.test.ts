import { afterEach, expect, it, vi } from "vitest";
import { commentPage } from "./comment-page";
import { commentOrigins } from "./giscus-settings";

const environment = {
  COMMENTS_ONLY: "true",
  APP_BASE_URL: "https://blog.example",
  GISCUS_EMBED_ORIGIN: "https://comments.example",
  API_ORIGIN: "http://api:8080",
  GISCUS_REPO: "owner/comments",
  GISCUS_REPO_ID: "R_123",
  GISCUS_CATEGORY: "Announcements",
  GISCUS_CATEGORY_ID: "DIC_123",
};
const term = `knowledge-${"a".repeat(64)}`;
const request = (path = "/comments/public-note", host = "comments.example") =>
  new Request(`https://${host}${path}`, { headers: { host, cookie: "owner-private-cookie" } });
afterEach(() => vi.unstubAllGlobals());

it("rejects same-host origins even with different ports and rejects unsafe deployment origins", () => {
  expect(
    commentOrigins({
      APP_BASE_URL: "http://localhost:3000",
      GISCUS_EMBED_ORIGIN: "http://localhost:3001",
    })
  ).toBeUndefined();
  for (const embed of [
    "http://comments.example",
    "https://user:pass@comments.example",
    "https://comments.example/path",
    "https://comments.example?x=1",
  ]) {
    expect(commentOrigins({ ...environment, GISCUS_EMBED_ORIGIN: embed })).toBeUndefined();
  }
  expect(
    commentOrigins({
      APP_BASE_URL: "http://localhost:23020",
      GISCUS_EMBED_ORIGIN: "http://127.0.0.1:23021",
    })
  ).toEqual({ site: "http://localhost:23020", embed: "http://127.0.0.1:23021" });
});

it("serves the official loader only in the isolated mode with cookie-free public eligibility and no callback reflection", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ indexable: true, commentTerm: term })));
  vi.stubGlobal("fetch", fetchMock);
  const response = await commentPage(
    request("/comments/public-note?giscus=SYNTHETIC_CALLBACK_SECRET"),
    environment
  );
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain('src="https://giscus.app/client.js"');
  expect(html).toContain(`data-term="${term}"`);
  expect(html).toContain('data-mapping="specific"');
  expect(html).not.toContain("SYNTHETIC_CALLBACK_SECRET");
  expect(html).not.toContain("owner-private-cookie");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("Content-Security-Policy")).toContain(
    "frame-ancestors https://blog.example"
  );
  expect(fetchMock).toHaveBeenCalledWith(
    "http://api:8080/api/public/documents/public-note",
    expect.objectContaining({ headers: { Accept: "application/json" }, cache: "no-store" })
  );
});

it("fails closed for missing settings, wrong host/mode, unlisted, private and API failures", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  for (const settings of [
    { ...environment, COMMENTS_ONLY: "false" },
    { ...environment, GISCUS_REPO: "" },
  ]) {
    expect((await commentPage(request(), settings)).status).toBe(404);
  }
  expect(
    (await commentPage(request("/comments/public-note", "blog.example"), environment)).status
  ).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
  for (const result of [
    new Response(JSON.stringify({ indexable: false, commentTerm: null })),
    new Response(null, { status: 404 }),
    new Response(null, { status: 503 }),
  ]) {
    fetchMock.mockResolvedValueOnce(result);
    const response = await commentPage(request(), environment);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(term);
  }
  fetchMock.mockRejectedValueOnce(new Error("synthetic lookup failure"));
  expect((await commentPage(request(), environment)).status).toBe(404);
});
