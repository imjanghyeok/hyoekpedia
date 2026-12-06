export type VisualFileFormat = "svg" | "png";
export class VisualDownloadError extends Error {
  constructor(public readonly reason: "unavailable" | "session" | "conversion") {
    super(reason);
  }
}

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const scene = "/scenes/[0-9]{1,9}/export\\.svg";
const framePath = new RegExp(
  `^/api/workspace/visual-projects/${uuid}/revisions/[1-9][0-9]{0,8}/scenes/[0-9]{1,9}/frame\\.svg\\?timeMillis=(?:0|[1-9][0-9]{0,4})$`,
  "i"
);
const allowedPaths = [
  new RegExp(`^/api/workspace/visual-projects/${uuid}/revisions/[1-9][0-9]{0,8}${scene}$`, "i"),
  new RegExp(`^/api/workspace/visual-projects/${uuid}/publication/reviews/${uuid}${scene}$`, "i"),
  new RegExp(`^/api/public/visuals/[a-z0-9]+(?:-[a-z0-9]+)*/snapshots/${uuid}${scene}$`, "i"),
];

/** Accept only application-owned SVG endpoints. Never fetch arbitrary image URLs. */
export function visualExportUrl(path: string, origin: string): string {
  if (
    path.length > 512 ||
    (!allowedPaths.some((pattern) => pattern.test(path)) && !framePath.test(path))
  ) {
    throw new VisualDownloadError("unavailable");
  }
  const url = new URL(path, origin);
  if (url.origin !== new URL(origin).origin || !["http:", "https:"].includes(url.protocol)) {
    throw new VisualDownloadError("unavailable");
  }
  return url.href;
}

async function svgFile(url: string): Promise<Blob> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 401 || response.status === 403) throw new VisualDownloadError("session");
  if (
    !response.ok ||
    response.headers.get("Content-Type")?.split(";")[0].trim() !== "image/svg+xml"
  ) {
    throw new VisualDownloadError("unavailable");
  }
  const file = await response.blob();
  if (!file.size || file.size > 262144) throw new VisualDownloadError("unavailable");
  return file;
}

/** Decode the authorized same-origin image directly, preserving the SVG response CSP. */
async function pngFile(url: string): Promise<Blob> {
  const image = new Image();
  const canvas = document.createElement("canvas");
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const conversion = async () => {
      image.src = url;
      await image.decode();
      if (image.naturalWidth !== 1080 || image.naturalHeight !== 1920) {
        throw new VisualDownloadError("conversion");
      }
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new VisualDownloadError("conversion");
      context.drawImage(image, 0, 0);
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (file) => (file ? resolve(file) : reject(new VisualDownloadError("conversion"))),
          "image/png"
        );
      });
    };
    return await Promise.race([
      conversion(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new VisualDownloadError("conversion")), 30_000);
      }),
    ]);
  } catch {
    throw new VisualDownloadError("conversion");
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    image.removeAttribute("src");
    canvas.width = 0;
    canvas.height = 0;
  }
}

function save(file: Blob, format: VisualFileFormat) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  try {
    anchor.href = url;
    anchor.download = `visual-scene.${format}`;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Keep bytes available while the browser accepts the download, then release them.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export async function downloadVisual(path: string, format: VisualFileFormat): Promise<void> {
  const url = visualExportUrl(path, window.location.origin);
  const file = format === "svg" ? await svgFile(url) : await pngFile(url);
  save(file, format);
}
