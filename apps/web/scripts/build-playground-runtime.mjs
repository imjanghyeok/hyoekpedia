import { build } from "esbuild";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const packages = [
  "quickjs-emscripten-core",
  "@jitl/quickjs-ffi-types",
  "@jitl/quickjs-wasmfile-release-sync",
];
const expectedSha = "105c3bed22d457e43e3d1c3c1c6959fda62a8fe06f0fc8a985303c3a2be72232";
const manifest = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
const licenses = [await readFile(path.join(root, "LICENSE"), "utf8")];
for (const name of packages) {
  const installed = JSON.parse(
    await readFile(path.join(root, "node_modules", name, "package.json"), "utf8")
  );
  if (
    installed.version !== "0.32.0" ||
    manifest.dependencies[name] !== installed.version ||
    lock.packages["node_modules/" + name]?.version !== installed.version
  )
    throw new Error("Pinned VM version mismatch: " + name);
  const license = await readFile(path.join(root, "node_modules", name, "LICENSE"), "utf8");
  if (
    !/copyright/i.test(license) ||
    !license.includes("Permission is hereby granted") ||
    license.includes("*/")
  )
    throw new Error("VM notice cannot be embedded: " + name);
  licenses.push(name + " 0.32.0\n" + license);
}
const wasm = await readFile(require.resolve("@jitl/quickjs-wasmfile-release-sync/wasm"));
if (createHash("sha256").update(wasm).digest("hex") !== expectedSha)
  throw new Error("Unexpected QuickJS WASM binary");
const compiled = await WebAssembly.compile(wasm);
const memories = WebAssembly.Module.imports(compiled).filter((i) => i.kind === "memory");
if (memories.length !== 1 || memories[0].module !== "a" || memories[0].name !== "a")
  throw new Error("WASM memory import contract changed");
const output = path.join(root, "public/visual-runtime/code-worker.js");
await mkdir(path.dirname(output), { recursive: true });
await build({
  entryPoints: [path.join(root, "src/components/visual-motion/playground-worker.ts")],
  outfile: output,
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2022",
  conditions: ["browser"],
  minify: true,
  sourcemap: false,
  legalComments: "inline",
  banner: {
    js:
      "/*! Hyeokpedia isolated JavaScript runtime. Licenses also at /third-party-notices.txt.\n" +
      licenses.join("\n") +
      "*/",
  },
  plugins: [
    {
      name: "embedded-bounded-wasm",
      setup(b) {
        b.onResolve({ filter: /^virtual:quickjs-wasm$/ }, () => ({
          path: "bounded-wasm",
          namespace: "vm-bytes",
        }));
        b.onLoad({ filter: /.*/, namespace: "vm-bytes" }, () => ({
          contents: "export const WASM_BASE64=" + JSON.stringify(wasm.toString("base64")) + ";",
          loader: "js",
        }));
      },
    },
  ],
});
const bytes = await readFile(output);
if (bytes.byteLength > 2 * 1024 * 1024) throw new Error("Worker exceeds bounded distribution size");
await writeFile(
  path.join(root, "public/visual-runtime/code-worker-manifest.json"),
  JSON.stringify(
    {
      runtime: "QuickJS",
      version: "0.32.0",
      wasmSha256: expectedSha,
      workerSha256: createHash("sha256").update(bytes).digest("hex"),
      workerBytes: bytes.byteLength,
      sourceMap: false,
      memoryInitialPages: 256,
      memoryMaximumPages: 512,
    },
    null,
    2
  ) + "\n"
);
console.log(
  "Built isolated QuickJS Worker (" +
    bytes.byteLength +
    " bytes); embedded upstream notices and pinned WASM."
);
