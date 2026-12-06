import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProjectView } from "./project-view";
it("links to the project repository and related published articles", () => {
  const html = renderToStaticMarkup(
    <ProjectView
      project={{
        slug: "synthetic",
        name: "Synthetic",
        summary: "Fixture only",
        roleDescription: "Owner role",
        periodStart: null,
        periodEnd: null,
        repositoryUrl: "https://github.com/synthetic/project",
        knowledge: [{ kind: "KNOWLEDGE", title: "적용 개념", url: "/knowledge/concept" }],
        publishedAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      }}
    />
  );
  expect(html).toContain('href="https://github.com/synthetic/project"');
  expect(html).toContain('referrerPolicy="no-referrer"');
  expect(html).not.toContain("sourceId");
  expect(html).toContain("적용한 지식");
  expect(html).toContain('href="/knowledge/concept"');
});
