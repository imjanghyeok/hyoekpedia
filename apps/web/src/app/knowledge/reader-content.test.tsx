import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ReaderContent } from "./reader-content";

it("preserves sanitized API HTML and policy without requiring browser JavaScript", () => {
  const html =
    '<h2 id="section-1">Transactions</h2><pre><code>&lt;example&gt;</code></pre><table><tbody><tr><td>Cell</td></tr></tbody></table>';
  const rendered = renderToStaticMarkup(<ReaderContent html={html} policy="test-policy" />);
  expect(rendered).toContain(html);
  expect(rendered).toContain('data-rendering-policy="test-policy"');
  expect(rendered).toContain('aria-label="글 목차" hidden=""');
  expect(rendered).not.toContain("코드 복사");
});
