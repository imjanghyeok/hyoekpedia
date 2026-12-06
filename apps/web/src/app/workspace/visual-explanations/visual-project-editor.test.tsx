import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { VisualProjectEditor } from "./visual-project-editor";

describe("VisualProjectEditor", () => {
  it("renders a private editable starter scene with save and element controls", () => {
    const html = renderToStaticMarkup(
      <VisualProjectEditor
        owner={{
          provider: "local",
          providerId: "1",
          login: "owner",
          csrfHeaderName: "X-CSRF-TOKEN",
          csrfToken: "test",
        }}
      />
    );

    expect(html).toContain("그림 저장");
    expect(html).not.toContain("DNS Resolver");
    expect(html).toContain("그림 도구");
    expect(html).toContain("카드 추가");
    expect(html).toContain("장면 길이 (ms)");
    expect(html).toContain('viewBox="0 0 1080 1920"');
  });
});
