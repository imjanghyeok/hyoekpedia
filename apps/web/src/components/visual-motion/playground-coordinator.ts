import {
  executionFailure,
  playgroundLimits,
  validPlaygroundResult,
  validPlaygroundSource,
  type PlaygroundResult,
} from "./playground-contract";
export type PlaygroundRun = { result: Promise<PlaygroundResult>; cancel: () => void };
let lease: object | undefined,
  serial = 0;
/** One page, one selected source, one fresh Worker; no VM code is imported into the page bundle. */
export function startPlayground(source: string): PlaygroundRun {
  const immediate = (value: PlaygroundResult): PlaygroundRun => ({
    result: Promise.resolve(value),
    cancel: () => {},
  });
  if (!validPlaygroundSource(source))
    return immediate(executionFailure("INVALID_INPUT", "코드를 1~4096자 사이로 입력하세요."));
  if (lease)
    return immediate(executionFailure("BUSY", "다른 코드가 실행 중입니다. 먼저 중지하세요."));
  const token = {};
  lease = token;
  const runId = "run-" + ++serial;
  let stop = () => {};
  const result = new Promise<PlaygroundResult>((resolve) => {
    let worker: Worker | undefined,
      timer: ReturnType<typeof setTimeout> | undefined,
      settled = false;
    const finish = (value: PlaygroundResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      worker?.terminate();
      if (lease === token) lease = undefined;
      resolve(value);
    };
    stop = () => finish(executionFailure("CANCELLED", "실행을 중지했습니다."));
    try {
      worker = new Worker("/visual-runtime/code-worker.js", { type: "module" });
      worker.onmessage = (event) => {
        if (validPlaygroundResult(event.data) && event.data.runId === runId) {
          const { runId: _runId, ...response } = event.data;
          void _runId;
          finish(response);
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        finish(
          executionFailure("BOOTSTRAP_ERROR", "실행 환경을 불러오지 못했습니다. 다시 시도하세요.")
        );
      };
      worker.onmessageerror = () =>
        finish(executionFailure("BOOTSTRAP_ERROR", "실행 결과를 읽지 못했습니다."));
      timer = setTimeout(
        () => finish(executionFailure("TIME_LIMIT", "실행 준비·시간 제한을 넘었습니다.")),
        playgroundLimits.parentMillis
      );
      worker.postMessage({ runId, source });
    } catch {
      finish(
        executionFailure("BOOTSTRAP_ERROR", "이 브라우저에서 실행 환경을 준비하지 못했습니다.")
      );
    }
  });
  return { result, cancel: () => stop() };
}
