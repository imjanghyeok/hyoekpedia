import { describe, expect, it } from "vitest";
import { assetMarkdown } from "./document-assets";

describe("managed image Markdown", () => {
  it("escapes alternative text delimiters without accepting a new target", () => {
    expect(assetMarkdown("123", "a] (x) [b\\c\nnext")).toBe(
      "![a\\] (x) \\[b\\\\c next](asset:123)"
    );
  });
  it("supports explicit decorative images", () => {
    expect(assetMarkdown("123", "")).toBe("![](asset:123)");
  });
});
