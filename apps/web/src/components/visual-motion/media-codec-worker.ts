import { GIFEncoder, quantize, applyPalette } from "gifenc";
import {
  Output,
  Mp4OutputFormat,
  StreamTarget,
  CanvasSource,
  Quality,
  canEncodeVideo,
} from "mediabunny";
import {
  MAX_MEDIA_BYTES,
  validMediaSettings,
  type MediaSettings,
} from "../../lib/media-export-contract";

let settings: MediaSettings | undefined,
  ordinal = 0,
  working = false,
  output: Output | undefined;
let gif: ReturnType<typeof GIFEncoder> | undefined,
  canvas: OffscreenCanvas | undefined,
  source: CanvasSource | undefined;
let storage: Uint8Array<ArrayBuffer> | undefined,
  extent = 0;

async function failure(reason: "unsupported" | "codec" | "limit") {
  try {
    if (output && output.state !== "finalized" && output.state !== "canceled")
      await output.cancel();
  } catch {
    /* Worker termination also releases host codec resources. */
  }
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
  storage?.fill(0);
  self.postMessage({ type: "error", reason });
  self.close();
}
self.onmessage = (event) => {
  if (working) {
    void failure("codec");
    return;
  }
  working = true;
  void handle(event.data)
    .catch((error) => failure(error instanceof RangeError ? "limit" : "codec"))
    .finally(() => {
      working = false;
    });
};
async function handle(value: unknown) {
  if (!value || typeof value !== "object") throw new Error();
  const data = value as Record<string, unknown>;
  if (data.type === "start" && !settings && validMediaSettings(data.settings)) {
    if (Object.keys(data).sort().join(",") !== "settings,type") throw new Error();
    settings = data.settings;
    if (settings.format === "gif") gif = GIFEncoder({ initialCapacity: MAX_MEDIA_BYTES });
    else {
      if (
        typeof OffscreenCanvas === "undefined" ||
        typeof VideoEncoder === "undefined" ||
        !(await canEncodeVideo("avc", {
          width: settings.width,
          height: settings.height,
          bitrate: 1_000_000,
          hardwareAcceleration: "prefer-software",
          fullCodecString: "avc1.42001f",
        }))
      ) {
        await failure("unsupported");
        return;
      }
      canvas = new OffscreenCanvas(settings.width, settings.height);
      storage = new Uint8Array(MAX_MEDIA_BYTES);
      const target = new StreamTarget(
        new WritableStream({
          write(chunk) {
            if (
              !storage ||
              !Number.isInteger(chunk.position) ||
              chunk.position < 0 ||
              chunk.position + chunk.data.byteLength > MAX_MEDIA_BYTES
            )
              throw new RangeError();
            storage.set(chunk.data, chunk.position);
            extent = Math.max(extent, chunk.position + chunk.data.byteLength);
          },
        }),
        { chunked: true, chunkSize: 64 * 1024 }
      );
      output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target });
      source = new CanvasSource(canvas, {
        codec: "avc",
        fullCodecString: "avc1.42001f",
        quality: new Quality({ bitrate: 1_000_000 }),
        hardwareAcceleration: "prefer-software",
        keyFrameInterval: 1,
        latencyMode: "quality",
      });
      output.addVideoTrack(source, { frameRate: settings.fps });
      await output.start();
    }
    self.postMessage({ type: "ready" });
    return;
  }
  if (
    Object.keys(data).sort().join(",") !== "index,rgba,type" ||
    data.type !== "frame" ||
    !settings ||
    data.index !== ordinal ||
    !(data.rgba instanceof ArrayBuffer) ||
    data.rgba.byteLength !== settings.width * settings.height * 4 ||
    ordinal >= settings.frameCount
  )
    throw new Error();
  const rgba = new Uint8ClampedArray(data.rgba);
  if (gif) {
    // Conservative full-frame LZW upper bound avoids growing the fixed 16 MiB stream.
    if (
      gif.bytesView().byteLength + Math.ceil(settings.width * settings.height * 1.6) + 2048 >
      MAX_MEDIA_BYTES
    )
      throw new RangeError();
    const palette = quantize(rgba, 256, { format: "rgb565" });
    gif.writeFrame(applyPalette(rgba, palette, "rgb565"), settings.width, settings.height, {
      palette,
      delay: 100,
      repeat: -1,
      dispose: 1,
    });
  } else {
    const context = canvas?.getContext("2d");
    if (!context || !source) throw new Error();
    context.putImageData(new ImageData(rgba, settings.width, settings.height), 0, 0);
    await source.add(ordinal / settings.fps, 1 / settings.fps);
  }
  rgba.fill(0);
  ordinal++;
  if (ordinal < settings.frameCount) {
    self.postMessage({ type: "next", index: ordinal });
    return;
  }
  let bytes: Uint8Array<ArrayBuffer>;
  if (gif) {
    gif.finish();
    bytes = gif.bytes();
  } else {
    if (!output || !storage) throw new Error();
    await output.finalize();
    bytes = storage.slice(0, extent);
    storage.fill(0);
  }
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_MEDIA_BYTES) throw new RangeError();
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
  self.postMessage({ type: "done", bytes: bytes.buffer }, { transfer: [bytes.buffer] });
  self.close();
}
