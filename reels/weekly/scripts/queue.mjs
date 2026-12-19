// Sends this week's reel to the PULSE Sheet's SOCIAL QUEUE as "Needs OK".
// Su gets an email with the video and an APPROVE button; nothing posts before that.
// Usage: npm run queue
// Needs .env.local with:  PULSE_API_URL=https://script.google.com/macros/s/.../exec
import { readFileSync, existsSync } from "node:fs";

const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const api = (env.match(/^PULSE_API_URL=(.+)$/m) || [])[1]?.trim() || process.env.PULSE_API_URL;
if (!api) throw new Error("Missing PULSE_API_URL in reels/weekly/.env.local (PULSE app → Settings → API URL)");

const week = JSON.parse(readFileSync("week.json", "utf8"));
for (const k of ["date", "title", "facebook", "instagram", "linkedin"]) {
  if (!week[k]) throw new Error(`week.json is missing "${k}"`);
}
const video = readFileSync(`out/${week.date}-reel.mp4`).toString("base64");
const times = week.times || { linkedin: "17:00", facebook: "20:00", instagram: "21:00" };

const body = {
  title: week.title,
  date: week.date,
  time: times.facebook,
  video,
  needsOk: true,
  approveUrl: api,
  posts: ["linkedin", "facebook", "instagram"].map((p) => ({ platform: p, text: week[p], time: times[p] })),
};

const res = await fetch(`${api}?action=socialQueuePost`, {
  method: "POST",
  headers: { "Content-Type": "text/plain;charset=utf-8" },
  body: JSON.stringify(body),
  redirect: "follow",
});
const text = await res.text();
let out;
try { out = JSON.parse(text); } catch { throw new Error(`PULSE replied ${res.status}: ${text.slice(0, 300)}`); }
if (out.error) throw new Error(`PULSE: ${out.error}`);
console.log(`Queued as "Needs OK" for ${out.when} (${out.platforms.join(", ")}). Approval email sent.`);
if (!out.autoPost) console.log("WARNING: Auto-Post is OFF in the Sheet – turn it on or nothing will post.");
if (out.liDaysLeft !== undefined && out.liDaysLeft < 10) console.log(`WARNING: LinkedIn login ends in ${out.liDaysLeft} days – reconnect.`);
