// The web app's own typefaces (Fira Sans and Fira Code, SIL OFL), loaded before any frame renders.
import { continueRender, delayRender, staticFile } from "remotion";

const faces: [string, string, number][] = [
  ["Fira Sans", "fira-sans-latin-400-normal.woff2", 400],
  ["Fira Sans", "fira-sans-latin-500-normal.woff2", 500],
  ["Fira Sans", "fira-sans-latin-600-normal.woff2", 600],
  ["Fira Sans", "fira-sans-latin-700-normal.woff2", 700],
  ["Fira Code", "fira-code-latin-400-normal.woff2", 400],
  ["Fira Code", "fira-code-latin-500-normal.woff2", 500],
];

const handle = delayRender("fonts");
Promise.all(
  faces.map(([family, file, weight]) =>
    new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight: String(weight) }).load().then((f) => document.fonts.add(f)),
  ),
).then(() => continueRender(handle));

export const SANS = '"Fira Sans", system-ui, sans-serif';
export const MONO = '"Fira Code", ui-monospace, monospace';
