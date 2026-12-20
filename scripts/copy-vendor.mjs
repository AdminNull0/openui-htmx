import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = resolve(root, "public", "vendor");
mkdirSync(outDir, { recursive: true });

const assets = [
  ["node_modules/htmx.org/dist/htmx.min.js", "htmx.min.js"],
  ["node_modules/htmx-ext-sse/sse.js", "sse.js"],
];

for (const [srcRel, dstName] of assets) {
  const src = resolve(root, srcRel);
  if (!existsSync(src)) {
    throw new Error(`Missing vendor asset: ${src}. Run npm install first.`);
  }
  copyFileSync(src, resolve(outDir, dstName));
  console.log(`Copied ${srcRel} -> public/vendor/${dstName}`);
}
