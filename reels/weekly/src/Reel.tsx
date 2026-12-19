import React from "react";
import { AbsoluteFill, Audio, Series, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import scenes from "./active.json";
import timing from "./timing.json";
import music from "./music.json";
import { SceneView } from "./Scenes";
import { Background, Caption } from "./ui";

export const FPS = 30;
const GAP = 0.3; // seconds of breathing room after each line
const END_HOLD = 2.2; // keep the call-to-action (and disclaimer) on screen a little longer

type Scene = { id: string; type: string; say: string; caption: string; data?: Record<string, any>; source?: string };
const t = timing as Record<string, number>;
const plan = (scenes as Scene[]).map((s, i, all) => {
  const voice = Math.ceil((t[s.id] || 3) * FPS);
  const extra = i === all.length - 1 ? END_HOLD : GAP;
  return { ...s, voice, frames: voice + Math.ceil(extra * FPS) };
});
export const totalFrames = plan.reduce((a, p) => a + p.frames, 0);

// quick zoom-and-fade into every scene
const SceneShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const inP = interpolate(frame, [0, 7], [0, 1], { extrapolateRight: "clamp" });
  const outP = interpolate(frame, [durationInFrames - 5, durationInFrames], [1, 0], { extrapolateLeft: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: Math.min(inP, outP), transform: `scale(${1.06 - inP * 0.06})` }}>
      {children}
    </AbsoluteFill>
  );
};

// Background music: soft under the voice, lifts a little on the end card, fades in and out.
const MUSIC_VOL = 0.11;
const END_VOL = 0.28;
const track = (music as { file?: string; volume?: number }).file;
const voiceEnd = totalFrames - Math.ceil(END_HOLD * FPS);
const musicVolume = (f: number) => {
  const base = MUSIC_VOL * ((music as { volume?: number }).volume ?? 1);
  const end = interpolate(f, [voiceEnd, voiceEnd + 12], [base, END_VOL], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fadeIn = interpolate(f, [0, 15], [0, 1], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(f, [totalFrames - 40, totalFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return end * fadeIn * fadeOut;
};

// Big frosted-glass 7FBS logo floating behind every scene (hidden where the logo is already the content)
const LOGO_SCENES = ["title", "cta"];
const ranges = (() => {
  let f = 0;
  return plan.map((p) => { const r = { type: p.type, from: f, to: f + p.frames }; f += p.frames; return r; });
})();
const GlassLogo: React.FC = () => {
  const frame = useCurrentFrame();
  // fade out over scenes that already show the logo
  const vis = ranges.reduce((v, r) => {
    if (!LOGO_SCENES.includes(r.type)) return v;
    const fade = Math.min(interpolate(frame, [r.from - 8, r.from + 4], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      interpolate(frame, [r.to - 4, r.to + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    return Math.min(v, Math.max(fade, frame < r.from - 8 || frame > r.to + 8 ? 1 : fade));
  }, 1);
  const intro = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp" });
  const drift = Math.sin(frame / 70) * 18;
  const tilt = Math.sin(frame / 110) * 3;
  const sweep = ((frame % 150) / 150) * 260 - 80; // light streak crossing the glass every 5 s
  const mask: React.CSSProperties = {
    position: "absolute", inset: 0,
    WebkitMaskImage: `url(${staticFile("fbs-logo-light.png")})`, WebkitMaskSize: "contain",
    WebkitMaskRepeat: "no-repeat", WebkitMaskPosition: "center",
  };
  return (
    <div style={{
      position: "absolute", left: 60, right: 60, top: 470 + drift, height: 720, opacity: vis * intro,
      transform: `perspective(1400px) rotateY(${tilt}deg) rotateX(${-tilt / 2}deg)`,
      filter: "drop-shadow(0 0 1.2px rgba(255,255,255,0.35)) drop-shadow(0 20px 40px rgba(0,0,0,0.3))",
    }}>
      {/* frosted body */}
      <div style={{ ...mask, background: "linear-gradient(140deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 45%, rgba(232,185,62,0.06) 100%)" }} />
      {/* moving light reflection */}
      <div style={{ ...mask, background: `linear-gradient(115deg, transparent ${sweep}%, rgba(255,255,255,0.22) ${sweep + 6}%, transparent ${sweep + 14}%)` }} />
    </div>
  );
};

export const Reel: React.FC = () => (
  <AbsoluteFill>
    <Background />
    <GlassLogo />
    {track && <Audio src={staticFile(track)} volume={musicVolume} loop />}
    <Series>
      {plan.map((p) => (
        <Series.Sequence key={p.id} durationInFrames={p.frames}>
          <Audio src={staticFile(`vo/${p.id}.wav`)} />
          <SceneShell>
            <SceneView type={p.type} data={p.data} source={p.source} />
            <Caption text={p.caption} voiceFrames={p.voice} />
          </SceneShell>
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
