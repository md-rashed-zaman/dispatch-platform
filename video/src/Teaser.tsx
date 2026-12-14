// The 90-second teaser: the key moment of each step, captions only, no voice.
import { AbsoluteFill, Sequence } from "remotion";
import { C, Stage, useEnter } from "./parts";
import type { Shot } from "./story";
import { FPS } from "./timeline";
import { ShotView } from "./Tour";

type Beat = { secs: number; caption?: string; shot: Shot };
const s = (id: string, show: Shot["show"], chapter = 0): Shot => ({ id, chapter, say: "", show });

const BEATS: Beat[] = [
  { secs: 4, shot: s("t0", { kind: "card", title: "Dispatch", subtitle: "Field service, from a message to a paid technician" }) },
  { secs: 9, caption: "A branch's message in, a work order out: AI fills the form", shot: s("t1", { kind: "clip", clip: { rec: "ch1-post", from: "fill", to: "filled+3" }, zoom: { x: 0.38, y: 0.3, scale: 1.45 } }, 1) },
  { secs: 6, caption: "Published to the nearest qualified technicians", shot: s("t2", { kind: "clip", clip: { rec: "ch1-post", from: "publish", to: "end" } }, 1) },
  { secs: 8, caption: "Accepted on a phone, live on the dispatcher's screen in under a second", shot: s("t3", { kind: "split", desk: { rec: "ch2-desk", from: "accept+-2", to: "assigned+4" }, phone: "ch2-phone" }, 2) },
  { secs: 6, caption: "First tap wins. Everyone else is told, plainly", shot: s("t4", { kind: "phone", clip: { rec: "ch2-phone", from: "taken", to: "end" }, caption: "Someone else was quicker" }, 2) },
  { secs: 8, caption: "The client pays first; the money is held until the work is approved", shot: s("t5", { kind: "clip", clip: { rec: "ch3-desk", from: "fund", to: "end" } }, 3) },
  { secs: 7, caption: "Photos straight from the phone to storage", shot: s("t6", { kind: "phone", clip: { rec: "ch4-phone", from: "start", to: "needs-approval" }, caption: "Photos as proof" }, 4) },
  { secs: 9, caption: "AI checks every photo against the checklist, and shows its evidence", shot: s("t7", { kind: "clip", clip: { rec: "ch5-desk", from: "ai-check", to: "send-back" }, zoom: { x: 0.5, y: 0.5, scale: 1.3 } }, 5) },
  { secs: 9, caption: "Sent back with a reason; the phone knows within seconds", shot: s("t8", { kind: "split", desk: { rec: "ch5-desk", from: "sent-back+-3", to: "phone-sees+3" }, phone: "ch5-phone" }, 5) },
  { secs: 8, caption: "Approved: 10% to the platform, the rest to the technician", shot: s("t9", { kind: "split", desk: { rec: "ch5-desk", from: "approve", to: "end" }, phone: "ch5-phone" }, 5) },
  { secs: 9, shot: s("t10", { kind: "numbers" }, 8) },
  { secs: 7, shot: s("t11", { kind: "close" }, 9) },
];

const frames = (b: Beat) => Math.round(b.secs * FPS);
export const teaserFrames = BEATS.reduce((n, b) => n + frames(b), 0);

export function Teaser() {
  let at = 0;
  return (
    <Stage>
      {BEATS.map((b) => {
        const from = at;
        at += frames(b);
        return (
          <Sequence key={b.shot.id} from={from} durationInFrames={frames(b)}>
            <ShotView t={{ shot: b.shot, frames: frames(b) }} />
            {b.caption && <Lower text={b.caption} />}
          </Sequence>
        );
      })}
    </Stage>
  );
}

function Lower({ text }: { text: string }) {
  const e = useEnter(6);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 40 }}>
      <div style={{ opacity: e, transform: `translateY(${(1 - e) * 16}px)`, background: "rgba(2,6,23,.88)", borderLeft: `6px solid ${C.blue}`,
        padding: "16px 30px", borderRadius: 10, fontSize: 40, fontWeight: 600, maxWidth: 1600 }}>{text}</div>
    </AbsoluteFill>
  );
}
