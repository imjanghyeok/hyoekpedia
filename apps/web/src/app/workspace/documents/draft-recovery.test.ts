import { describe, expect, it } from "vitest";
import {
  clearRecovery,
  ownerRecoveryPrefix,
  readRecovery,
  recoveryKey,
  type RecoveryCopy,
} from "./draft-recovery";
const owner = {
  provider: "local" as const,
  providerId: "1",
  login: "owner",
  csrfHeaderName: "X-CSRF",
  csrfToken: "not-stored",
};
function storage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => data.clear(),
  };
}
const copy: RecoveryCopy = {
  version: 1,
  revision: 2,
  values: {
    type: "KNOWLEDGE",
    title: "Private title",
    summary: "",
    contentMarkdown: "Private draft",
    lifecycle: "DRAFT",
    knowledgeMaturity: "SEED",
    changeReason: "",
  },
};
describe("private tab recovery", () => {
  it("isolates provider identity and document; login renames do not orphan recovery", () => {
    expect(recoveryKey(owner, "a")).not.toBe(recoveryKey(owner, "b"));
    expect(recoveryKey(owner, "a")).not.toBe(recoveryKey({ ...owner, providerId: "2" }, "a"));
    expect(recoveryKey(owner, "a")).toBe(recoveryKey({ ...owner, login: "renamed" }, "a"));
  });
  it("restores a valid revision snapshot without credentials", () => {
    const store = storage();
    store.setItem(recoveryKey(owner, "a"), JSON.stringify(copy));
    expect(readRecovery(store, recoveryKey(owner, "a"))).toEqual(copy);
    expect(JSON.stringify(copy)).not.toContain(owner.csrfToken);
  });
  it.each([
    "bad json",
    JSON.stringify({ ...copy, version: 2 }),
    JSON.stringify({ ...copy, values: { ...copy.values, lifecycle: "ARCHIVED" } }),
  ])("removes malformed or incompatible copy", (value) => {
    const store = storage();
    const key = recoveryKey(owner, "a");
    store.setItem(key, value);
    expect(readRecovery(store, key)).toBeUndefined();
    expect(store.getItem(key)).toBeNull();
  });
  it("keeps a published document's private working copy separate from publication", () => {
    const store = storage();
    const key = recoveryKey(owner, "published");
    const working = { ...copy, values: { ...copy.values, lifecycle: "PUBLISHED" as const } };
    store.setItem(key, JSON.stringify(working));
    expect(readRecovery(store, key)).toEqual(working);
  });
  it("owner switch removes other owner drafts; logout clears all drafts only", () => {
    const store = storage();
    const current = recoveryKey(owner, "a");
    const other = recoveryKey({ ...owner, providerId: "2" }, "a");
    store.setItem(current, JSON.stringify(copy));
    store.setItem(other, JSON.stringify(copy));
    store.setItem("unrelated", "preserve");
    clearRecovery(store, ownerRecoveryPrefix(owner));
    expect(store.getItem(current)).not.toBeNull();
    expect(store.getItem(other)).toBeNull();
    clearRecovery(store);
    expect(store.getItem(current)).toBeNull();
    expect(store.getItem("unrelated")).toBe("preserve");
  });
});
