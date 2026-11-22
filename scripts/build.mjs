import { cp, mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist");
const files = [
  "index.html",
  "birthday.html",
  "manifest.webmanifest",
  "sw.js",
  "祝福语.txt",
  "cover-v3.jpg",
  "cover-v3.webp",
  "css",
  "js",
  "icons",
  "music",
];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of files) {
  const source = path.join(root, entry);
  await stat(source);
  await cp(source, path.join(out, entry), { recursive: true });
}

console.log(`Built ${files.length} static entries into dist/`);
