// Gets the recordings ready for the edit: re-encodes each to constant 30 fps H.264 (exact seeking, fast render),
// gathers every scene's marks into public/rec/index.json, and copies the docs' screenshots and the web app's fonts.
//   node prepare.ts
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";

const REC = new URL("public/rec/", import.meta.url).pathname;
const index: Record<string, { started: number; size: { width: number; height: number }; marks: Record<string, number> }> = {};

for (const f of readdirSync(REC).filter((f) => f.endsWith(".webm"))) {
  const name = f.replace(/\.webm$/, "");
  const meta = JSON.parse(readFileSync(`${REC}${name}.json`, "utf8"));
  index[name] = { started: meta.started, size: meta.size, marks: Object.fromEntries(meta.marks.map((m: { label: string; ms: number }) => [m.label, m.ms])) };
  const mp4 = `${REC}${name}.mp4`;
  if (existsSync(mp4) && statSync(mp4).mtimeMs > statSync(REC + f).mtimeMs) continue;
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", REC + f, "-vf", "fps=30", "-c:v", "libx264", "-preset", "slow",
    "-crf", "14", "-g", "30", "-pix_fmt", "yuv420p", "-an", mp4]);
  console.log(`encoded ${name}`);
}
writeFileSync(`${REC}index.json`, JSON.stringify(index, null, 2));

const IMAGES = new URL("public/images/", import.meta.url).pathname;
mkdirSync(IMAGES, { recursive: true });
for (const img of ["trace-across-kafka.png", "observability-dashboard.png"]) {
  copyFileSync(new URL(`../docs/images/${img}`, import.meta.url).pathname, IMAGES + img);
}
// The web app's own typefaces, from its @fontsource packages (SIL Open Font License).
const FONTS = new URL("public/fonts/", import.meta.url).pathname;
mkdirSync(FONTS, { recursive: true });
for (const [pkg, file] of [
  ["fira-sans", "fira-sans-latin-400-normal.woff2"], ["fira-sans", "fira-sans-latin-500-normal.woff2"],
  ["fira-sans", "fira-sans-latin-600-normal.woff2"], ["fira-sans", "fira-sans-latin-700-normal.woff2"],
  ["fira-code", "fira-code-latin-400-normal.woff2"], ["fira-code", "fira-code-latin-500-normal.woff2"],
]) {
  copyFileSync(new URL(`../web/node_modules/@fontsource/${pkg}/files/${file}`, import.meta.url).pathname, FONTS + file);
}

console.log(`indexed ${Object.keys(index).length} recordings`);
