import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const primaryPackages = [
  ["gifenc", "LICENSE.md"],
  ["mediabunny", "LICENSE"],
  ["react", "LICENSE"],
  ["react-dom", "LICENSE"],
  ["next", "license.md"],
  ["quickjs-emscripten-core", "LICENSE"],
  ["@jitl/quickjs-ffi-types", "LICENSE"],
  ["@jitl/quickjs-wasmfile-release-sync", "LICENSE"],
];
const requiredCompiled = ["react/LICENSE", "react-dom/LICENSE", "scheduler/LICENSE"];
const noticeFile = /^(license|licence|notice|copying)(\.(md|txt))?$/i;

async function json(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

async function findNotices(directory, prefix = "") {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      found.push(...(await findNotices(path.join(directory, entry.name), relative)));
    } else if (entry.isFile() && noticeFile.test(entry.name)) {
      found.push(relative);
    }
  }
  return found.sort();
}

export async function collectNotices(webRoot) {
  const manifest = await json(path.join(webRoot, "package.json"));
  const lock = await json(path.join(webRoot, "package-lock.json"));
  const notices = [];
  for (const [name, licenseName] of primaryPackages) {
    const installed = await json(path.join(webRoot, "node_modules", name, "package.json"));
    const lockedVersion = lock.packages?.[`node_modules/${name}`]?.version;
    if (installed.version !== manifest.dependencies[name] || installed.version !== lockedVersion) {
      throw new Error(`License collection version mismatch: ${name}; run npm ci.`);
    }
    notices.push({ name, version: installed.version, file: `${name}/${licenseName}` });
  }
  const compiledRoot = path.join(webRoot, "node_modules/next/dist/compiled");
  const compiledFiles = await findNotices(compiledRoot);
  for (const required of requiredCompiled) {
    if (!compiledFiles.includes(required)) {
      throw new Error(`Required bundled license missing: next/dist/compiled/${required}`);
    }
  }
  const nextVersion = notices.find((notice) => notice.name === "next").version;
  for (const relative of compiledFiles) {
    notices.push({
      name: `next/dist/compiled/${relative}`,
      version: `bundled with Next.js ${nextVersion}`,
      file: `next/dist/compiled/${relative}`,
    });
  }
  const sections = [];
  for (const notice of notices) {
    const bytes = await readFile(path.join(webRoot, "node_modules", notice.file));
    const text = bytes.toString("utf8");
    if (!text.trim()) throw new Error(`Empty third-party notice: ${notice.file}`);
    if (
      primaryPackages.some(([name]) => name === notice.name && name !== "mediabunny") &&
      (!/copyright/i.test(text) ||
        !text.includes("Permission is hereby granted") ||
        !/The above copyright notice and this permission notice shall be included in all\s+copies or substantial portions of the Software\./.test(
          text
        ) ||
        !text.includes("THE SOFTWARE IS PROVIDED"))
    ) {
      throw new Error(`Incomplete MIT notice: ${notice.file}`);
    }
    if (notice.name === "mediabunny") {
      if (!text.includes("Mozilla Public License Version 2.0") || !text.includes("3.2. Distribution of Executable Form")) {
        throw new Error("Incomplete MPL notice: " + notice.file);
      }
      sections.push("Mediabunny is unmodified MPL-2.0. Preferred Source Code Form (same version) is available at /third-party-sources/mediabunny-" + notice.version + ".tgz; original src/ and LICENSE are included. You may obtain and use the source under MPL-2.0. This does not relicense the larger application or its articles.");
    }
    notice.sha256 = createHash("sha256").update(bytes).digest("hex");
    // Preserve the upstream text, including embedded notices and original copyright.
    sections.push(
      `\n${"=".repeat(72)}\n${notice.name}\nVersion: ${notice.version}\nSource in installed package: ${notice.file}\nSHA-256: ${notice.sha256}\n${"-".repeat(72)}\n${text}`
    );
  }
  const ownLicense = await readFile(path.join(webRoot, "LICENSE"), "utf8");
  if (!ownLicense.includes("Permission is hereby granted") || !ownLicense.includes("Copyright")) {
    throw new Error("Project MIT notice missing or incomplete");
  }
  sections.unshift(
    "\nHyeokpedia original program code — MIT (articles/assets/third-party code excluded)\n" +
      ownLicense
  );
  const text =
    "Hyeokpedia — third-party JavaScript notices\n\n" +
    "This file preserves upstream notices for React, React DOM, Next.js, QuickJS and\n" +
    "the license/notice files shipped in Next.js dist/compiled. Some included\n" +
    "components may be build-time or server-only; this is not a complete SBOM.\n" +
    "These licenses apply to their respective third-party components.\n" +
    "They do not relicense this project, its articles, diagrams or other assets.\n" +
    sections.join("\n");
  return { text, notices };
}

export async function writeNotices(webRoot) {
  // Collect and validate everything before replacing the deliverable.
  const { text, notices } = await collectNotices(webRoot);
  await mkdir(path.join(webRoot, "public"), { recursive: true });
  await writeFile(path.join(webRoot, "public/third-party-notices.txt"), text, "utf8");
  console.log(`Collected ${notices.length} version-checked JavaScript notice files.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writeNotices(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
}
