// The building blocks of every shot: the stage, the browser and phone frames, recordings, captions and cards.
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Freeze, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { MONO, SANS } from "./fonts";
import type { Span } from "./story";
import { FPS, playback, rec } from "./timeline";

export const C = {
  bg: "#0b1220",
  panel: "#111a2e",
  line: "rgba(148,163,184,.16)",
  text: "#f1f5f9",
  muted: "#94a3b8",
  blue: "#3b82f6",
  blueSoft: "#93c5fd",
  green: "#22c55e",
};

const WHO: Record<string, string> = {
  "ch6-admin": "Meghna Bank PLC  ·  Imran, company admin",
  "ch6-shwapno": "Shwapno Retail  ·  Sadia, dispatcher",
  "ch7-swagger": "Dispatch API  ·  Swagger UI  ·  platform admin",
  "ch8-mail": "Mailpit  ·  every email, caught locally",
};
export const who = (name: string) => WHO[name] ?? "Meghna Bank PLC  ·  Nadia, dispatcher";

export function Stage({ children }: { children: ReactNode }) {
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 30% 20%, #16223d 0%, ${C.bg} 60%)`, fontFamily: SANS, color: C.text }}>
      <AbsoluteFill style={{ backgroundImage: `radial-gradient(${C.line} 1px, transparent 1px)`, backgroundSize: "28px 28px", opacity: 0.5 }} />
      {children}
    </AbsoluteFill>
  );
}

/** Fades a shot in over its first frames. */
export function useEnter(delay = 0) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames: 18 });
}

export function BrowserWindow(props: { title: string; tag?: string; width: number; height: number; style?: CSSProperties; children: ReactNode }) {
  const bar = 36;
  return (
    <div style={{ position: "absolute", width: props.width, height: props.height + bar, borderRadius: 14, overflow: "hidden",
      boxShadow: "0 30px 80px rgba(0,0,0,.55), 0 0 0 1px rgba(148,163,184,.22)", background: "#fff", ...props.style }}>
      <div style={{ height: bar, background: "#1e293b", display: "flex", alignItems: "center", padding: "0 14px", gap: 8, position: "relative" }}>
        {["#f87171", "#fbbf24", "#4ade80"].map((c) => <div key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c, opacity: 0.85 }} />)}
        {props.tag && <div style={{ marginLeft: 14, fontSize: 16, fontWeight: 600, color: C.blueSoft, fontFamily: MONO }}>{props.tag}</div>}
        <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", fontSize: 16, color: "#cbd5e1", pointerEvents: "none" }}>{props.title}</div>
      </div>
      <div style={{ position: "relative", width: props.width, height: props.height, overflow: "hidden" }}>{props.children}</div>
    </div>
  );
}

export function PhoneFrame(props: { scale: number; label?: string; style?: CSSProperties; children: ReactNode }) {
  const w = 390 * props.scale;
  const h = 844 * props.scale;
  const bezel = 12;
  return (
    <div style={{ position: "absolute", ...props.style }}>
      <div style={{ width: w + bezel * 2, height: h + bezel * 2, borderRadius: 52, background: "#020617", padding: bezel,
        boxShadow: "0 30px 80px rgba(0,0,0,.55), 0 0 0 2px #334155" }}>
        <div style={{ width: w, height: h, borderRadius: 42, overflow: "hidden", position: "relative", background: "#fff" }}>{props.children}</div>
      </div>
      {props.label && <div style={{ textAlign: "center", marginTop: 14, fontSize: 20, color: C.muted }}>{props.label}</div>}
    </div>
  );
}

/** A recording between two marks, fitted to the shot: real time when it fits, faster (up to 2.2x) when not;
 *  when it ends early, its last frame holds. Scaled from the recording's own size to `width`. */
export function Clip(props: { span: Span; frames: number; width: number; zoom?: { x: number; y: number; scale: number } }) {
  const frame = useCurrentFrame();
  const r = rec(props.span.rec);
  const { startFrame, rate, playFrames } = playback(props.span, props.frames);
  const k = props.width / r.size.width;
  const z = props.zoom ? interpolate(frame, [8, 30], [1, props.zoom.scale], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const src = staticFile(`rec/${props.span.rec}.mp4`);
  const style: CSSProperties = { width: r.size.width, height: r.size.height };
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: r.size.width, height: r.size.height, transform: `scale(${k})`, transformOrigin: "0 0" }}>
    <div style={{ position: "absolute", inset: 0, transform: `scale(${z})`, transformOrigin: `${(props.zoom?.x ?? 0) * 100}% ${(props.zoom?.y ?? 0) * 100}%` }}>
      <Sequence durationInFrames={playFrames} layout="none">
        <OffthreadVideo src={src} trimBefore={startFrame} playbackRate={rate} muted style={style} />
      </Sequence>
      {playFrames < props.frames && (
        <Sequence from={playFrames} layout="none">
          <Freeze frame={startFrame + Math.max(0, Math.round(playFrames * rate) - 1)}>
            <OffthreadVideo src={src} muted style={style} />
          </Freeze>
        </Sequence>
      )}
    </div>
    </div>
  );
}

