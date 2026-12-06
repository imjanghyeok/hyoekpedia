import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProjectEditor } from "./editor";
it("keeps role, period and explicit publication distinct from repository classification", () => {
  const html = renderToStaticMarkup(
    <ProjectEditor
      owner={{
        provider: "local",
        providerId: "1",
        login: "owner",
        csrfHeaderName: "X-CSRF-TOKEN",
        csrfToken: "synthetic",
      }}
    />
  );
  expect(html).toContain('for="project-role"');
  expect(html).toContain('type="date"');
  expect(html).toContain("공개 저장소라고 추정하지 않습니다");
  expect(html).toContain("공개 검토 대상");
  expect(html).toContain("프로젝트 저장");
  expect(html).not.toContain("프로젝트 발행");
});
