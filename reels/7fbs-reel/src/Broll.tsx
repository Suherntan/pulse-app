import React from "react";
import { AbsoluteFill, Loop, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "./ui";

const SLOW = 0.7; // slow-motion feels calmer and stretches a short clip across the scene
const CLIP_FRAMES = Math.round((81 / 24) * 30 / SLOW); // Wan2.2 clip: 81 frames at 24 fps

// AI video behind the graphics, shaded at the top and bottom so header and captions stay readable
export const Broll: React.FC<{ src: string }> = ({ src }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const zoom = interpolate(frame, [0, durationInFrames], [1.05, 1.15]);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${zoom})`, filter: "brightness(1.15) saturate(1.1)" }}>
        <Loop durationInFrames={CLIP_FRAMES}>
          <OffthreadVideo
            src={staticFile(src)}
            muted
            playbackRate={SLOW}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </Loop>
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${C.bg1}99 0%, ${C.bg2}1a 30%, ${C.bg1}33 55%, ${C.bg1}bb 80%, ${C.bg1}dd 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};
