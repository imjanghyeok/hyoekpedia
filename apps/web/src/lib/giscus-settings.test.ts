import { describe, expect, it } from "vitest";
import { eligibleCommentTerm, giscusConfiguration } from "./giscus-settings";

const configured = {
  GISCUS_REPO: "example/discussions",
  GISCUS_REPO_ID: "R_123",
  GISCUS_CATEGORY: "Announcements",
  GISCUS_CATEGORY_ID: "DIC_123",
};
const term = `knowledge-${"a".repeat(64)}`;
describe("owner-controlled comment configuration", () => {
  it("requires all four coordinates and rejects unsafe or malformed values", () => {
    expect(giscusConfiguration(configured)?.repo).toBe("example/discussions");
    for (const key of Object.keys(configured))
      expect(giscusConfiguration({ ...configured, [key]: "" })).toBeUndefined();
    expect(
      giscusConfiguration({ ...configured, GISCUS_REPO: "https://evil.example/repo" })
    ).toBeUndefined();
    expect(
      giscusConfiguration({ ...configured, GISCUS_CATEGORY: "bad\ncategory" })
    ).toBeUndefined();
    expect(giscusConfiguration({ ...configured, GISCUS_REPO_ID: "<script>" })).toBeUndefined();
  });
  it("accepts only an eligible backend term, without deriving one from a slug", () => {
    expect(eligibleCommentTerm({ indexable: true, commentTerm: term })).toBe(term);
    for (const value of [null, undefined, "mutable-title", "knowledge-short"]) {
      expect(eligibleCommentTerm({ indexable: true, commentTerm: value })).toBeUndefined();
    }
    expect(eligibleCommentTerm({ indexable: false, commentTerm: term })).toBeUndefined();
  });
});
