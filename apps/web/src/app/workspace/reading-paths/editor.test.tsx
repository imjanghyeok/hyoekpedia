import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ReadingPathEditor } from "./editor";
it("keeps keyboard reorder and saves a series without separate publication", () => {
  const html = renderToStaticMarkup(
    <ReadingPathEditor
      owner={{
        provider: "local",
        providerId: "1",
        login: "owner",
        csrfHeaderName: "X-CSRF-TOKEN",
        csrfToken: "synthetic",
      }}
      initial={{
        id: "path",
        title: "경로",
        introduction: "소개",
        audience: "개발자",
        slug: null,
        currentRevisionNumber: 1,
        publishedRevisionNumber: null,
        published: false,
        archived: false,
        publishedSteps: [],
        publicEligible: false,
        updatedAt: "now",
        steps: [
          {
            id: "a",
            title: "첫 글",
            slug: null,
            lifecycle: "DRAFT",
            visibility: "PRIVATE",
            publicEligible: false,
          },
        ],
      }}
    />
  );
  expect(html).toContain('aria-label="첫 글 위로"');
  expect(html).toContain('aria-label="첫 글 아래로"');
  expect(html).toContain("첫 글 · 미공개");
  expect(html).toContain("시리즈 저장");
  expect(html).not.toContain("검토한 경로 발행");
});
