// Renders preview stills at given frames: node scripts/stills.mjs 60 500 ...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";

const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "FBSReel" });
console.log("total frames", composition.durationInFrames, "=", (composition.durationInFrames / 30).toFixed(1) + "s");
for (const f of process.argv.slice(2).map(Number)) {
  await renderStill({ serveUrl, composition, frame: f, output: `out/stills/f${f}.png`, scale: 0.4 });
  console.log("still", f);
}
