import { describe, expect, it } from "vitest";
import { formatMarkdown } from "./markdown-format";

describe("selection-based Markdown formatting", () => {
  it("wraps selected Unicode text without losing adjacent content", () => {
    expect(formatMarkdown("앞 지식 뒤", 2, 4, "bold")).toEqual({
      text: "앞 **지식** 뒤",
      start: 4,
      end: 6,
    });
  });
  it("inserts selected placeholders at a caret", () => {
    expect(formatMarkdown("", 0, 0, "link")).toEqual({
      text: "[link text](https://example.com)",
      start: 1,
      end: 10,
    });
  });
  it("prefixes selected lines without altering the following line", () => {
    const result = formatMarkdown("one\ntwo\nthree", 0, 8, "list");
    expect(result.text).toBe("- one\n- two\nthree");
  });
  it("adds a heading at the current line start", () => {
    expect(formatMarkdown("first\nsecond", 8, 10, "heading").text).toBe("first\n## second");
    expect(formatMarkdown("\ntext", 0, 0, "heading").text).toBe("## \ntext");
  });
  it.each([
    ["a`b", "``a`b``"],
    ["`edge`", "`` `edge` ``"],
    [" padded ", "`  padded  `"],
    ["   ", "`   `"],
  ])("preserves code-span delimiters and spaces for %s", (source, expected) => {
    expect(formatMarkdown(source, 0, source.length, "code").text).toBe(expected);
  });
  it("chooses fences longer than selected Markdown examples", () => {
    const source = "```js\nlet value = 1;\n```";
    expect(formatMarkdown(source, 0, source.length, "code").text).toBe(
      `\n\`\`\`\`\n${source}\n\`\`\`\`\n`
    );
  });
  it("keeps table selections with pipes and newlines verbatim before the inserted table", () => {
    const source = "a|b\nc";
    expect(formatMarkdown(source, 0, source.length, "table").text).toContain(
      source + "\n\n| Column | Value |"
    );
  });
  it("preserves multiline code in a fence and inserts a table", () => {
    expect(formatMarkdown("a\nb", 0, 3, "code").text).toBe("\n```\na\nb\n```\n");
    expect(formatMarkdown("Name", 0, 4, "table").text).toBe(
      "Name\n\n| Column | Value |\n| --- | --- |\n| Item | Description |\n\n"
    );
  });
});
