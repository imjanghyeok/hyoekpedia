export const playgroundLimits = Object.freeze({
  sourceCharacters: 4096,
  cpuMillis: 1000,
  parentMillis: 3000,
  heapBytes: 16 * 1024 * 1024,
  stackBytes: 512 * 1024,
  memoryPages: 512,
  outputEntries: 20,
  outputCharacters: 1024,
  outputBytes: 16 * 1024,
  pendingJobs: 64,
});
export type PlaygroundStatus =
  | "COMPLETED"
  | "EXECUTION_ERROR"
  | "TIME_LIMIT"
  | "OUTPUT_LIMIT"
  | "BOOTSTRAP_ERROR"
  | "INVALID_INPUT"
  | "BUSY"
  | "CANCELLED";
export type PlaygroundResult = {
  status: PlaygroundStatus;
  output: string[];
  error: string | null;
  elapsedMillis: number;
  memoryBytes: number;
};
export function validPlaygroundSource(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    value.length <= playgroundLimits.sourceCharacters &&
    [...value].every((char) => {
      const cp = char.codePointAt(0)!;
      return (
        cp === 9 ||
        cp === 10 ||
        cp === 13 ||
        (cp >= 32 && cp <= 0xd7ff) ||
        (cp >= 0xe000 && cp <= 0xfffd) ||
        (cp >= 0x10000 && cp <= 0x10ffff)
      );
    })
  );
}
export function executionFailure(status: PlaygroundStatus, error: string): PlaygroundResult {
  return { status, error, output: [], elapsedMillis: 0, memoryBytes: 0 };
}
export function validPlaygroundResult(
  value: unknown
): value is PlaygroundResult & { runId: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    Object.keys(v).every((k) =>
      ["runId", "status", "output", "error", "elapsedMillis", "memoryBytes"].includes(k)
    ) &&
    typeof v.runId === "string" &&
    [
      "COMPLETED",
      "EXECUTION_ERROR",
      "TIME_LIMIT",
      "OUTPUT_LIMIT",
      "BOOTSTRAP_ERROR",
      "INVALID_INPUT",
    ].includes(String(v.status)) &&
    Array.isArray(v.output) &&
    v.output.length <= playgroundLimits.outputEntries &&
    v.output.every((s) => typeof s === "string" && s.length <= playgroundLimits.outputCharacters) &&
    new TextEncoder().encode(v.output.join("")).byteLength <= playgroundLimits.outputBytes &&
    (v.error === null ||
      (typeof v.error === "string" && v.error.length <= playgroundLimits.outputCharacters)) &&
    typeof v.elapsedMillis === "number" &&
    Number.isInteger(v.elapsedMillis) &&
    v.elapsedMillis >= 0 &&
    v.elapsedMillis <= 10000 &&
    typeof v.memoryBytes === "number" &&
    Number.isInteger(v.memoryBytes) &&
    v.memoryBytes >= 0 &&
    v.memoryBytes <= 32 * 1024 * 1024
  );
}
