vi.mock("./reading-paths/server", () => ({
  documentPaths: vi.fn().mockResolvedValue({ kind: "ok", data: [] }),
}));
vi.mock("./projects/applied-in-links", () => ({ AppliedInLinks: async () => null }));
vi.mock("./reading-paths/reading-path-context", () => ({ ReadingPathContext: async () => null }));
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/workspace-server", () => ({
  getWorkspaceOwner: vi.fn(),
  workspaceServerFetch: vi.fn(),
}));
vi.mock("@/lib/public-server", () => ({ getPublicKnowledgeDocument: vi.fn() }));
vi.mock("./public-shell", () => ({ PublicShell: () => <nav>Public navigation</nav> }));
vi.mock("./retry-request", () => ({ RetryRequest: () => <button>다시 시도</button> }));
vi.mock("./workspace/workspace-session", () => ({
  WorkspaceSession: () => <p>Session recovery</p>,
}));
vi.mock("./workspace/documents/workspace-dashboard", () => ({
  WorkspaceDashboard: () => <p>Document dashboard</p>,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/knowledge/test",
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import { getPublicKnowledgeDocument } from "@/lib/public-server";
import Workspace from "./workspace/page";
import Article, { generateMetadata } from "./knowledge/[slug]/page";
const owner = {
  provider: "local" as const,
  providerId: "123",
  login: "owner",
  csrfHeaderName: "X-CSRF-TOKEN",
  csrfToken: "synthetic",
};
const props = { params: Promise.resolve({ slug: "article" }) };
beforeEach(() => {
  vi.clearAllMocks();
});
it("keeps authenticated document-list failure distinct from session and empty state", async () => {
  vi.mocked(getWorkspaceOwner).mockResolvedValue(owner);
  vi.mocked(workspaceServerFetch).mockResolvedValue(new Response(null, { status: 503 }));
  const html = renderToStaticMarkup(await Workspace());
  expect(html).toContain('role="alert"');
  expect(html).toContain("다시 시도");
  expect(html).toContain("/workspace/documents/new");
  expect(html).not.toContain("Session recovery");
});
it("handles malformed document-list JSON with the same recoverable error", async () => {
  vi.mocked(getWorkspaceOwner).mockResolvedValue(owner);
  vi.mocked(workspaceServerFetch).mockResolvedValue(new Response("invalid-json"));
  expect(renderToStaticMarkup(await Workspace())).toContain("글 목록을 불러올 수 없습니다");
});
it("keeps successful empty collection as dashboard", async () => {
  vi.mocked(getWorkspaceOwner).mockResolvedValue(owner);
  vi.mocked(workspaceServerFetch).mockResolvedValue(
    Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  );
  expect(renderToStaticMarkup(await Workspace())).toContain("Document dashboard");
});
it("offers public navigation and noindex unavailable metadata rather than false 404", async () => {
  vi.mocked(getPublicKnowledgeDocument).mockResolvedValue({ kind: "unavailable" });
  const html = renderToStaticMarkup(await Article(props));
  expect(html).toContain("Public navigation");
  expect(html).toContain("다시 시도");
  expect(html).toContain("/library");
  expect(await generateMetadata(props)).toMatchObject({
    title: "글을 불러올 수 없습니다",
    robots: { index: false },
  });
});
it("retains genuine missing-document semantics", async () => {
  vi.mocked(getPublicKnowledgeDocument).mockResolvedValue({ kind: "not-found" });
  await expect(Article(props)).rejects.toThrow("NOT_FOUND");
  expect(await generateMetadata(props)).toMatchObject({ title: "Document not found" });
});
