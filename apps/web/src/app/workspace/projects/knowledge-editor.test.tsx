import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProjectKnowledgeEditor } from "./knowledge-editor";
it("distinguishes application links from verified claims and retains recovery controls", () => {
  const html = renderToStaticMarkup(
    <ProjectKnowledgeEditor
      owner={{
        provider: "local",
        providerId: "1",
        login: "owner",
        csrfHeaderName: "X-CSRF-TOKEN",
        csrfToken: "synthetic",
      }}
      initial={{
        project: {
          id: "p",
          name: "Synthetic",
          slug: "s",
          summary: "",
          roleDescription: "Owner",
          periodStart: null,
          periodEnd: null,
          repositoryUrl: null,
          visibility: "PRIVATE",
          archived: false,
          currentRevisionNumber: 1,
          createdAt: "",
          updatedAt: "",
        },
        knowledge: [{ documentId: "missing", document: null }],
      }}
    />
  );
  expect(html).toContain("이 관계는 성과 검증이 아닙니다");
  expect(html).toContain("원본에 접근할 수 없습니다");
  expect(html).toContain("최신 저장 상태 확인");
  expect(html).not.toContain("프로젝트 발행");
});
