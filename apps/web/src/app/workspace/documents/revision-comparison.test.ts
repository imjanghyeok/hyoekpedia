import { describe, expect, it } from "vitest";
import { compareRevisionLines } from "./revision-comparison";
describe("saved revision comparison", () => {
  it("distinguishes additions and removals with repeated unchanged lines", () => {
    expect(compareRevisionLines("A\nA\nold\nZ", "A\nA\nnew\nZ")).toEqual([
      { kind: "same", text: "A" },
      { kind: "same", text: "A" },
      { kind: "removed", text: "old" },
      { kind: "added", text: "new" },
      { kind: "same", text: "Z" },
    ]);
  });
  it("keeps markup as text and bounds quadratic work for long articles", () => {
    expect(compareRevisionLines("<script>", "<img>")?.map((line) => line.text)).toEqual([
      "<script>",
      "<img>",
    ]);
    expect(compareRevisionLines(Array(501).fill("x").join("\n"), "short")).toBeUndefined();
  });
});
