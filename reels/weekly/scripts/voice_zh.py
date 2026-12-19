# Mandarin voice-over with Kokoro Chinese (free, offline): one clip per scene + src/timing.json.
# Each line is spoken phrase by phrase with short pauses at punctuation so it sounds natural:
# ~0.22 s after ，、 and ~0.4 s after 。！？
# Run by build.mjs:  .venv-voice/Scripts/python.exe -I scripts/voice_zh.py <reel folder> [voice]
import io, json, os, re, shutil, subprocess, sys
import numpy as np
import onnxruntime
import soundfile as sf

onnxruntime.set_default_logger_severity(3)
from kokoro_onnx import Kokoro
from misaki import zh

root = sys.argv[1]
VOICE = sys.argv[2] if len(sys.argv) > 2 else "zf_001"
V = os.path.join(root, "voices")
kokoro = Kokoro(os.path.join(V, "kokoro-v1.1-zh.fp16.onnx"), os.path.join(V, "voices-v1.1-zh.bin"),
                vocab_config=os.path.join(V, "kokoro-zh-config.json"))
g2p = zh.ZHG2P(version="1.1")
scenes = json.load(open(os.path.join(root, "src", "active.json"), encoding="utf-8"))
os.makedirs(os.path.join(root, "public", "vo"), exist_ok=True)
DEFAULT_SPEED = 1.4  # a scene can set its own "speed"
SHORT, LONG = 0.14, 0.26
# Exclamations (phrases ending in ！, or a whole scene with "excite": true) are lifted in pitch
EXCITE_PITCH = 1.12  # ~2 semitones higher
FFMPEG = shutil.which("ffmpeg") or r"C:\Users\User\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0.2-full_build\bin\ffmpeg.exe"


# "shout": true on a scene (the hook) = shout-out delivery: higher pitch, a touch faster, louder and punchier.
# The scene can also pick its own "voice" (e.g. a different speaker just for the hook).
SHOUT_PITCH = 1.25
SHOUT_FX = "volume=2.2,acompressor=threshold=0.2:ratio=4:attack=5:release=60,alimiter=limit=0.95"


def pitch_up(audio, sr, factor=EXCITE_PITCH, extra=""):
    buf = io.BytesIO()
    sf.write(buf, audio, sr, format="WAV")
    af = f"rubberband=pitch={factor}:formant=preserved" + ("," + extra if extra else "")
    out = subprocess.run([FFMPEG, "-loglevel", "error", "-f", "wav", "-i", "pipe:0",
                          "-af", af, "-f", "wav", "pipe:1"],
                         input=buf.getvalue(), capture_output=True, check=True).stdout
    shifted, _ = sf.read(io.BytesIO(out), dtype="float32")
    return shifted.astype(audio.dtype)

# Words the engine mispronounces → a spelling it says right (voice only; captions keep the original)
SAY_FIX = {"咯": "啰"}


def phrases(text):
    out = []
    for part, mark in re.findall(r"([^，、。！？；,!?;～~]+)([，、。！？；,!?;～~]*)", text):
        part = part.strip()
        if not part:
            continue
        pause = LONG if re.search(r"[。！？；!?;]", mark) else SHORT if mark else 0
        out.append((part + (mark[:1] if mark else ""), pause))
    if out:
        out[-1] = (out[-1][0], 0)
    return out


timing, sr = {}, 24000
for s in scenes:
    say = s["say"]
    for a, b in SAY_FIX.items():
        say = say.replace(a, b)
    speed = float(s.get("speed", DEFAULT_SPEED))
    parts = []
    for text, pause in phrases(say):
        ph, _ = g2p(text)
        audio, sr = kokoro.create(ph, voice=s.get("voice", VOICE), speed=speed, is_phonemes=True)
        if s.get("shout"):
            audio = pitch_up(audio, sr, SHOUT_PITCH, SHOUT_FX)
        elif s.get("excite") or re.search(r"[！!]$", text):
            audio = pitch_up(audio, sr)
        parts += [audio, np.zeros(int(sr * pause), dtype=audio.dtype)]
    clip = np.concatenate(parts)
    sf.write(os.path.join(root, "public", "vo", s["id"] + ".wav"), clip, sr)
    timing[s["id"]] = round(len(clip) / sr, 3)
    print(s["id"], f'{timing[s["id"]]}s')
json.dump(timing, open(os.path.join(root, "src", "timing.json"), "w"), indent=2)
print(f"Voice total {sum(timing.values()):.1f}s (Mandarin, Kokoro {VOICE}, with pauses)")
