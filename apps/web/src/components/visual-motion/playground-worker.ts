import { executePlayground, type PlaygroundResult } from "./playground-runtime";
import { WASM_BASE64 } from "virtual:quickjs-wasm";
let running = false;
self.onmessage = async (event: MessageEvent<unknown>) => {
  const data = event.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return;
  const request = data as Record<string, unknown>;
  if (typeof request.runId !== "string" || !/^[-a-zA-Z0-9]{1,80}$/.test(request.runId)) return;
  if (running) {
    self.postMessage({ runId: request.runId, status: "BUSY" });
    return;
  }
  if (Object.keys(request).some((key) => !["runId", "source"].includes(key))) {
    self.postMessage({
      runId: request.runId,
      status: "INVALID_INPUT",
      output: [],
      error: "잘못된 실행 요청입니다.",
      elapsedMillis: 0,
      memoryBytes: 0,
    });
    return;
  }
  running = true;
  let result: PlaygroundResult;
  try {
    const decoded = atob(WASM_BASE64),
      bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    result = await executePlayground(request.source, bytes.buffer);
  } catch {
    result = {
      status: "BOOTSTRAP_ERROR",
      output: [],
      error: "실행 환경을 준비하지 못했습니다.",
      elapsedMillis: 0,
      memoryBytes: 0,
    };
  } finally {
    running = false;
  }
  self.postMessage({ runId: request.runId, ...result });
};
