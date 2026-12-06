import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { InteractionTargets, InteractionText } from "./visual-interactions";
const items = [
  {
    x: 80,
    y: 300,
    width: 220,
    height: 140,
    label: "Browser",
    explanation: "<script>alert(1)</script> & plain text",
  },
];
it("keeps all approved explanations available without JavaScript and escapes author text", () => {
  const html = renderToStaticMarkup(
    <InteractionText items={items} selected={null} onClose={() => {}} panelId="details" />
  );
  expect(html).toContain("<details>");
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; plain text");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<button");
});
it("uses approved geometry for keyboard accessible explanation targets", () => {
  const html = renderToStaticMarkup(
    <InteractionTargets items={items} selected={0} onSelect={() => {}} panelId="details" />
  );
  expect(html).toContain('aria-label="');
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain('aria-controls="details"');
  expect(html).toContain("left:7.4074074074074066%");
  expect(html).not.toContain("alert(1)");
});
