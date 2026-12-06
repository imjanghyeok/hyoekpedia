import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
} from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";

import {
  playgroundLimits,
  validPlaygroundSource,
  type PlaygroundResult,
} from "./playground-contract";
export { playgroundLimits, validPlaygroundSource } from "./playground-contract";
export type { PlaygroundResult } from "./playground-contract";
/** Preflight VM string length before copying into the host; never dump an authored object. */
function boundedString(context: QuickJSContext, handle: QuickJSHandle) {
  if (context.typeof(handle) !== "string") return null;
  const length = context.getProp(handle, "length");
  try {
    const count = context.getNumber(length);
    return Number.isInteger(count) && count >= 0 && count <= playgroundLimits.outputCharacters
      ? context.getString(handle)
      : null;
  } finally {
    length.dispose();
  }
}
const consoleSetup = `(() => {
  "use strict";
  const write=globalThis.__kosLog, toString=String, serialize=JSON.stringify, freeze=Object.freeze;
  delete globalThis.__kosLog;
  globalThis.console=freeze({log:(...values)=>{
    if(values.length>20) throw new Error("OUTPUT_LIMIT");
    write(values.map(value=>{
      if(typeof value==="string") return value;
      try {return serialize(value)??toString(value);} catch {return toString(value);}
    }).join(" "));
  }});
})()`;
const errorFormatter = `((toString, ErrorType) => err => {
  try {return err instanceof ErrorType ? toString(err.name)+": "+toString(err.message) : toString(err);}
  catch {return "Execution error";}
})(String, Error)`;

/** Guest code lives only in QuickJS/WASM. Callers must also enforce the parent Worker deadline. */
export async function executePlayground(
  source: unknown,
  wasmBinary: ArrayBuffer
): Promise<PlaygroundResult> {
  const start = performance.now();
  const result: PlaygroundResult = {
    status: "INVALID_INPUT",
    output: [],
    error: null,
    elapsedMillis: 0,
    memoryBytes: 0,
  };
  if (!validPlaygroundSource(source))
    return { ...result, error: "코드는 1~4096자 사이의 일반 텍스트로 입력하세요." };
  try {
    const memory = new WebAssembly.Memory({ initial: 256, maximum: playgroundLimits.memoryPages });
    // The pinned Emscripten loader supports print callbacks beyond the ffi options type.
    const quietLoader = { wasmMemory: memory, print: () => {}, printErr: () => {} };
    const vmModule = await newQuickJSWASMModuleFromVariant(
      newVariant(variant, {
        wasmBinary,
        wasmMemory: memory,
        log: () => {},
        emscriptenModule: quietLoader,
      })
    );
    if (vmModule.getWasmMemory() !== memory) throw new Error("Memory injection unavailable");
    const runtime = vmModule.newRuntime();
    runtime.setMemoryLimit(playgroundLimits.heapBytes);
    runtime.setMaxStackSize(playgroundLimits.stackBytes);
    let interrupted = false,
      outputExceeded = false,
      outputBytes = 0;
    const deadline = Date.now() + playgroundLimits.cpuMillis;
    runtime.setInterruptHandler(() => {
      if (Date.now() > deadline) {
        interrupted = true;
        return true;
      }
      return false;
    });
    const context = runtime.newContext();
    let format: QuickJSHandle | undefined;
    try {
      const log = context.newFunction("__kosLog", (value) => {
        const text = value ? boundedString(context, value) : null;
        const bytes = text === null ? 0 : new TextEncoder().encode(text).byteLength;
        if (
          text === null ||
          result.output.length >= playgroundLimits.outputEntries ||
          outputBytes + bytes > playgroundLimits.outputBytes
        ) {
          outputExceeded = true;
          throw new Error("OUTPUT_LIMIT");
        }
        outputBytes += bytes;
        result.output.push(text);
      });
      context.setProp(context.global, "__kosLog", log);
      log.dispose();
      const setup = context.evalCode(consoleSetup, "runtime.js");
      if (setup.error) {
        setup.error.dispose();
        throw new Error("Console setup failed");
      }
      setup.value.dispose();
      const formatter = context.evalCode(errorFormatter, "runtime.js");
      if (formatter.error) {
        formatter.error.dispose();
        throw new Error("Error formatter setup failed");
      }
      format = formatter.value;
      const execution = context.evalCode(source, "example.js");
      result.status = "COMPLETED";
      if (execution.error) {
        result.status = "EXECUTION_ERROR";
        if (!interrupted && !outputExceeded) {
          const formatted = context.callFunction(format, context.undefined, execution.error);
          if (formatted.error) formatted.error.dispose();
          else {
            result.error = boundedString(context, formatted.value);
            formatted.value.dispose();
          }
        }
        execution.error.dispose();
      } else execution.value.dispose();
      let jobs = 0;
      while (
        result.status === "COMPLETED" &&
        !interrupted &&
        !outputExceeded &&
        runtime.hasPendingJob()
      ) {
        if (jobs++ >= playgroundLimits.pendingJobs) {
          result.status = "TIME_LIMIT";
          break;
        }
        const pending = runtime.executePendingJobs(1);
        if (pending.error) {
          pending.error.dispose();
          result.status = "EXECUTION_ERROR";
          result.error = "비동기 작업 중 오류가 발생했습니다.";
        } else pending.dispose();
      }
      if (interrupted) result.status = "TIME_LIMIT";
      else if (outputExceeded) result.status = "OUTPUT_LIMIT";
      if (result.status === "TIME_LIMIT")
        result.error = "실행 시간 또는 작업 수 제한을 넘었습니다.";
      else if (result.status === "OUTPUT_LIMIT") result.error = "출력 개수·길이 제한을 넘었습니다.";
      else if (result.status === "EXECUTION_ERROR" && !result.error)
        result.error = "실행에 실패했습니다. 코드와 실행·메모리 제한을 확인하세요.";
    } finally {
      format?.dispose();
      context.dispose();
      runtime.dispose();
      result.memoryBytes = memory.buffer.byteLength;
    }
  } catch {
    result.status = "BOOTSTRAP_ERROR";
    result.error = "실행 환경을 준비하지 못했습니다. 다시 시도하세요.";
  }
  result.elapsedMillis = Math.round(performance.now() - start);
  return result;
}
