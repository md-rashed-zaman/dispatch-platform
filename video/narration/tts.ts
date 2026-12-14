// Voices the narration with Gemini text-to-speech: one WAV per shot in public/voice/, and durations.json for the
// edit. Lines already voiced (same text, same voice) are kept, so changing one line re-voices only that line.
//   export $(grep ^GEMINI_API_KEY= ../.env) && node narration/tts.ts
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { STORY } from "../src/story.ts";

// Engine: "piper" (local, no quota; PIPER=path to the piper command, PIPER_VOICE=the .onnx voice) or "gemini".
// Gemini's free tier voices only about ten lines a day per model: too few for the whole tour.
const ENGINE = process.env.TTS_ENGINE ?? "piper";
const MODEL = ENGINE === "piper" ? `piper:${(process.env.PIPER_VOICE ?? "").split("/").pop()}` : (process.env.TTS_MODEL ?? "gemini-3.8-flash-tts");
const VOICE = process.env.TTS_VOICE ?? "Charon"; // Gemini's "informative" voice
// Gemini 2.5 TTS takes a "Read aloud ...:" line as direction, but its free tier allows only a few lines a day.
// 3.8 reads any direction out loud (and refuses system instructions), so it gets the bare text and is slowed a
// little afterwards: it speaks at about 200 words a minute, brisk for a walkthrough.
const DIRECTION = MODEL.startsWith("gemini-2.5") ? "Read aloud in a calm, warm, unhurried tone, like a documentary narrator:" : "";
const TEMPO = ENGINE === "piper" || MODEL.startsWith("gemini-2.5") ? 1 : 0.86;
const OUT = new URL("../public/voice/", import.meta.url).pathname;
const key = process.env.GEMINI_API_KEY;
if (ENGINE === "gemini" && !key) throw new Error("GEMINI_API_KEY is not set");
if (ENGINE === "piper" && !(process.env.PIPER && process.env.PIPER_VOICE)) throw new Error("set PIPER and PIPER_VOICE");
mkdirSync(OUT, { recursive: true });

const index = OUT + "durations.json";
const done: Record<string, { hash: string; seconds: number }> = existsSync(index) ? JSON.parse(readFileSync(index, "utf8")) : {};
const only = process.argv.slice(2);

for (const shot of STORY) {
  if (only.length && !only.includes(shot.id)) continue;
  const hash = createHash("sha256").update(`${MODEL}|${VOICE}|${DIRECTION}|${TEMPO}|${shot.say}`).digest("hex").slice(0, 16);
  if (done[shot.id]?.hash === hash && existsSync(`${OUT}${shot.id}.wav`)) continue;
  const pcm = ENGINE === "piper"
    ? piper(shot.say)
    : await speak(DIRECTION ? `${DIRECTION}\n${shot.say}` : shot.say);
  const wav = `${OUT}${shot.id}.wav`;
  // 24 kHz 16-bit mono PCM; trim the silence the model leaves at each end, then a short fade so cuts don't click.
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0",
    "-af", `silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,afade=t=in:d=0.02,atempo=${TEMPO}`,
    "-ar", "48000", wav], { input: pcm });
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], { encoding: "utf8" }));
  const words = shot.say.split(/\s+/).length;
  done[shot.id] = { hash, seconds };
  writeFileSync(index, JSON.stringify(done, null, 2));
  console.log(`${shot.id}: ${seconds.toFixed(1)} s, ${(words / seconds * 60).toFixed(0)} words/min`);
}

/** Raw 22.05 kHz 16-bit mono PCM from Piper, resampled to the 24 kHz the rest of the pipeline expects. */
function piper(text: string): Buffer {
  const raw = execFileSync(process.env.PIPER!, ["-m", process.env.PIPER_VOICE!, "--output-raw", "--length-scale", "1.28", "--sentence-silence", "0.4"],
    { input: text, maxBuffer: 1 << 28 });
  return execFileSync("ffmpeg", ["-loglevel", "error", "-f", "s16le", "-ar", "22050", "-ac", "1", "-i", "pipe:0", "-f", "s16le", "-ar", "24000", "-ac", "1", "pipe:1"],
    { input: raw, maxBuffer: 1 << 28 });
}

async function speak(text: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key!, "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
      }),
    });
    if (r.ok) {
      const j = (await r.json()) as { candidates: { content: { parts: { inlineData?: { data: string } }[] } }[] };
      const data = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
      if (data) return Buffer.from(data, "base64");
    }
    const body = r.ok ? "no audio in the reply" : `${r.status} ${(await r.text()).slice(0, 300)}`;
    if (attempt >= 8 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(`TTS failed: ${body}`);
    const wait = Math.min(60, 5 * 2 ** (attempt - 1));
    console.log(`  retry in ${wait} s (${body.split("\n")[0]})`);
    await new Promise((res) => setTimeout(res, wait * 1000));
  }
}
