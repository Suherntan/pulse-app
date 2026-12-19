// Builds this week's reel: voice-over → preview stills → MP4 sized for social upload.
// Usage: npm run build            (reads src/scenes.json and week.json)
// Output: out/<date>-reel.mp4 and out/contact.png (one still per scene, to check the look)
import { execSync } from "node:child_process";
import { readFileSync, statSync, mkdirSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const week = JSON.parse(readFileSync("week.json", "utf8"));
// Language: "npm run build" = English (src/scenes.json), "npm run build -- zh" = Mandarin for XHS (src/scenes.zh.json)
const LANG = process.argv[2] === "zh" ? "zh" : "en";
const SUFFIX = LANG === "zh" ? "-zh" : "";
const scenes = JSON.parse(readFileSync(LANG === "zh" ? "src/scenes.zh.json" : "src/scenes.json", "utf8"));
writeFileSync("src/active.json", JSON.stringify(scenes, null, 2) + "\n");
mkdirSync("out/stills", { recursive: true });

const TYPES = ["hook", "title", "rows", "compare", "bignumber", "bar", "checklist", "statement", "cta"];
for (const s of scenes) {
  if (!s.id || !s.say || !s.caption || !TYPES.includes(s.type)) throw new Error(`Bad scene: ${JSON.stringify(s).slice(0, 120)}`);
}

// Background music: week.json "music" picks a file in public/music; otherwise rotate through the folder by week.
const tracks = existsSync("public/music") ? readdirSync("public/music").filter((f) => /\.(mp3|m4a|wav)$/i.test(f)).sort() : [];
let pick = week.music === "none" ? null : week.music || null;
if (!pick && tracks.length) {
  const weekNo = Math.floor(new Date(week.date).getTime() / (7 * 24 * 3600 * 1000));
  pick = tracks[weekNo % tracks.length];
}
writeFileSync("src/music.json", JSON.stringify(pick ? { file: `music/${pick}` } : {}, null, 2) + "\n");
console.log(`music: ${pick || "none"}`);

console.log("1/3 voice-over");
if (LANG === "zh") {
  const py = path.resolve(".venv-voice/Scripts/python.exe"); // Kokoro Chinese + misaki
  execSync(`"${py}" -I scripts/voice_zh.py "${path.resolve(".")}" ${week.zhVoice || "zf_001"}`, { stdio: "inherit" });
} else {
  execSync("node scripts/voice.mjs", { stdio: "inherit" });
}

console.log("2/3 stills");
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Weekly" });
const secs = composition.durationInFrames / 30;
console.log(`length ${secs.toFixed(1)}s`);
if (secs < 20 || secs > 75) throw new Error(`Reel is ${secs.toFixed(1)}s – keep it between 20 and 75 seconds`);

// one still at 70% of each scene
const timing = JSON.parse(readFileSync("src/timing.json", "utf8"));
let start = 0;
const frames = scenes.map((s, i) => {
  const len = Math.ceil(timing[s.id] * 30) + Math.ceil((i === scenes.length - 1 ? 2.2 : 0.3) * 30);
  const f = start + Math.round(len * 0.7);
  start += len;
  return f;
});
for (const [i, f] of frames.entries()) {
  await renderStill({ serveUrl, composition, frame: f, output: `out/stills/s${i}.png`, scale: 0.4 });
}
const inputs = frames.map((_, i) => `-i out/stills/s${i}.png`).join(" ");
const cols = Math.min(frames.length, 5);
const layout = frames.map((_, i) => {
  const c = i % cols, r = Math.floor(i / cols);
  const x = c ? Array.from({ length: c }, (_, k) => `w${k}`).join("+") : "0";
  const y = r ? Array.from({ length: r }, () => "h0").join("+") : "0";
  return `${x}_${y}`;
}).join("|");
execSync(`ffmpeg -loglevel error -y ${inputs} -filter_complex "xstack=inputs=${frames.length}:layout=${layout}:fill=black" out/contact${SUFFIX}.png`);

console.log("3/3 render");
const out = `out/${week.date}-reel${SUFFIX}.mp4`;
await renderMedia({ serveUrl, composition, codec: "h264", crf: 26, audioBitrate: "128k", outputLocation: out });
const mb = statSync(out).size / 1e6;
console.log(`DONE ${out} (${mb.toFixed(1)} MB, ${secs.toFixed(1)}s)`);
if (mb > 40) throw new Error("Video is over 40 MB – too big to upload through PULSE");
