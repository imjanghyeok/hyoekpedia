import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { executePlayground, playgroundLimits, validPlaygroundSource } from "./playground-runtime";
const require = createRequire(import.meta.url);
async function run(source: string) {
  const file = await readFile(require.resolve("@jitl/quickjs-wasmfile-release-sync/wasm"));
  const bytes = new Uint8Array(file.byteLength);
  bytes.set(file);
  return executePlayground(source, bytes.buffer);
}
it("runs actual QuickJS calculations and finite promise jobs without host bindings", async () => {
  const r = await run(
    'console.log([3,1,2].sort((a,b)=>a-b)); Promise.resolve().then(()=>console.log("job"));'
  );
  expect(r.status).toBe("COMPLETED");
  expect(r.output).toEqual(["[1,2,3]", "job"]);
  expect(r.memoryBytes).toBeLessThanOrEqual(32 * 1024 * 1024);
  const missing = await run(
    "console.log([typeof window,typeof document,typeof fetch,typeof process,typeof require,typeof WebSocket,typeof Worker,typeof localStorage]);"
  );
  expect(missing.status).toBe("COMPLETED");
  expect(missing.output).toEqual([
    '["undefined","undefined","undefined","undefined","undefined","undefined","undefined","undefined"]',
  ]);
});
it("reports actual syntax and throw failures without dumping objects or private host state", async () => {
  const syntax = await run("const = broken");
  expect(syntax.status).toBe("EXECUTION_ERROR");
  expect(syntax.error).toContain("SyntaxError");
  const thrown = await run('throw new Error("example")');
  expect(thrown.status).toBe("EXECUTION_ERROR");
  expect(thrown.error).toContain("example");
  const hostile = await run("throw {get message(){while(true){}}};");
  expect(hostile.status).toBe("EXECUTION_ERROR");
  expect(hostile.error).toBe("[object Object]");
});
it("interrupts actual infinite loops, recursion, microtask chains and excessive guest allocations", async () => {
  for (const source of [
    "while(true){}",
    "function recurse(){recurse()} recurse();",
    "function job(){Promise.resolve().then(job)} job();",
    "new Array(100000000).fill(1)",
    '"x".repeat(500000000)',
  ]) {
    const r = await run(source);
    expect(r.status).not.toBe("COMPLETED");
    expect(r.elapsedMillis).toBeLessThan(2500);
    expect(r.memoryBytes).toBeLessThanOrEqual(32 * 1024 * 1024);
  }
}, 10000);
it("rejects oversized output before VM-to-host copying and keeps output under declared budgets", async () => {
  for (const source of [
    'console.log("x".repeat(200000))',
    "for(let i=0;i<21;i++) console.log(i);",
    'for(let i=0;i<20;i++) console.log("가".repeat(1024));',
  ]) {
    const r = await run(source);
    expect(r.status).toBe("OUTPUT_LIMIT");
    expect(r.output.length).toBeLessThanOrEqual(20);
    expect(new TextEncoder().encode(r.output.join("")).byteLength).toBeLessThanOrEqual(
      playgroundLimits.outputBytes
    );
  }
});
it("validates source length and XML-safe control/surrogate boundaries", () => {
  expect(validPlaygroundSource("")).toBe(false);
  expect(validPlaygroundSource(" ".repeat(5))).toBe(false);
  expect(validPlaygroundSource("x".repeat(4097))).toBe(false);
  expect(validPlaygroundSource("\\u0000")).toBe(true);
  expect(validPlaygroundSource(String.fromCharCode(0))).toBe(false);
  expect(validPlaygroundSource(String.fromCharCode(0xd800))).toBe(false);
  expect(validPlaygroundSource('console.log("<script>text</script>")')).toBe(true);
});

it("keeps host constructors and module imports inside the actual guest VM", async () => {
  const constructors = await run(
    'console.log(Function("return typeof fetch")());console.log(console.log.constructor("return typeof document")());console.log(Object.getPrototypeOf(console.log).constructor("return typeof process")());'
  );
  expect(constructors.status).toBe("COMPLETED");
  expect(constructors.output).toEqual(["undefined", "undefined", "undefined"]);
  const imported = await run('import("https://example.invalid/module.js");');
  expect(imported.output).toEqual([]);
  const getter = await run(
    'const e = new Error(); Object.defineProperty(e,"message",{get(){while(true){}}}); throw e;'
  );
  expect(getter.status).toBe("TIME_LIMIT");
});
