import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
const read = vi.hoisted(() => vi.fn());
vi.mock("./server", () => ({ publicAppliedIn: read }));
import { AppliedInLinks } from "./applied-in-links";
it("shows only returned safe summaries with canonical project navigation", async () => {
  read.mockResolvedValue({
    kind: "ok",
    data: [
      {
        slug: "example",
        name: "Public project",
        summary: "Purpose",
        roleDescription: "Role",
        publishedAt: "2026-01-01",
      },
    ],
  });
  const html = renderToStaticMarkup(await AppliedInLinks({ articleSlug: "concept" }));
  expect(read).toHaveBeenCalledWith("concept");
  expect(html).toContain('href="/projects/example"');
  expect(html).toContain("성과 검증을 뜻하지 않습니다");
  expect(html).not.toContain("projectId");
});
it("omits absent or empty relations and distinguishes an unavailable service", async () => {
  for (const value of [{ kind: "not-found" }, { kind: "ok", data: [] }]) {
    read.mockResolvedValue(value);
    expect(await AppliedInLinks({ articleSlug: "concept" })).toBeNull();
  }
  read.mockResolvedValue({ kind: "unavailable" });
  expect(renderToStaticMarkup(await AppliedInLinks({ articleSlug: "concept" }))).toContain(
    "불러오지 못했습니다"
  );
});
