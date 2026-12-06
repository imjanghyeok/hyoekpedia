import { expect, it } from "vitest";
import {
  celestialAppearance,
  graphSearch,
  parseSkySelection,
  skyHref,
  legacySkyDestination,
} from "./observation-query";
it("uses root-slug galaxy links and ignores superseded section/date/page inputs", () => {
  const selected = parseSkySelection({ galaxy: "sample-root" });
  expect(skyHref(selected.galaxy)).toBe("/main?galaxy=sample-root");
  expect(graphSearch(selected)).toBe("section=JOURNAL&galaxy=sample-root");
  expect(skyHref()).toBe("/main?sky=all");
  expect(graphSearch(parseSkySelection({ sky: "all" }))).toBe("section=JOURNAL&overview=true");
  expect(parseSkySelection({})).toEqual({ galaxy: undefined, overview: false });
});
it("fails closed to the public overview without echoing malformed or repeated inputs", () => {
  for (const input of [
    { galaxy: "PRIVATE-MARKER" },
    { galaxy: ["a", "b"] },
    { galaxy: "../workspace" },
    { sky: ["all", "all"] },
    { sky: "x" },
  ]) {
    const selected = parseSkySelection(input);
    expect(selected.overview).toBe(true);
    expect(selected.error).toBeTruthy();
    expect(JSON.stringify(selected)).not.toContain("PRIVATE-MARKER");
  }
  expect(celestialAppearance("sample-root")).toEqual(celestialAppearance("sample-root"));
});

it("normalizes legacy root observation links without returning unvalidated input", () => {
  expect(legacySkyDestination({})).toBeNull();
  expect(legacySkyDestination({ galaxy: "sample-root" })).toBe("/main?galaxy=sample-root");
  expect(legacySkyDestination({ sky: "all" })).toBe("/main?sky=all");
  for (const input of [
    { galaxy: ["a", "b"] },
    { galaxy: "../workspace" },
    { galaxy: "PRIVATE-MARKER" },
    { sky: "bad" },
  ])
    expect(legacySkyDestination(input)).toBe("/main?sky=all");
});
