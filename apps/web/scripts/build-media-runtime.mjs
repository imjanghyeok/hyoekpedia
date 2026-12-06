import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const manifest=JSON.parse(await readFile(path.join(root,"package.json"),"utf8"));
const lock=JSON.parse(await readFile(path.join(root,"package-lock.json"),"utf8"));
const packages=[["gifenc","1.0.3","LICENSE.md","MIT"],["mediabunny","1.61.3","LICENSE","MPL-2.0"]];
const notices=[await readFile(path.join(root,"LICENSE"),"utf8")];
for(const [name,version,licenseFile,licenseName] of packages){
  const installed=JSON.parse(await readFile(path.join(root,"node_modules",name,"package.json"),"utf8"));
  if(installed.version!==version || installed.license!==licenseName || manifest.dependencies[name]!==version || lock.packages["node_modules/"+name]?.version!==version)
    throw new Error("Pinned codec version/license mismatch: "+name);
  const license=await readFile(path.join(root,"node_modules",name,licenseFile),"utf8");
  if(!license.trim() || license.includes("*/"))throw new Error("Codec license cannot be embedded: "+name);
  notices.push(name+" "+version+"\n"+license);
}
const sourceDirectory=path.join(root,"public/third-party-sources");
await mkdir(sourceDirectory,{recursive:true});
const packed=JSON.parse(execFileSync("npm",["pack",path.join(root,"node_modules/mediabunny"),"--offline","--ignore-scripts","--json","--pack-destination",sourceDirectory],{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}))[0];
if(packed.name!=="mediabunny" || packed.version!=="1.61.3" ||
   packed.filename!=="mediabunny-1.61.3.tgz" || packed.size>4*1024*1024 ||
   !packed.files.some(f=>f.path==="LICENSE") || !packed.files.some(f=>f.path==="src/index.ts") ||
   packed.files.filter(f=>f.path.startsWith("src/")).length!==67 ||
   packed.files.some(f=>! /^(LICENSE|README.md|package.json|(?:src|dist)\/[a-zA-Z0-9_./-]+)$/.test(f.path)))
   throw new Error("Unexpected preferred-source archive contents");
const archive=await readFile(path.join(sourceDirectory,packed.filename));
const sourceInfo={name:"mediabunny",version:"1.61.3",license:"MPL-2.0",modified:false,sourceFiles:67,
  url:"/third-party-sources/"+packed.filename,sha256:createHash("sha256").update(archive).digest("hex"),bytes:archive.byteLength};
await writeFile(path.join(sourceDirectory,"manifest.json"),JSON.stringify(sourceInfo,null,2)+"\n");
const output=path.join(root,"public/visual-runtime/media-worker.js");
await mkdir(path.dirname(output),{recursive:true});
await build({entryPoints:[path.join(root,"src/components/visual-motion/media-codec-worker.ts")],outfile:output,
  bundle:true,platform:"browser",format:"esm",conditions:["browser"],target:"es2022",minify:true,sourcemap:false,legalComments:"inline",
  banner:{js:"/*! Hyeokpedia bounded media codec Worker. Notices: /third-party-notices.txt.\nMediabunny preferred source (unmodified): "+sourceInfo.url+"\n"+notices.join("\n")+"*/"}});
const worker=await readFile(output);
if(worker.byteLength>2*1024*1024)throw new Error("Media Worker distribution exceeds 2 MiB");
await writeFile(path.join(root,"public/visual-runtime/media-worker-manifest.json"),JSON.stringify({
  codecs:packages.map(([name,version,,license])=>({name,version,license})),
  workerBytes:worker.byteLength,workerSha256:createHash("sha256").update(worker).digest("hex"),source:sourceInfo,
  maxOutputBytes:16*1024*1024,maxFrames:360,sourceMap:false},null,2)+"\n");
console.log("Built media Worker and exact unmodified MPL source archive.");
