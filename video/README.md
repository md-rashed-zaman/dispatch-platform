# Dispatch feature video

Two cuts made from one scripted recording of the real app (plan: [docs/video/plan.md](../docs/video/plan.md)):

| Cut | Length | Composition |
|---|---|---|
| Feature tour, narrated, with captions | about 7.5 min | `Tour` |
| Teaser, captions only | about 90 s | `Teaser` |

Everything on screen is the real product on the local stack: no mock-ups. The terminal and dashboard scenes are real output and screenshots.

## Make it

1. Start the local stack and the app with payments required (`PAYMENTS_REQUIRED=true`), and the web app (`npm run dev` in `web/`). See the repository README.
2. Install: `npm install` here, then `npx playwright install chromium`.
3. Record every scene (about 12 minutes; it reloads `infra/seed/dev-seed.sql` and `video-seed.sql` first):
   `node record/run.ts` (or one chapter: `node record/run.ts ch5`; chapters after the first reuse its job).
4. Voice the narration with Piper (local, open source; only changed lines are re-voiced). Install it in a venv
   (`pip install piper-tts`, then `python -m piper.download_voices en_US-ryan-high`), then:
   `PIPER=<venv>/bin/piper PIPER_VOICE=<dir>/en_US-ryan-high.onnx node narration/tts.ts`
   (`TTS_ENGINE=gemini` uses Gemini instead, with `GEMINI_API_KEY` set; its free tier voices about ten lines a day.)
5. Terminal scene: run the race test and save its output as `public/term/race.txt`.
6. `node prepare.ts`, then preview with `npm run studio`.
7. Render:
   `npx remotion render src/index.ts Tour out/dispatch-feature-tour.mp4` and
   `npx remotion render src/index.ts Teaser out/dispatch-teaser.mp4`.

## How it's put together

- `record/`: Playwright scripts, one per chapter. Each records a browser window and writes timed marks ("accept", "funded"); desktop and phone are recorded at the same time, so the edit can show them side by side, in sync. A drawn cursor shows what is clicked.
- `src/story.ts`: the shot list, what is on screen and what the narrator says. The voice line sets each shot's length; recordings play at real speed (up to 2.2x when a shot is shorter) and hold their last frame.
- `narration/tts.ts`: Piper's `en_US-ryan-high` voice, slowed a little (length scale 1.28). Gemini TTS is the other engine: 2.5 Flash sounds best but its free tier stops after about ten lines a day; 3.8 reads any spoken direction aloud.
- Fonts are the web app's own Fira Sans and Fira Code.
