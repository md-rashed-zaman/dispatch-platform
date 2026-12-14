// The feature tour: every shot of the story, timed to its voice line, with captions.
import { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, Html5Audio, Sequence, staticFile } from "remotion";
import { BrowserWindow, Captions, Card, Clip, Close, ImageShot, Numbers, PhoneFrame, Stage, Terminal, useEnter, who, C } from "./parts";
import { STORY, type Shot } from "./story";
import { alongside, timed, type Timed } from "./timeline";

export const TOUR = timed(STORY);
export const tourFrames = TOUR.reduce((n, t) => n + t.frames, 0);

const CHAPTERS: Record<number, string> = {
  1: "1 · Post a job", 2: "2 · Win the job", 3: "3 · Pay, held", 4: "4 · Do the work", 5: "5 · AI checks, people decide",
  6: "6 · Company admin", 7: "7 · The platform", 8: "8 · Under the hood",
};

export function Tour() {
  return (
    <Stage>
      {TOUR.map((t) => (
        <Sequence key={t.shot.id} from={t.from} durationInFrames={t.frames}>
          <ShotView t={t} />
          <Sequence from={t.voiceFrom} durationInFrames={t.voiceFrames + 2}>
            <Html5Audio src={staticFile(`voice/${t.shot.id}.wav`)} />
          </Sequence>
          {t.shot.show.kind !== "card" && t.shot.show.kind !== "close" && <Captions text={t.shot.say} from={t.voiceFrom} frames={t.voiceFrames} />}
        </Sequence>
      ))}
    </Stage>
  );
}

export function ShotView({ t }: { t: Pick<Timed, "frames"> & { shot: Shot } }) {
  const v = t.shot.show;
  const tag = CHAPTERS[t.shot.chapter];
  const e = useEnter();
  switch (v.kind) {
    case "card":
      return <Card chapter={v.chapter} title={v.title} subtitle={v.subtitle} role={v.role} />;
    case "close":
      return <Close />;
    case "numbers":
      return <Numbers />;
    case "image":
      return <ImageShot src={v.src} caption={v.caption} frames={t.frames} />;
    case "terminal":
      return <TerminalShot src={v.src} title={v.title} from={v.from} to={v.to} frames={t.frames} />;
    case "clip": {
      const width = 1584;
      return (
        <AbsoluteFill style={{ opacity: e }}>
          <BrowserWindow title={who(v.clip.rec)} tag={tag} width={width} height={990} style={{ left: (1920 - width) / 2, top: 26 }}>
            <Clip span={v.clip} frames={t.frames} width={width} zoom={v.zoom} />
          </BrowserWindow>
        </AbsoluteFill>
      );
    }
    case "split": {
      const width = 1240;
      return (
        <AbsoluteFill style={{ opacity: e }}>
          <BrowserWindow title={who(v.desk.rec)} tag={tag} width={width} height={775} style={{ left: 70, top: 120 }}>
            <Clip span={v.desk} frames={t.frames} width={width} />
          </BrowserWindow>
          <PhoneFrame scale={1} label="Rahim, technician  ·  his phone" style={{ left: 1420, top: 70 }}>
            <Clip span={alongside(v.desk, v.phone)} frames={t.frames} width={390} />
          </PhoneFrame>
        </AbsoluteFill>
      );
    }
    case "phone":
      return (
        <AbsoluteFill style={{ opacity: e }}>
          <div style={{ position: "absolute", left: 200, top: 360, width: 860 }}>
            {tag && <div style={{ fontFamily: '"Fira Code", monospace', fontSize: 26, color: C.blueSoft }}>{tag}</div>}
            <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: -1.5, lineHeight: 1.1, marginTop: 14 }}>{v.caption}</div>
            <div style={{ fontSize: 30, color: C.muted, marginTop: 20 }}>Rahim, technician · his phone</div>
          </div>
          <PhoneFrame scale={1.12} style={{ left: 1180, top: 34 }}>
            <Clip span={v.clip} frames={t.frames} width={390 * 1.12} />
          </PhoneFrame>
        </AbsoluteFill>
      );
  }
}

/** Blocks of real terminal output, separated by lines starting with "== ". */
function TerminalShot(props: { src: string; title: string; from?: number; to?: number; frames: number }) {
  const [text, setText] = useState<string | null>(null);
  const [handle] = useState(() => delayRender(`terminal ${props.src}`));
  useEffect(() => {
    fetch(staticFile(`term/${props.src}`))
      .then((r) => r.text())
      .then((all) => {
        const blocks = all.split(/\n(?=== )/);
        setText(blocks.slice(props.from ?? 0, props.to ?? blocks.length).join("\n").trimEnd());
        continueRender(handle);
      });
  }, [props.src, props.from, props.to, handle]);
  return text === null ? null : <Terminal text={text} title={props.title} frames={props.frames} />;
}