/** The narration line as captions, a sentence at a time, timed by length over the voice. */
export function Captions({ text, from, frames }: { text: string; from: number; frames: number }) {
  const frame = useCurrentFrame();
  if (!text || frames <= 0) return null;
  const sentences = text.match(/[^.!?]+[.!?]+["')]*\s*|[^.!?]+$/g)!.map((s) => s.trim());
  const total = sentences.reduce((n, s) => n + s.length, 0);
  let at = from;
  const timed = sentences.map((s) => {
    const len = Math.round((s.length / total) * frames);
    const t = { s, start: at, end: at + len };
    at += len;
    return t;
  });
  const current = timed.find((t) => frame >= t.start && frame < t.end) ?? (frame >= from && frame < from + frames + 6 ? timed[timed.length - 1] : null);
  if (!current) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
      <div style={{ maxWidth: 1480, background: "rgba(2,6,23,.84)", color: "#f8fafc", fontSize: 33, lineHeight: 1.36, padding: "12px 26px",
        borderRadius: 12, textAlign: "center", boxShadow: "0 8px 30px rgba(0,0,0,.35)" }}>
        {current.s}
      </div>
    </div>
  );
}

export function Card(props: { chapter?: string; title: string; subtitle?: string; role?: string }) {
  const e = useEnter(2);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 220px", opacity: e, transform: `translateY(${(1 - e) * 24}px)` }}>
      {props.chapter && <div style={{ fontFamily: MONO, fontSize: 30, color: C.blueSoft, letterSpacing: 1 }}>{props.chapter}</div>}
      <div style={{ fontSize: props.chapter ? 104 : 150, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05, marginTop: 10, display: "flex", alignItems: "center", gap: 28 }}>
        {!props.chapter && <div style={{ width: 54, height: 54, borderRadius: 12, background: C.blue }} />}
        {props.title}
      </div>
      {props.subtitle && <div style={{ fontSize: 44, color: C.muted, marginTop: 24 }}>{props.subtitle}</div>}
      {props.role && <div style={{ fontSize: 34, color: C.muted, marginTop: 22 }}>{props.role}</div>}
      <div style={{ height: 4, width: 160 * e, background: C.blue, borderRadius: 2, marginTop: 40 }} />
    </AbsoluteFill>
  );
}

export function ImageShot({ src, caption, frames }: { src: string; caption?: string; frames: number }) {
  const frame = useCurrentFrame();
  const z = interpolate(frame, [0, frames], [1, 1.08]);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <BrowserWindow title={caption ?? ""} width={1600} height={900} style={{ left: 160, top: 50 }}>
        <Img src={staticFile(src)} style={{ width: 1600, height: 900, objectFit: "cover", objectPosition: "top", transform: `scale(${z})`, transformOrigin: "50% 30%" }} />
      </BrowserWindow>
    </AbsoluteFill>
  );
}

/** Real terminal output, typed out over the shot. Blocks are separated by lines starting with "== ". */
export function Terminal({ text, title, frames }: { text: string; title: string; frames: number }) {
  const frame = useCurrentFrame();
  const shown = Math.floor(interpolate(frame, [6, frames * 0.82], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const lines = text.slice(0, shown).split("\n");
  const visible = lines.slice(-24);
  return (
    <AbsoluteFill>
      <BrowserWindow title={title} width={1600} height={900} style={{ left: 160, top: 50 }}>
        <div style={{ position: "absolute", inset: 0, background: "#0f172a", padding: "26px 34px", fontFamily: MONO, fontSize: 25, lineHeight: 1.5, color: "#e2e8f0", whiteSpace: "pre-wrap" }}>
          {visible.map((l, i) => (
            <div key={i} style={{ color: l.startsWith("== ") ? C.blueSoft : l.startsWith("$ ") ? "#86efac" : /^(Technician|Tests run|\[INFO\] BUILD)/.test(l) ? "#fde68a" : undefined, fontWeight: l.startsWith("== ") ? 500 : 400 }}>
              {l.startsWith("== ") ? l.slice(3) : l || " "}
              {i === visible.length - 1 && <span style={{ background: "#e2e8f0", opacity: Math.floor(frame / 15) % 2 ? 0 : 0.9 }}> </span>}
            </div>
          ))}
        </div>
      </BrowserWindow>
    </AbsoluteFill>
  );
}

export function Numbers() {
  const stats = [
    ["0.8 ms", "to find nearby technicians among 50,000", "PostGIS index, down from 29 ms"],
    ["3% → 78%", "matching precision, top 5", "skills plus profile embeddings"],
    ["0", "wrong AI approvals on 100 labeled jobs", "at any confidence threshold"],
  ];
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: 0 }}>
      <div style={{ display: "flex", gap: 40 }}>
        {stats.map(([big, what, how], i) => {
          const e = useEnter(6 + i * 14);
          return (
            <div key={big} style={{ width: 500, padding: "44px 40px", borderRadius: 18, background: C.panel, boxShadow: `0 0 0 1px ${C.line}`, opacity: e, transform: `translateY(${(1 - e) * 30}px)` }}>
              <div style={{ fontSize: 84, fontWeight: 700, color: C.blueSoft, fontFamily: MONO, letterSpacing: -2 }}>{big}</div>
              <div style={{ fontSize: 32, marginTop: 18, lineHeight: 1.3 }}>{what}</div>
              <div style={{ fontSize: 24, marginTop: 14, color: C.muted }}>{how}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

export function Close() {
  const e = useEnter(4);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: e }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26, fontSize: 120, fontWeight: 700, letterSpacing: -2 }}>
        <div style={{ width: 64, height: 64, borderRadius: 14, background: C.blue }} />
        Dispatch
      </div>
      <div style={{ fontSize: 34, color: C.muted, marginTop: 30 }}>
        Spring Boot · Java 21 · Postgres + PostGIS · Kafka · React · Keycloak · Gemini · SSLCommerz
      </div>
      <div style={{ fontFamily: MONO, fontSize: 36, color: C.blueSoft, marginTop: 44 }}>github.com/md-rashed-zaman/dispatch-platform</div>
    </AbsoluteFill>
  );
}

export { FPS };
