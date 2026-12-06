import { afterEach, expect, it, vi } from "vitest";
import { startPlayground } from "./playground-coordinator";
class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage?: (event: MessageEvent) => void;
  onerror?: (event: ErrorEvent) => void;
  onmessageerror?: () => void;
  request?: { runId: string; source: string };
  terminated = false;
  constructor(readonly url: string) {
    FakeWorker.instances.push(this);
  }
  postMessage(value: { runId: string; source: string }) {
    this.request = value;
  }
  terminate() {
    this.terminated = true;
  }
  complete(runId = this.request!.runId) {
    this.onmessage?.({
      data: {
        runId,
        status: "COMPLETED",
        output: ["3"],
        error: null,
        elapsedMillis: 1,
        memoryBytes: 16777216,
      },
    } as MessageEvent);
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  FakeWorker.instances = [];
});
it("mock transport exercises one-page lease, cancellation, stale identity and retry", async () => {
  vi.stubGlobal("Worker", FakeWorker);
  const first = startPlayground("console.log(3)");
  const worker = FakeWorker.instances[0];
  expect(worker.url).toBe("/visual-runtime/code-worker.js");
  expect((await startPlayground("console.log(4)").result).status).toBe("BUSY");
  worker.complete("wrong-id");
  expect(worker.terminated).toBe(false);
  first.cancel();
  expect((await first.result).status).toBe("CANCELLED");
  const retry = startPlayground("console.log(3)");
  worker.complete();
  FakeWorker.instances[1].complete();
  expect((await retry.result).output).toEqual(["3"]);
  expect(FakeWorker.instances.every((w) => w.terminated)).toBe(true);
});
it("mock parent watchdog kills a nonresponding worker and releases the lease", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", FakeWorker);
  const run = startPlayground("while(true){}");
  await vi.advanceTimersByTimeAsync(3000);
  expect((await run.result).status).toBe("TIME_LIMIT");
  expect(FakeWorker.instances[0].terminated).toBe(true);
  const next = startPlayground("1");
  next.cancel();
  await next.result;
  expect(vi.getTimerCount()).toBe(0);
});
it("rejects malformed responses, handles transport failure and has no Worker for invalid source", async () => {
  vi.stubGlobal("Worker", FakeWorker);
  expect((await startPlayground("").result).status).toBe("INVALID_INPUT");
  expect(FakeWorker.instances).toHaveLength(0);
  const run = startPlayground("1"),
    worker = FakeWorker.instances[0];
  worker.onmessage?.({
    data: {
      ...worker.request,
      status: "COMPLETED",
      output: ["x".repeat(1025)],
      error: null,
      elapsedMillis: 0,
      memoryBytes: 0,
    },
  } as MessageEvent);
  expect(worker.terminated).toBe(false);
  worker.onmessageerror?.();
  expect((await run.result).status).toBe("BOOTSTRAP_ERROR");
  const retry = startPlayground("1");
  retry.cancel();
  await retry.result;
});
it("handles Worker construction rejection without retaining a lease", async () => {
  vi.stubGlobal(
    "Worker",
    class {
      constructor() {
        throw new Error("blocked");
      }
    }
  );
  expect((await startPlayground("1").result).status).toBe("BOOTSTRAP_ERROR");
  expect((await startPlayground("2").result).status).toBe("BOOTSTRAP_ERROR");
});
