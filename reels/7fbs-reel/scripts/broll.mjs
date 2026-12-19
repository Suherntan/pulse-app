// Lists the AI clips in public/broll (e.g. gap2.mp4) so the reel knows which scenes have one.
import { readdirSync, writeFileSync } from "node:fs";

const files = readdirSync("public/broll").filter((f) => f.endsWith(".mp4"));
const map = Object.fromEntries(files.map((f) => [f.replace(/\.mp4$/, ""), `broll/${f}`]));
writeFileSync("src/broll.json", JSON.stringify(map, null, 2) + "\n");
console.log(`b-roll clips: ${files.length ? files.join(", ") : "none"}`);
