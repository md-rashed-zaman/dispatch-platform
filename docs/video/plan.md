# Dispatch feature video: plan

Two cuts from one recording session:

| Cut | Length | For | Where |
|---|---|---|---|
| **Feature tour** | ~13 min, 8 chapters | interviews, anyone who wants the whole product | YouTube (unlisted), linked from the README |
| **Teaser** | ~90 s | the README's first screen, CV link | MP4 in the README (GitHub plays it inline), GIF fallback |

## The story that runs through it

Meghna Bank's vault camera at the Gulshan branch is down. A dispatcher posts the job, Dispatch offers it to nearby technicians, Rahim wins it on his phone, the bank pays (held, not released), Rahim fixes it and sends photos, the AI checks them, the bank sends it back once, then approves, and the money moves. Every chapter is one role's part of that story; "under the hood" shows why it doesn't break.

## Chapters (feature tour)

| # | Chapter | Role | What's on screen | Length |
|---|---|---|---|---|
| 0 | Cold open | | The broken camera, the end result (approved, paid) in 3 shots, title | 0:20 |
| 1 | Post a job | Dispatcher (desktop) | Sign in; the list with the **Live** dot; **Describe the job**: paste the branch's message, **Fill the form** (AI); **Suggest from description** (skills); checklist; **Publish** | 2:00 |
| 2 | Win the job | Technician (phone) + dispatcher, side by side | Offer card with pay and time left; **Accept job**; the dispatcher's row flips to Assigned within a second. A second job: "Another technician accepted this job first." | 1:30 |
| 3 | Pay, held until approval | Dispatcher | **Fund this job**, the stand-in SSLCommerz page, payment captured; Rahim's **Start job** works only now | 1:00 |
| 4 | Do the work | Technician (phone) + dispatcher | Progress bar, checklist, **Add photo** (camera), notes, **Submit**; dispatcher's row: Needs your approval | 1:30 |
| 5 | AI check, people decide | Dispatcher + technician | AI check panel (per item: met, not met, with evidence); **Send back** with a reason; the phone shows it within 10 s; second photo, resubmit; **Approve**; the ledger: 10% fee, the rest to Rahim | 2:00 |
| 6 | The company admin | Company admin, then another company | **AI usage** page (calls, cost per day and feature); sign in as Shwapno's dispatcher: none of Meghna's jobs, refused by the database itself | 1:00 |
| 7 | The platform | Platform admin (API), AI assistant | Swagger UI: raise the auto-approval flag 20% to 50% with a reason, the audit; confirm Rahim's payout; ledger totals balance. Claude through the MCP server: suggests technicians, previews a reassign and waits for "yes"; ignores an instruction hidden in a job's text | 2:00 |
| 8 | Under the hood | | 50 accepts at once, exactly one wins (test run); one trace across Kafka in Grafana; the observability dashboard; numbers card (geo search 0.8 ms, matching precision 0.03 to 0.78, 0 false AI approvals on 100 jobs); emails in Mailpit | 1:30 |
| 9 | Close | | Live link (Codespaces), GitHub, stack in one line | 0:15 |

The teaser is chapters 1, 2, 4 and 5 cut to their key moment each (publish, accept with the live flip, photo, approved), captions only, no voice.

## How it's made

1. **A video seed** (`infra/seed/video-seed.sql`): a clean company list, jobs with good titles, real-looking photos (the Wikimedia Commons ones from the audit eval, already credited). Recorded on the **local stack**, not the codespace: faster, no public-URL sign-in, nothing to forget to stop.
2. **Scripted browser recordings with Playwright**: every chapter is a script that clicks through the real app and records video, desktop at 1440x900 and the phone at 390x844. Retakes are one command, timing is exact, and nothing shows a mistyped field. Pauses where the voice needs time.
3. **Terminal and Claude scenes**: Claude Code (chapter 7) and the test run (chapter 8) are recorded from a real terminal with `vhs` (scripted terminal recordings), so they're retakeable too.
4. **Edit with Remotion** (React, the same stack as the web app) in `video/`: chapter cards, the side-by-side desktop and phone frame, callouts and captions, the numbers card. Renders 1080p MP4 with ffmpeg (installed).
5. **Narration, text-to-speech**: a script of about 1,700 words (13 min at 130 words a minute), one paragraph per chapter, written to the cut. Voiced by a TTS model: Gemini's TTS first (the key is already in `.env`; check its free-tier limits), a local Piper voice as the fallback. A 20-second sample of each before committing to one. Captions from the same script.
6. **Publish**: YouTube unlisted, README link and teaser, plan step 5.7 ticked.

Before recording, a pixel pass at both sizes, light theme (it reads better in video), and the browser's time zone set to Dhaka so times match the story.

## Time

| Part | Estimate |
|---|---|
| Video seed and photos | 1 h |
| Playwright scripts for 8 chapters | 5 h |
| Terminal scenes | 1 h |
| Remotion edit (cards, split screen, captions) | 5 h |
| Narration script and TTS voice | 2 h |
| Teaser cut, publish, README | 1 h |
| **Total** | about 2 working days |

## Decisions (2026-12-15)

1. **Voice**: AI text-to-speech.
2. **Downloads**: Playwright's browsers, Remotion and `vhs` approved.
3. **Scope**: both cuts, from one recording session.

## Built (2026-12-15)

The code is in [video/](../../video/README.md); the rendered MP4s stay out of git (`video/out/`). What changed from the plan:

1. **No vhs**: the terminal scene is the race test's real output, typed out in the edit. That spared a second download (vhs needs ttyd).
2. **Voice**: Gemini's free tier voices only about ten lines a day per model (2.5 Flash stopped at 11 of 44, 3.8 at 7), so the narration uses Piper, the planned local fallback (`en_US-ryan-high`), for one consistent voice. Gemini stays an option in `narration/tts.ts`.
5. **Length**: the tour came out at about 7.5 minutes, not 13: the voice sets each shot's length, and the recordings needed less.
3. **No Claude scene yet**: the Claude Code CLI's sign-in had expired, and a made-up transcript wasn't an option. After `claude /login`, run `scripts/demo-claude.sh`, save its output as `video/public/term/claude.txt` and add the shot back to `video/src/story.ts`.
4. **Bugs the recording caught, fixed in the app**:
   - After a send-back and resubmission, the dispatcher's page kept showing the previous round's AI check, never the new one, and the approval was then recorded outside the review queue (`DECIDED_ELSEWHERE`), losing the experiment's data for that job.
   - The technician's notes were lost on resubmission: the box started empty after a send-back, so the second submit cleared them.
   - The work order list's time window wrapped onto two lines on some rows.
