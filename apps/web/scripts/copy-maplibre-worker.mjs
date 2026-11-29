// MapLibre 6 runs its tile/GeoJSON work in a module worker loaded by URL, which
// the Next.js bundler does not emit. Copy the worker from the installed package
// (so it always matches the library version) into public/ before dev/build.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/package.json")) + "/dist";
const out = fileURLToPath(new URL("../public/maplibre/", import.meta.url));  // .pathname breaks on Windows ("/D:/...")
mkdirSync(out, { recursive: true });
for (const file of readdirSync(dist).filter((f) => /^maplibre-gl-(worker|shared)\.mjs$/.test(f))) {
  copyFileSync(join(dist, file), join(out, file));
}
