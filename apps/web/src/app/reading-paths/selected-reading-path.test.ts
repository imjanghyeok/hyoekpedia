import { expect, it } from "vitest";
import { selectedReadingPath } from "./selected-reading-path";
const paths = [
  {
    slug: "series",
    title: "Series",
    introduction: "",
    audience: "",
    publishedAt: "",
    updatedAt: "",
    steps: ["first", "middle", "last"].map((slug, position) => ({
      slug,
      position,
      title: slug,
      summary: null,
    })),
  },
];
it("reserves only neighbours of an explicit eligible membership", () => {
  expect(selectedReadingPath(paths, "middle", "series")?.position).toBe(1);
  for (const selection of [undefined, "missing", "../series"])
    expect(selectedReadingPath(paths, "middle", selection)).toBeUndefined();
  expect(selectedReadingPath([], "middle", "series")).toBeUndefined();
  expect(selectedReadingPath(paths, "outside", "series")).toBeUndefined();
});
