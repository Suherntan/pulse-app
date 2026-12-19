# Weekly reel (7FBS style)

One 30–45 s vertical reel a week, built from that week's "Did you know?" post, posted **Thursday** (LinkedIn 17:00 · Facebook 20:00 · Instagram 21:00) through the PULSE SOCIAL QUEUE. Nothing posts until Su taps **APPROVE** in the email.

## Each week (done by the Tuesday scheduled task)
1. Find the week's post in `C:\PULSE-app\PULSE\Social Posts - <Month> <Year>.md`: the first "Did you know?" post dated in the week Monday to Sunday that contains the coming Thursday (or the week's Monday post).
2. Write `src/scenes.json` (7–10 scenes, 85–110 spoken words) and `week.json`.
3. `npm run build` → check `out/contact.png` → fix and rebuild if anything looks wrong.
4. `npm run queue` → rows go to SOCIAL QUEUE as **Needs OK** and Su gets the approval email.

## scenes.json
Each scene: `{ "id", "type", "say", "caption", "data", "source"? }`
- `say` = what the voice reads. Write numbers in words ("three thousand ringgit", "twenty twenty-six"), spell acronyms with spaces ("E P F", "L H D N").
- `caption` = on-screen subtitle (digits OK: "RM3,000"). Short.
- `source` = optional small source line under the graphic.
- `speed` = optional voice speed for that scene. English default 1.2 (give the English hook `"speed": 1.0` so the first line is slower). Mandarin default 1.4; don't set speed on Mandarin scenes except the hook. Phrases ending in ！ are pitched up automatically.
- Mandarin hook is always the "shout-out": `"shout": true, "voice": "zf_017", "speed": 1.65` (Su's pick: a different, urgent voice; louder, higher, faster). `"voice"` overrides the speaker for one scene; `"excite": true` = milder pitch lift for a whole line.
- Background: a frosted-glass 7FBS logo floats behind every scene except title and cta (`GlassLogo` in Reel.tsx).
- `header` (used by rows, compare, bignumber, bar) = `{ "n": 1, "label": "THE RELIEF", "title": "Short title" }`. Number the main points #1, #2, #3 like 7FBS.

| type | data |
|---|---|
| `hook` | `{ icon, big, sub?, color?: "red" }` — first scene, the scroll-stopper |
| `title` | `{ kicker, title }` — logo + topic, second scene |
| `rows` | `{ header, rows: [{ e, label, tag?, ok?: false }] }` — up to 4 rows; ok:false = red, shaking |
| `compare` | `{ header, before: { label, items: [{e,label}] }, after: { label, items } }` — new items glow gold |
| `bignumber` | `{ header, prefix?, value, suffix?, label, color?: "red"/"green", decimals? }` — counts up |
| `bar` | `{ header, total, segments: [{e,label}], note? }` — one bar shared between icons |
| `checklist` | `{ title, items: [string] }` — up to 6 ticks |
| `statement` | `{ lines: [string], icon? }` — 2–3 short punchy lines, last one gold |
| `cta` | `{ lead?, keyword? or line, disclaimer }` — last scene, always with the disclaimer |

**Icons:** every `icon` and `e` is a Lucide icon name in kebab-case (browse lucide.dev/icons), never an emoji. Good ones: user, users, baby, heart, house, car, briefcase, wallet, piggy-bank, coins, hand-coins, receipt, file-text, folder-open, calculator, landmark, shield, shield-check, umbrella, hospital, heart-pulse, stethoscope, graduation-cap, trending-up, trending-down, calendar-clock, badge-percent, scale, circle-alert. Unknown names fall back to emoji, so check `out/contact.png`.

Order: hook → title → 3–5 point scenes → statement → cta.

## Mandarin version for 小红书
- Write `src/scenes.zh.json` (same scene ids/types, Simplified Chinese, from the post's [XHS] text) → `npm run build -- zh` → `out/<date>-reel-zh.mp4` + `out/contact-zh.png`.
- Voice: Kokoro Chinese (`voices/kokoro-v1.1-zh.fp16.onnx` + misaki G2P), run by `scripts/voice_zh.py` with `.venv-voice` Python. Su picked voice **zf_001** (week.json `"zhVoice"`). In `say`, write numbers in Chinese words (三千令吉, 二零二六年); captions can use digits (RM3,000).
- Style: Malaysian Chinese wording, not China Mandarin. Use 啦 / 咯 / 喔 / 哦 / 嘛 endings, 令吉 / 块, 收好好, 私信我喔. End the CTA with 喔！. 咯 is auto-spoken as 啰 (lo) since the engine misreads it; captions keep 咯.
- English hook opens with "Mom and Dad" (parent topics). Chinese hook follows Su's style "父母亲注意，不然就亏大了！" (swap 父母亲 for the audience, e.g. 自雇人士注意…). Only the first line; the rest stays as normal.
- Pauses are added automatically at ，、 (short) and 。！？ (longer), so use punctuation to pace the voice.
- 小红书 can't be auto-posted: Su posts the -zh MP4 by hand (PULSE Today tab reminder).

## Music
Tracks in `public/music/` (free Mixkit licence, no credit needed) rotate week by week, kept low under the voice and a little louder on the end card. `"music": "none"` in week.json turns it off; `"music": "curiosity.mp3"` picks one.

## week.json
`{ date: "yyyy-mm-dd" (Thursday), title, source, facebook, instagram, linkedin, times }` — captions adapted from the post's [FB] / [IG] / [LINKEDIN] text, keeping the disclaimer and hashtags.

## Rules
- Use only facts that are in the post. No insurer names, fund names, or promised savings.
- Every reel ends with "General info only, not financial advice." plus who to check with (LHDN / PPA / BNM).
- Before the first run: `.env.local` needs `PULSE_API_URL=` (the PULSE app's API URL), and the Sheet needs the latest `Social.gs` + `Code.gs` deployed.
