import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadVisual, visualExportUrl } from "./visual-download";

const id = "12345678-1234-1234-1234-123456789abc";
const path = `/api/workspace/visual-projects/${id}/revisions/1/scenes/0/export.svg`;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("visual export boundary", () => {
  it("allows only saved revision, reviewed preview and published snapshot image paths", () => {
    for (const value of [
      path,
      path.replace("export.svg", "frame.svg?timeMillis=60000"),
      `/api/workspace/visual-projects/${id}/publication/reviews/${id}/scenes/2/export.svg`,
      `/api/public/visuals/example-scene/snapshots/${id}/scenes/0/export.svg`,
    ]) {
      expect(visualExportUrl(value, "https://blog.example")).toBe("https://blog.example" + value);
    }
  });
  it("rejects external, redirect, arbitrary asset and malformed paths before fetching", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    vi.stubGlobal("window", { location: { origin: "https://blog.example" } });
    for (const value of [
      "https://evil.example/x.svg",
      "//evil.example/x.svg",
      "/api/workspace/documents",
      path + "?next=https://evil.example",
      path + "#fragment",
      path.replace("export.svg", "frame.svg?timeMillis=1&next=evil"),
      path.replace("export.svg", "frame.svg?timeMillis=-1"),
      path.replace("export.svg", "frame.svg?timeMillis=1.5"),
      path.replace("export.svg", "frame.svg?timeMillis=1&timeMillis=2"),
      path.replace("export.svg", "frame.svg?timeMillis=%31"),

      path.replace("/1/", "/0/"),
      path.replace("/scenes/0/", "/scenes/../"),
      "/uploads/scene.svg",
    ]) {
      await expect(downloadVisual(value, "svg")).rejects.toThrow();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("never downloads a login page, an unavailable image or an oversized body as SVG", async () => {
    vi.stubGlobal("window", { location: { origin: "https://blog.example" } });
    const create = vi.fn();
    vi.stubGlobal("document", { createElement: create });
    for (const response of [
      new Response("login", { status: 401 }),
      new Response("missing", { status: 404 }),
      new Response("<html>login</html>", { headers: { "Content-Type": "text/html" } }),
      new Response("x".repeat(262145), { headers: { "Content-Type": "image/svg+xml" } }),
    ]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      await expect(downloadVisual(path, "svg")).rejects.toThrow();
    }
    expect(create).not.toHaveBeenCalled();
  });
  it("uses no-store same-origin credentials, forbids redirects and releases the download URL", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { origin: "https://blog.example" } });
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml;charset=UTF-8" } })
      );
    vi.stubGlobal("fetch", fetcher);
    const anchor = { href: "", download: "", rel: "", click: vi.fn(), remove: vi.fn() };
    vi.stubGlobal("document", {
      createElement: vi.fn().mockReturnValue(anchor),
      body: { append: vi.fn() },
    });
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await downloadVisual(path, "svg");
    expect(fetcher).toHaveBeenCalledWith(
      "https://blog.example" + path,
      expect.objectContaining({
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
      })
    );
    expect(create.mock.calls[0][0]).toBeInstanceOf(Blob);
    expect(anchor.download).toBe("visual-scene.svg");
    expect(anchor.click).toHaveBeenCalledOnce();
    expect(anchor.remove).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(revoke).toHaveBeenCalledWith("blob:local");
  });
});
