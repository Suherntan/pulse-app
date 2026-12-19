// Reusable 7FBS-style scene templates. Each scene in scenes.json picks one with "type"
// and fills it with "data". All timings are fractions of the scene, so they follow the voice.
import React from "react";
import { Easing, Img, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, Center, Icon, IconBadge, Source, Text, useAt, useIn } from "./ui";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
type D = Record<string, any>;

// Gold number/label + title at the top of a scene (e.g. "#2 · TIP" / "Shared limit")
export const Header: React.FC<{ n?: number | string; label?: string; title?: string }> = ({ n, label, title }) => {
  const p = useIn(0, 12);
  const t = useIn(6);
  if (!n && !label && !title) return null;
  return (
    <div style={{ position: "absolute", top: 190, width: "100%", display: "flex", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
        {n !== undefined && (
          <Text
            size={200}
            style={{
              transform: `translateY(${interpolate(p, [0, 1], [-260, 0])}px) scale(${interpolate(p, [0, 1], [1.6, 1])})`,
              background: `linear-gradient(180deg, #FFE08A, ${C.gold} 45%, ${C.goldDeep})`,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              textShadow: "none",
              lineHeight: 1,
            }}
          >
            {typeof n === "number" ? `#${n}` : n}
          </Text>
        )}
        <div style={{ opacity: t, transform: `translateX(${interpolate(t, [0, 1], [60, 0])}px)` }}>
          {label && (
            <Text size={40} color={C.gold} style={{ textAlign: n !== undefined ? "left" : "center", letterSpacing: 6 }}>
              {label}
            </Text>
          )}
          {title && (
            <Text size={70} style={{ textAlign: n !== undefined ? "left" : "center", maxWidth: n !== undefined ? 600 : 900 }}>
              {title}
            </Text>
          )}
        </div>
      </div>
    </div>
  );
};

// hook: { icon, big, sub, color? } – the "wow" opener: alarm rays + shockwave rings behind the icon,
// the big line slams in letter by letter, then a flash, a spark burst and a camera shake; sub gets a highlighter wipe
const Hook: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const at = useAt();
  const col = d.color === "red" ? C.red : C.gold;
  const e = useIn(0, 8);

  // big line: CJK per character, otherwise per word
  const text: string = d.big || "";
  const parts = /\s/.test(text) ? text.split(/(\s+)/) : Array.from(text);
  const START = 6, STAGGER = 3, LAND = 5;
  const lastLand = START + (parts.length - 1) * STAGGER + LAND;

  // impact: flash, shake and zoom punch when the last letter lands
  const since = frame - lastLand;
  const decay = since >= 0 && since < 16 ? 1 - since / 16 : 0;
  const shakeX = Math.sin(frame * 2.7) * 16 * decay;
  const shakeY = Math.cos(frame * 3.3) * 10 * decay;
  const punch = 1 + 0.06 * decay + interpolate(frame, [0, at(1)], [0, 0.04], clamp);
  const flash = interpolate(since, [0, 2, 9], [0, 0.5, 0], clamp);

  const rays = interpolate(frame, [0, 10], [0, 1], clamp);
  const subIn = useIn(Math.max(lastLand + 6, at(0.45)), 13);
  const wipe = interpolate(subIn, [0, 1], [0, 100], clamp);

  return (
    <div style={{ position: "absolute", inset: 0, transform: `translate(${shakeX}px, ${shakeY}px) scale(${punch})` }}>
      {/* rotating alarm rays behind the icon */}
      <div style={{
        position: "absolute", left: 540 - 650, top: 390 - 650, width: 1300, height: 1300, borderRadius: "50%",
        background: `repeating-conic-gradient(from ${frame * 1.6}deg, ${col}40 0deg 9deg, transparent 9deg 24deg)`,
        WebkitMaskImage: "radial-gradient(circle, #000 15%, transparent 65%)", opacity: rays,
      }} />
      {/* shockwave rings */}
      {[0, 10, 20].map((k) => {
        const t = frame < k ? -1 : ((frame - k) % 30) / 30;
        if (t < 0) return null;
        const s = 260 * (1 + t * 1.8);
        return <div key={k} style={{
          position: "absolute", left: 540 - s / 2, top: 390 - s / 2, width: s, height: s, borderRadius: "50%",
          border: `${6 - t * 4}px solid ${col}`, opacity: 0.8 * (1 - t),
        }} />;
      })}
      <Center top={260}>
        <IconBadge name={d.icon || d.emoji || "eye"} color={col}
          style={{ transform: `translateY(${(1 - e) * -500}px) scale(${e * (1 + Math.sin(frame / 4) * 0.04)})` }} />
      </Center>

      {/* big line, letter-by-letter slam */}
      <Center top={640}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center" }}>
          {parts.map((ch, i) => {
            const s = START + i * STAGGER;
            const p = interpolate(frame, [s, s + LAND], [0, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
            return (
              <Text key={i} size={d.size || 130} color={col} style={{
                whiteSpace: "pre", opacity: frame >= s ? 1 : 0,
                transform: `scale(${interpolate(p, [0, 1], [3.2, 1])}) rotate(${(1 - p) * (i % 2 ? 14 : -14)}deg)`,
                filter: `blur(${(1 - p) * 10}px) drop-shadow(0 0 ${24 * decay + 10}px ${col}aa)`,
              }}>{ch}</Text>
            );
          })}
        </div>
      </Center>

      {/* spark burst from the big line */}
      {since >= 0 && since < 26 && new Array(28).fill(0).map((_, i) => {
        const a = (i / 28) * Math.PI * 2 + random(`a${i}`) * 0.3;
        const dist = Easing.out(Easing.cubic)(since / 26) * (260 + random(`d${i}`) * 320);
        const sz = 8 + random(`z${i}`) * 12;
        return <div key={i} style={{
          position: "absolute", left: 540 + Math.cos(a) * dist * 1.4 - sz / 2, top: 710 + Math.sin(a) * dist - sz / 2,
          width: sz, height: sz, borderRadius: "50%", background: i % 3 ? C.gold : C.white,
          boxShadow: `0 0 14px ${C.gold}`, opacity: 1 - since / 26,
        }} />;
      })}

      {d.sub && (
        <Center top={960} style={{ opacity: subIn, transform: `translateY(${(1 - subIn) * 40}px)` }}>
          <div style={{ position: "relative", padding: "6px 30px" }}>
            <div style={{ position: "absolute", inset: 0, background: col, borderRadius: 14, clipPath: `inset(0 ${100 - wipe}% 0 0)`, transform: "skewX(-8deg)" }} />
            <Text size={64} color={d.color === "red" ? C.white : C.bg1} style={{ position: "relative", textShadow: "none" }}>{d.sub}</Text>
          </div>
        </Center>
      )}

      <div style={{ position: "absolute", inset: -100, background: "#fff", opacity: flash, pointerEvents: "none" }} />
    </div>
  );
};

// title: { kicker, title } – brand logo + topic
const Title: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const logo = useIn(0, 11);
  const sub = useIn(14);
  const pulse = 1 + Math.sin(frame / 6) * 0.015;
  return (
    <>
      <Center top={260}>
        <Img src={staticFile("fbs-logo-light.png")} style={{ width: 620, transform: `scale(${logo * pulse}) rotate(${(1 - logo) * -12}deg)` }} />
      </Center>
      <Center top={800} style={{ opacity: sub, transform: `translateY(${(1 - sub) * 40}px)` }}>
        {d.kicker && <Text size={48} color={C.gold} style={{ letterSpacing: 4, marginBottom: 16 }}>{d.kicker}</Text>}
        <Text size={88}>{d.title}</Text>
      </Center>
    </>
  );
};

// rows: { header, rows: [{ e, label, tag, ok }] } – rows slide in; "not ok" rows shake red
const Row: React.FC<{ r: D; delay: number }> = ({ r, delay }) => {
  const frame = useCurrentFrame();
  const p = useIn(delay);
  const ok = r.ok !== false;
  const shake = !ok && frame > delay + 12 ? Math.sin(frame * 1.6) * 6 : 0;
  return (
    <div
      style={{
        display: "flex", alignItems: "center", gap: 30, width: 900, padding: "22px 36px", marginBottom: 24,
        borderRadius: 30, background: ok ? "rgba(61,220,151,0.10)" : "rgba(255,90,95,0.16)",
        border: `3px solid ${ok ? C.green : C.red}`, opacity: p, transform: `translateX(${(1 - p) * -300 + shake}px)`,
      }}
    >
      <Icon name={r.e} size={84} color={ok ? C.gold : C.red} />
      <Text size={58} style={{ flex: 1, textAlign: "left" }}>{r.label}</Text>
      {r.tag && <Text size={50} color={ok ? C.green : C.red}>{r.tag}</Text>}
    </div>
  );
};
const Rows: React.FC<{ d: D }> = ({ d }) => {
  const at = useAt();
  const rows: D[] = d.rows || [];
  return (
    <>
      <Header {...d.header} />
      <Center top={d.header ? 560 : 360}>
        {rows.map((r, i) => <Row key={i} r={r} delay={at(0.08 + (i * 0.6) / Math.max(rows.length, 1))} />)}
      </Center>
    </>
  );
};

// compare: { header, before: { label, items: [{e,label}] }, after: { label, items } }
// Before card shows first, then the after card with any new items glowing gold.
const Card: React.FC<{ side: D; p: number; glowFrom?: number; dim?: number }> = ({ side, p, glowFrom = 99, dim = 0 }) => (
  <div
    style={{
      width: 900, padding: "26px 34px", borderRadius: 34, marginBottom: 20, opacity: p * (1 - dim * 0.5),
      background: "rgba(255,255,255,0.07)", border: `3px solid ${glowFrom < 99 ? C.gold : "rgba(247,245,238,0.35)"}`,
      transform: `translateY(${(1 - p) * 80}px)`,
    }}
  >
    <Text size={44} color={glowFrom < 99 ? C.gold : C.dim} style={{ letterSpacing: 4, marginBottom: 14 }}>{side.label}</Text>
    <div style={{ display: "flex", justifyContent: "center", gap: 40, flexWrap: "wrap" }}>
      {(side.items || []).map((it: D, i: number) => {
        const isNew = i >= glowFrom;
        return (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Icon name={it.e} size={110} color={isNew || glowFrom < 99 ? C.gold : C.white} glow={isNew} />
            <Text size={44} color={isNew ? C.gold : C.white} style={{ marginTop: 8 }}>{it.label}</Text>
          </div>
        );
      })}
    </div>
  </div>
);
const Compare: React.FC<{ d: D }> = ({ d }) => {
  const at = useAt();
  const b = useIn(at(0.05));
  const a = useIn(at(0.45), 11);
  const frame = useCurrentFrame();
  const arrow = interpolate(frame, [at(0.35), at(0.45)], [0, 1], clamp);
  const beforeCount = (d.before?.items || []).length;
  return (
    <>
      <Header {...d.header} />
      <Center top={d.header ? 500 : 300}>
        <Card side={d.before} p={b} dim={a} />
        <Text size={90} color={C.gold} style={{ opacity: arrow, transform: `translateY(${(1 - arrow) * -30}px)`, margin: "0 0 10px" }}>⬇</Text>
        <Card side={d.after} p={a} glowFrom={d.newFrom ?? beforeCount} />
      </Center>
    </>
  );
};

// bignumber: { header, prefix, value, suffix, label, color?, decimals? } – counts up
const BigNumber: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const at = useAt();
  const v = interpolate(frame, [at(0.08), at(0.55)], [0, Number(d.value) || 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const lab = useIn(at(0.55));
  const shown = (d.decimals ? v.toFixed(d.decimals) : Math.round(v).toLocaleString("en-MY"));
  const color = d.color === "red" ? C.red : d.color === "green" ? C.green : C.gold;
  return (
    <>
      <Header {...d.header} />
      <Center top={d.header ? 620 : 520}>
        <Text size={d.size || 210} color={color} style={{ filter: `drop-shadow(0 0 30px ${color}66)` }}>
          {d.prefix || ""}{shown}{d.suffix || ""}
        </Text>
        {d.label && <Text size={60} style={{ opacity: lab, marginTop: 20 }}>{d.label}</Text>}
      </Center>
    </>
  );
};

// bar: { header, total, segments: [{e,label}], note } – one bar fills, then splits between icons
const Bar: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const at = useAt();
  const fill = interpolate(frame, [at(0.08), at(0.4)], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const seg: D[] = d.segments || [];
  const split = useIn(at(0.45));
  const note = useIn(at(0.7));
  return (
    <>
      <Header {...d.header} />
      <Center top={d.header ? 560 : 420}>
        <Text size={120} color={C.gold} style={{ marginBottom: 20 }}>{d.total}</Text>
        <div style={{ width: 900, height: 110, borderRadius: 26, background: "rgba(255,255,255,0.08)", overflow: "hidden", display: "flex" }}>
          {seg.map((s, i) => (
            <div
              key={i}
              style={{
                width: `${(fill * 100) / Math.max(seg.length, 1)}%`, height: "100%",
                background: `linear-gradient(180deg, #FFE08A, ${C.gold})`,
                borderRight: i < seg.length - 1 ? `${split * 8}px solid ${C.bg1}` : undefined,
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", width: 900, marginTop: 18, opacity: split }}>
          {seg.map((s, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
              <Icon name={s.e} size={80} />
              <Text size={40} style={{ marginTop: 6 }}>{s.label}</Text>
            </div>
          ))}
        </div>
        {d.note && <Text size={58} color={C.red} style={{ opacity: note, marginTop: 34 }}>{d.note}</Text>}
      </Center>
    </>
  );
};

// checklist: { title, items: [string] } – boxes tick one by one
const Checklist: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const at = useAt();
  const items: string[] = d.items || [];
  const step = 0.75 / Math.max(items.length, 1);
  return (
    <Center top={220}>
      {d.title && <Text size={78} color={C.gold} style={{ marginBottom: 30 }}>{d.title}</Text>}
      {items.map((l, i) => {
        const t0 = at(0.08 + i * step);
        const p = interpolate(frame, [t0, t0 + 6], [0, 1], clamp);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 28, width: 860, marginBottom: 18 }}>
            <div
              style={{
                width: 76, height: 76, borderRadius: 16, border: `5px solid ${C.gold}`, flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center", background: frame > t0 ? C.gold : "transparent",
              }}
            >
              <Text size={60} color={C.bg1} style={{ transform: `scale(${p})`, textShadow: "none" }}>✓</Text>
            </div>
            <Text size={56} style={{ textAlign: "left" }}>{l}</Text>
          </div>
        );
      })}
    </Center>
  );
};

// statement: { lines: [string], emoji?, goldLast? } – big lines punch in one after another
const Statement: React.FC<{ d: D }> = ({ d }) => {
  const at = useAt();
  const lines: string[] = d.lines || [];
  const glow = useIn(at(0.6), 30);
  const e = useIn(0, 10);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle at 50% 45%, ${C.gold}44 0%, transparent ${20 + glow * 40}%)` }} />
      <Center top={d.icon || d.emoji ? 260 : 420}>
        {(d.icon || d.emoji) && <IconBadge name={d.icon || d.emoji} size={220} style={{ transform: `scale(${e})`, marginBottom: 30 }} />}
        {lines.map((l, i) => {
          const p = useIn(at(0.05 + (i * 0.6) / Math.max(lines.length, 1)), 12);
          const gold = d.goldLast !== false && i === lines.length - 1;
          return (
            <Text key={i} size={d.size || 130} color={gold ? C.gold : C.white} style={{ opacity: p, transform: `scale(${0.5 + p * 0.5})`, marginBottom: 10 }}>
              {l}
            </Text>
          );
        })}
      </Center>
    </>
  );
};

// 7FBS logo entrance: gold ring burst → logo punches in while a wipe reveals it left to right →
// a light sweep runs across the letters → "with Su Hern" rises up → soft glow keeps breathing.
const LOGO = "fbs-logo-light.png";
const LogoReveal: React.FC<{ start: number }> = ({ start }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - start;
  const ring = interpolate(f, [0, 16], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const pop = useIn(start + 2, 9);                                    // springy scale with a little overshoot
  const wipe = interpolate(f, [2, 14], [100, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  const sweep = interpolate(f, [14, 34], [-60, 160], clamp);          // shine band position in %
  const name = useIn(start + 22, 14);
  const glow = f > 30 ? 0.5 + Math.sin((f - 30) / 8) * 0.25 : interpolate(f, [8, 30], [0, 0.75], clamp);
  if (f < 0) return null;
  const mask = {
    WebkitMaskImage: `url(${staticFile(LOGO)})`, maskImage: `url(${staticFile(LOGO)})`,
    WebkitMaskSize: "100% 100%", maskSize: "100% 100%",
  } as React.CSSProperties;
  return (
    <div style={{ position: "absolute", top: 820, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ position: "relative", width: 380, height: 300, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {/* expanding gold ring */}
        <div
          style={{
            position: "absolute", width: 300, height: 300, borderRadius: "50%", border: `${8 * (1 - ring) + 1}px solid ${C.gold}`,
            transform: `scale(${0.3 + ring * 1.6})`, opacity: (1 - ring) * 0.9,
          }}
        />
        {/* soft glow behind the logo */}
        <div
          style={{
            position: "absolute", width: 420, height: 320, borderRadius: "50%",
            background: `radial-gradient(ellipse, ${C.gold}66 0%, transparent 65%)`, opacity: glow,
          }}
        />
        <div
          style={{
            position: "relative", width: 380, transform: `scale(${0.4 + pop * 0.6}) rotate(${(1 - pop) * -8}deg)`,
            clipPath: `inset(0 ${wipe}% 0 0)`, fontSize: 0,
          }}
        >
          <Img src={staticFile(LOGO)} style={{ width: 380, filter: `drop-shadow(0 0 ${16 * glow}px ${C.gold})` }} />
          {/* light sweep, cut to the logo's shape */}
          <div
            style={{
              position: "absolute", inset: 0, ...mask,
              background: `linear-gradient(105deg, transparent ${sweep - 18}%, rgba(255,255,255,0.95) ${sweep}%, transparent ${sweep + 18}%)`,
            }}
          />
        </div>
      </div>
      <Text
        size={50}
        color={C.gold}
        style={{ marginTop: 10, opacity: name, transform: `translateY(${(1 - name) * 40}px)`, letterSpacing: 2 + (1 - name) * 14 }}
      >
        with Su Hern
      </Text>
    </div>
  );
};

// cta: { lead?, keyword?, line?, disclaimer? } – "Comment KEYWORD" bubble or a short line, then logo
const Cta: React.FC<{ d: D }> = ({ d }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bubble = useIn(0, 9);
  const pulse = 1 + Math.sin(frame / 5) * 0.04;
  return (
    <>
      <Center top={230}>
        <Text size={70}>{d.lead || (d.keyword ? "Comment" : "")}</Text>
        <div
          style={{
            marginTop: 20, padding: "30px 70px", borderRadius: 60, background: `linear-gradient(180deg, #FFE08A, ${C.gold})`,
            transform: `scale(${bubble * pulse})`, boxShadow: `0 0 60px ${C.gold}88`, maxWidth: 940,
          }}
        >
          <Text size={d.keyword ? 160 : 76} color={C.bg1} style={{ textShadow: "none", letterSpacing: d.keyword ? 6 : 1 }}>
            {d.keyword || d.line}
          </Text>
        </div>
        <Icon name="chevrons-down" size={120} style={{ marginTop: 20, transform: `translateY(${Math.abs(Math.sin(frame / 6)) * 30}px)` }} />
      </Center>
      <LogoReveal start={Math.round(fps * 0.8)} />
      {d.disclaimer && (
        <Center top={1640}>
          <Text size={34} color={C.dim} weight={600} style={{ maxWidth: 860 }}>{d.disclaimer}</Text>
        </Center>
      )}
    </>
  );
};

const TYPES: Record<string, React.FC<{ d: D }>> = {
  hook: Hook, title: Title, rows: Rows, compare: Compare, bignumber: BigNumber,
  bar: Bar, checklist: Checklist, statement: Statement, cta: Cta,
};

// Renders one scene from scenes.json, plus its optional small source line.
export const SceneView: React.FC<{ type: string; data?: D; source?: string }> = ({ type, data = {}, source }) => {
  const T = TYPES[type];
  if (!T) throw new Error(`Unknown scene type "${type}". Use one of: ${Object.keys(TYPES).join(", ")}`);
  return (
    <>
      <T d={data} />
      {source && type !== "cta" && <Source>{source}</Source>}
    </>
  );
};

export const SCENE_TYPES = Object.keys(TYPES);
