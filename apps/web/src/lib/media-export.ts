import { visualExportUrl } from "./visual-download";
import {
  mediaSettings,
  sourceFrameMillis,
  MAX_MEDIA_BYTES,
  MEDIA_TIMEOUT_MILLIS,
  MediaExportError,
  type FramePlan,
  type MediaSettings,
  type MotionFileFormat,
} from "./media-export-contract";
export { MediaExportError } from "./media-export-contract";
let occupied = false;
const savedPath =
  /^\/api\/workspace\/visual-projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/revisions\/[1-9][0-9]{0,8}\/scenes\/[0-9]{1,9}\/export\.svg$/i;
function exportBase(path: string) {
  if (!savedPath.test(path)) throw new MediaExportError("input");
  visualExportUrl(path, window.location.origin);
  return path.slice(0, -"export.svg".length);
}
export async function savedFramePlan(path: string, signal: AbortSignal): Promise<FramePlan> {
  const response = await fetch(exportBase(path) + "frame-plan", {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.status === 401 || response.status === 403) throw new MediaExportError("session");
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json"))
    throw new MediaExportError("frame");
  const text = await response.text();
  if (text.length > 4096) throw new MediaExportError("frame");
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object") throw new MediaExportError("frame");
  const plan = value as FramePlan;
  // Validate the exact supported plan before allocating browser or Worker resources.
  mediaSettings(plan, "gif", 0, Math.min(12000, plan.durationMillis));
  return plan;
}
function codecChannel(worker: Worker, signal: AbortSignal) {
  let waiting:
    | { resolve: (message: Record<string, unknown>) => void; reject: (error: unknown) => void }
    | undefined;
  const abort = () => waiting?.reject(new MediaExportError("cancelled"));
  signal.addEventListener("abort", abort);
  worker.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (!waiting) return;
    if (!data || typeof data !== "object") {
      waiting.reject(new MediaExportError("codec"));
      return;
    }
    const message = data as Record<string, unknown>;
    if (message.type === "error") {
      const reason =
        message.reason === "unsupported"
          ? "unsupported"
          : message.reason === "limit"
            ? "limit"
            : "codec";
      waiting.reject(new MediaExportError(reason));
      return;
    }
    waiting.resolve(message);
  };
  worker.onerror = () => waiting?.reject(new MediaExportError("codec"));
  worker.onmessageerror = () => waiting?.reject(new MediaExportError("codec"));
  return {
    async exchange(data: unknown, transfer: Transferable[] = []) {
      if (signal.aborted) throw new MediaExportError("cancelled");
      const message = await new Promise<Record<string, unknown>>((resolve, reject) => {
        waiting = { resolve, reject };
        worker.postMessage(data, transfer);
      });
      waiting = undefined;
      return message;
    },
    dispose() {
      waiting = undefined;
      signal.removeEventListener("abort", abort);
    },
  };
}
async function framePixels(
  url: string,
  plan: FramePlan,
  settings: MediaSettings,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  const image = new Image(),
    canvas = document.createElement("canvas");
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel);
  try {
    image.src = url;
    let abort!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      abort = () => reject(new MediaExportError("cancelled"));
      signal.addEventListener("abort", abort, { once: true });
    });
    try {
      await Promise.race([image.decode(), aborted]);
    } finally {
      signal.removeEventListener("abort", abort);
    }
    if (signal.aborted) throw new MediaExportError("cancelled");
    if (image.naturalWidth !== 1080 || image.naturalHeight !== 1920)
      throw new MediaExportError("frame");
    canvas.width = settings.width;
    canvas.height = settings.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new MediaExportError("frame");
    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      0,
      0,
      1080,
      plan.contentHeight,
      0,
      0,
      640,
      (plan.contentHeight * 640) / 1080
    );
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer;
  } catch (error) {
    if (error instanceof MediaExportError) throw error;
    throw new MediaExportError("frame");
  } finally {
    signal.removeEventListener("abort", cancel);
    image.removeAttribute("src");
    canvas.width = 0;
    canvas.height = 0;
  }
}
export async function exportMotionFile(
  path: string,
  format: MotionFileFormat,
  start: number,
  end: number,
  signal: AbortSignal,
  onProgress: (completed: number, total: number) => void
): Promise<{ file: Blob; settings: MediaSettings }> {
  if (occupied) throw new MediaExportError("busy");
  occupied = true;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) controller.abort();
  let timedOut = false,
    worker: Worker | undefined,
    channel: ReturnType<typeof codecChannel> | undefined;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, MEDIA_TIMEOUT_MILLIS);
  try {
    const plan = await savedFramePlan(path, controller.signal);
    const settings = mediaSettings(plan, format, start, end);
    worker = new Worker("/visual-runtime/media-worker.js", { type: "module" });
    channel = codecChannel(worker, controller.signal);
    const ready = await channel.exchange({ type: "start", settings });
    if (ready.type !== "ready") throw new MediaExportError("codec");
    onProgress(0, settings.frameCount);
    for (let index = 0; index < settings.frameCount; index++) {
      const frame = exportBase(path) + `frame.svg?timeMillis=${sourceFrameMillis(settings, index)}`;
      const rgba = await framePixels(
        visualExportUrl(frame, window.location.origin),
        plan,
        settings,
        controller.signal
      );
      const result = await channel.exchange({ type: "frame", index, rgba }, [rgba]);
      onProgress(index + 1, settings.frameCount);
      if (index === settings.frameCount - 1) {
        if (
          result.type !== "done" ||
          !(result.bytes instanceof ArrayBuffer) ||
          !result.bytes.byteLength ||
          result.bytes.byteLength > MAX_MEDIA_BYTES
        )
          throw new MediaExportError("codec");
        const signature = new Uint8Array(result.bytes);
        const prefix = new TextDecoder().decode(
          signature.slice(format === "gif" ? 0 : 4, format === "gif" ? 6 : 8)
        );
        if (format === "gif" ? !["GIF87a", "GIF89a"].includes(prefix) : prefix !== "ftyp")
          throw new MediaExportError("codec");
        return {
          file: new Blob([result.bytes], { type: format === "gif" ? "image/gif" : "video/mp4" }),
          settings,
        };
      }
      if (result.type !== "next" || result.index !== index + 1) throw new MediaExportError("codec");
    }
    throw new MediaExportError("codec");
  } catch (error) {
    if (timedOut) throw new MediaExportError("timeout");
    if (controller.signal.aborted) throw new MediaExportError("cancelled");
    if (error instanceof MediaExportError) throw error;
    throw new MediaExportError("codec");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    controller.abort();
    channel?.dispose();
    worker?.terminate();
    occupied = false;
  }
}
export function downloadMotionFile(file: Blob, format: MotionFileFormat) {
  const url = URL.createObjectURL(file),
    link = document.createElement("a");
  try {
    link.href = url;
    link.download = `visual-scene.${format}`;
    link.rel = "noopener";
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
