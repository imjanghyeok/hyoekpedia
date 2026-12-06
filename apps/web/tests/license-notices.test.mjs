import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { collectNotices, writeNotices } from "../scripts/collect-third-party-notices.mjs";

const mit =
  'MIT License\nCopyright (c) Test upstream\nPermission is hereby granted, test license fixture.\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\nTHE SOFTWARE IS PROVIDED "AS IS".\n';
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "kos-license-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, "LICENSE"), mit);
  const dependencies = {
    gifenc: "1.0.0",
    mediabunny: "1.0.0",
    react: "1.0.0",
    "react-dom": "1.0.0",
    next: "1.0.0",
    "quickjs-emscripten-core": "1.0.0",
    "@jitl/quickjs-ffi-types": "1.0.0",
    "@jitl/quickjs-wasmfile-release-sync": "1.0.0",
  };
  await writeFile(path.join(root, "package.json"), JSON.stringify({ dependencies }));
  await writeFile(
    path.join(root, "package-lock.json"),
    JSON.stringify({
      packages: Object.fromEntries(
        Object.keys(dependencies).map((name) => [`node_modules/${name}`, { version: "1.0.0" }])
      ),
    })
  );
  for (const name of Object.keys(dependencies)) {
    await mkdir(path.join(root, "node_modules", name), { recursive: true });
    await writeFile(
      path.join(root, "node_modules", name, "package.json"),
      JSON.stringify({ name, version: "1.0.0" })
    );
    await writeFile(
      path.join(
        root,
        "node_modules",
        name,
        name === "next" ? "license.md" : name === "gifenc" ? "LICENSE.md" : "LICENSE"
      ),
      name === "mediabunny"
        ? "Mozilla Public License Version 2.0\n3.2. Distribution of Executable Form\nSource Code Form.\n"
        : mit
    );
  }
  for (const name of ["react", "react-dom", "scheduler"]) {
    const dir = path.join(root, "node_modules/next/dist/compiled", name);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "LICENSE"), mit);
  }
  return root;
}

test("preserves original copyright and license text without local absolute paths", async (t) => {
  const root = await fixture(t);
  const one = await collectNotices(root);
  const two = await collectNotices(root);
  assert.equal(one.text, two.text);
  assert.equal(one.notices.length, 11);
  assert.equal(one.text.split(mit).length - 1, 11);
  assert.ok(!one.text.includes(root));
  assert.match(one.text, /They do not relicense this project/);
});

test("rejects an installed version that differs from the lock", async (t) => {
  const root = await fixture(t);
  await writeFile(
    path.join(root, "node_modules/react/package.json"),
    JSON.stringify({ version: "2.0.0" })
  );
  await assert.rejects(collectNotices(root), /version mismatch/);
});

test("rejects a missing bundled React license", async (t) => {
  const root = await fixture(t);
  await rm(path.join(root, "node_modules/next/dist/compiled/react/LICENSE"));
  await assert.rejects(collectNotices(root), /Required bundled license missing/);
});

test("rejects incomplete MIT text before overwriting the deliverable", async (t) => {
  const root = await fixture(t);
  await writeNotices(root);
  const file = path.join(root, "public/third-party-notices.txt");
  const before = await readFile(file, "utf8");
  await writeFile(path.join(root, "node_modules/react/LICENSE"), "MIT");
  await assert.rejects(writeNotices(root), /Incomplete MIT notice/);
  assert.equal(await readFile(file, "utf8"), before);
});

test("preserves additional compiled NOTICE files as well as licenses", async (t) => {
  const root = await fixture(t);
  const extra = "Copyright Additional author\nAdditional attribution\n";
  await writeFile(path.join(root, "node_modules/next/dist/compiled/scheduler/NOTICE.txt"), extra);
  const result = await collectNotices(root);
  assert.equal(result.notices.length, 12);
  assert.ok(result.text.includes(extra));
});

test("preserves MPL text and provides the exact preferred-source location", async (t) => {
  const root = await fixture(t);
  const result = await collectNotices(root);
  assert.match(result.text, /Mozilla Public License Version 2.0/);
  assert.match(result.text, /Source Code Form/);
  assert.match(result.text, /\/third-party-sources\/mediabunny-1\.0\.0\.tgz/);
  await writeFile(path.join(root, "node_modules/mediabunny/LICENSE"), "MPL");
  await assert.rejects(collectNotices(root), /Incomplete MPL notice/);
});
