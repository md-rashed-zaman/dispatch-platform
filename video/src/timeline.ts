// Turns the story into frames: each shot lasts as long as its voice line (plus a breath), and each recording span
// maps to a start frame and a playback rate in its recording.
import recordings from "../public/rec/index.json";
import voices from "../public/voice/durations.json";
import type { Shot, Span } from "./story";

export const FPS = 30;
const LEAD = 0.35; // seconds of picture before the voice starts
const TAIL = 0.5; // and after it ends
const MAX_RATE = 2.2; // faster than this, typing and cursor moves stop reading as a person

type Rec = { started: number; size: { width: number; height: number }; marks: Record<string, number> };
const REC = recordings as Record<string, Rec>;
const VOICE = voices as Record<string, { seconds: number }>;

export const rec = (name: string) => {
  const r = REC[name];
  if (!r) throw new Error(`No recording ${name}: run record/run.ts and prepare.ts`);
  return r;
};

/** "label" or "label+3" (seconds, may be negative) -> ms into the recording. */
export function markMs(name: string, at: string) {
  const [label, plus] = at.split("+");
  const ms = rec(name).marks[label];
  if (ms === undefined) throw new Error(`No mark "${label}" in ${name}`);
  return ms + (plus ? Number(plus) * 1000 : 0);
}

/** Where to read a span: the source frame to start at, how fast to play, and for how many frames before holding. */
export function playback(span: Span, shotFrames: number) {
  const from = markMs(span.rec, span.from);
  const to = markMs(span.rec, span.to);
  const length = (to - from) / 1000;
  const rate = Math.min(MAX_RATE, Math.max(1, length / (shotFrames / FPS)));
  const playFrames = Math.min(shotFrames, Math.round((length / rate) * FPS));
  return { startFrame: Math.round((from / 1000) * FPS), rate, playFrames };
}

/** The same wall-clock moment in another recording made alongside (desktop and phone). */
export function alongside(span: Span, other: string): Span {
  const at = rec(span.rec).started + markMs(span.rec, span.from);
  const ms = at - rec(other).started;
  const len = markMs(span.rec, span.to) - markMs(span.rec, span.from);
  // expressed against the other recording's "ready" mark, which always exists
  const ready = rec(other).marks.ready;
  return { rec: other, from: `ready+${(ms - ready) / 1000}`, to: `ready+${(ms - ready + len) / 1000}` };
}

export const voiceSeconds = (id: string) => VOICE[id]?.seconds ?? 0;

export function timed(story: Shot[]) {
  let at = 0;
  return story.map((shot) => {
    const voice = voiceSeconds(shot.id);
    const min = shot.show.kind === "card" ? 3.2 : shot.show.kind === "close" ? 7 : 2.5;
    const frames = Math.ceil(Math.max(min, voice + LEAD + TAIL) * FPS);
    const t = { shot, from: at, frames, voiceFrom: Math.round(LEAD * FPS), voiceFrames: Math.round(voice * FPS) };
    at += frames;
    return t;
  });
}
export type Timed = ReturnType<typeof timed>[number];
