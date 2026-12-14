// The feature tour, shot by shot: what's on screen and what the narrator says over it. The voice generator
// (narration/tts.ts) reads the lines; the edit (Tour.tsx) times each shot to its line.
//
// A clip plays a recording (public/rec/<rec>.webm) between two of its marks; "+3" after a mark adds seconds.
// A split plays the desktop span with the phone recording made at the same moments beside it.

export type Span = { rec: string; from: string; to: string };
export type Visual =
  | { kind: "card"; chapter?: string; title: string; subtitle?: string; role?: string }
  | { kind: "clip"; clip: Span; zoom?: { x: number; y: number; scale: number } }
  | { kind: "split"; desk: Span; phone: string } // the phone shows the same moments as the desktop span
  | { kind: "phone"; clip: Span; caption?: string }
  | { kind: "image"; src: string; caption?: string }
  | { kind: "terminal"; src: string; title: string; from?: number; to?: number }
  | { kind: "numbers" }
  | { kind: "close" };
export type Shot = { id: string; chapter: number; say: string; show: Visual };

const chapter = (n: number, title: string, role: string, say: string): Shot => ({
  id: `c${n}`,
  chapter: n,
  say,
  show: { kind: "card", chapter: `Chapter ${n}`, title, role },
});

export const STORY: Shot[] = [
  {
    id: "open",
    chapter: 0,
    say:
      "The vault camera at Meghna Bank's Gulshan branch has stopped working. This is Dispatch, a platform that gets a job " +
      "like this to a nearby, qualified technician, checks the work, and moves the money. We'll follow this one job through " +
      "every role, and then look underneath at why it holds up.",
    show: { kind: "card", title: "Dispatch", subtitle: "One job, every role, end to end" },
  },

  chapter(1, "Post a job", "Dispatcher · desktop", "Chapter one. The dispatcher posts the job."),
  {
    id: "1a",
    chapter: 1,
    say:
      "Nadia is a dispatcher at the bank. Her list shows every job and where it stands. The green Live dot means changes " +
      "arrive the moment they happen, over a server-sent event stream. There's no refresh button.",
    show: { kind: "clip", clip: { rec: "ch1-post", from: "ready", to: "form" } },
  },
  {
    id: "1b",
    chapter: 1,
    say:
      "The branch sent a message. She pastes it as it is, and asks AI to fill the form. One call to Gemini reads it, fills " +
      "the title, address, time window and budget, and says what's still missing: here, the exact location.",
    show: { kind: "clip", clip: { rec: "ch1-post", from: "form", to: "filled+3" }, zoom: { x: 0.38, y: 0.3, scale: 1.45 } },
  },
  {
    id: "1c",
    chapter: 1,
    say:
      "She adds the coordinates. Then, from the description, AI suggests the skills the job needs, from the platform's fixed " +
      "list. It suggests CCTV. She can take it, add others, or ignore it. The AI only suggests.",
    show: { kind: "clip", clip: { rec: "ch1-post", from: "filled+3", to: "suggested+2" }, zoom: { x: 0.45, y: 0.55, scale: 1.35 } },
  },
  {
    id: "1d",
    chapter: 1,
    say:
      "She writes what the photos must show. That checklist matters later: it's what the AI will check the technician's photos against.",
    show: { kind: "clip", clip: { rec: "ch1-post", from: "suggested+2", to: "publish" }, zoom: { x: 0.45, y: 0.75, scale: 1.35 } },
  },
  {
    id: "1e",
    chapter: 1,
    say:
      "She publishes. Dispatch finds verified technicians in range who have the skill, ranks them by distance and by how well " +
      "their profile fits the job, and offers it to the best few at once. The status says Offered.",
    show: { kind: "clip", clip: { rec: "ch1-post", from: "publish", to: "end" } },
  },

  chapter(2, "Win the job", "Technician · phone", "Chapter two. A technician wins the job."),
  {
    id: "2a",
    chapter: 2,
    say:
      "Rahim is a CCTV technician who lives nearby. His phone shows the offer: what, where, when, the pay, and how long it " +
      "stays open. Other technicians got the same offer.",
    show: { kind: "split", desk: { rec: "ch2-desk", from: "start", to: "accept" }, phone: "ch2-phone" },
  },
  {
    id: "2b",
    chapter: 2,
    say:
      "He taps Accept. On Nadia's screen, the job turns Assigned in under a second, with Rahim's rating and skills. If several " +
      "technicians tap at the same instant, exactly one wins. We'll prove that at the end.",
    show: { kind: "split", desk: { rec: "ch2-desk", from: "accept", to: "end" }, phone: "ch2-phone" },
  },
  {
    id: "2c",
    chapter: 2,
    say:
      "A second job was offered to him too, but another technician got there first. So when Rahim taps Accept, he's told " +
      "exactly that, in plain words, not an error code.",
    show: { kind: "phone", clip: { rec: "ch2-phone", from: "taken", to: "end" }, caption: "Someone else was quicker" },
  },

  chapter(3, "Pay, held until approval", "Dispatcher · technician", "Chapter three. The bank pays, and Dispatch holds the money."),
  {
    id: "3a",
    chapter: 3,
    say: "Rahim tries to start the job. He can't yet: the bank hasn't paid. Money first protects the technician.",
    show: { kind: "split", desk: { rec: "ch3-desk", from: "start", to: "fund" }, phone: "ch3-phone" },
  },
  {
    id: "3b",
    chapter: 3,
    say:
      "Nadia funds the job. Dispatch sends her to the payment provider, SSLCommerz, Bangladesh's gateway for cards and mobile " +
      "money. Locally, a stand-in page plays its part. The payment is captured and held: nobody receives it until she approves the work.",
    show: { kind: "clip", clip: { rec: "ch3-desk", from: "fund", to: "end" } },
  },
  {
    id: "3c",
    chapter: 3,
    say: "Now Start job works.",
    show: { kind: "phone", clip: { rec: "ch3-phone", from: "funded", to: "end" }, caption: "Funded: the job can start" },
  },

  chapter(4, "Do the work", "Technician · phone", "Chapter four. Rahim does the work."),
  {
    id: "4a",
    chapter: 4,
    say:
      "Rahim replaces the camera's board and takes photos with his phone. They upload straight to object storage through a " +
      "short-lived signed link, so photos never pass through the application server.",
    show: { kind: "phone", clip: { rec: "ch4-phone", from: "start", to: "notes" }, caption: "Photos go straight to storage" },
  },
  {
    id: "4b",
    chapter: 4,
    say: "He adds a note for the bank, and submits for approval.",
    show: { kind: "phone", clip: { rec: "ch4-phone", from: "notes", to: "needs-approval" }, caption: "Submit for approval" },
  },
  {
    id: "4c",
    chapter: 4,
    say: "On Nadia's list, the job moves to Needs your approval, live.",
    show: { kind: "split", desk: { rec: "ch4-desk", from: "needs-approval+-2", to: "end" }, phone: "ch4-phone" },
  },

  chapter(5, "AI checks, people decide", "Dispatcher · technician", "Chapter five. The AI checks the photos, and people decide."),
  {
    id: "5a",
    chapter: 5,
    say:
      "Nadia opens the job. The AI check has already run: a vision model compared the photos with the checklist, item by item, " +
      "and shows its evidence. The replaced board isn't in any photo, so the AI doesn't approve. It asks a person to review.",
    show: { kind: "clip", clip: { rec: "ch5-desk", from: "start", to: "send-back" }, zoom: { x: 0.5, y: 0.5, scale: 1.3 } },
  },
  {
    id: "5b",
    chapter: 5,
    say: "She agrees, and sends it back with a reason in plain words.",
    show: { kind: "clip", clip: { rec: "ch5-desk", from: "send-back", to: "sent-back" }, zoom: { x: 0.5, y: 0.5, scale: 1.3 } },
  },
  {
    id: "5c",
    chapter: 5,
    say:
      "Rahim's phone picks it up within ten seconds: sent back, with her reason. Phones check for changes every few seconds " +
      "instead of holding a stream open, which is kinder to batteries and patchy mobile networks.",
    show: { kind: "split", desk: { rec: "ch5-desk", from: "sent-back", to: "phone-sees+3" }, phone: "ch5-phone" },
  },
  {
    id: "5d",
    chapter: 5,
    say: "He adds a photo of the board, and submits again. His note from the first round goes with it.",
    show: { kind: "phone", clip: { rec: "ch5-phone", from: "phone-sees+3", to: "resubmitted+2" }, caption: "The missing photo" },
  },
  {
    id: "5e",
    chapter: 5,
    say:
      "A new check runs on the new photos. The board is there now. The AI still can't tell from a photo that the camera works, " +
      "so it leaves that to Nadia. The AI recommends; people decide.",
    show: { kind: "clip", clip: { rec: "ch5-desk", from: "resubmitted", to: "approve" }, zoom: { x: 0.5, y: 0.5, scale: 1.3 } },
  },
  {
    id: "5f",
    chapter: 5,
    say:
      "She approves, and Rahim's phone shows it. The held payment is split in a double-entry ledger: Dispatch keeps a ten " +
      "percent fee, and the rest is owed to Rahim as a payout.",
    show: { kind: "split", desk: { rec: "ch5-desk", from: "approve", to: "end" }, phone: "ch5-phone" },
  },

  chapter(6, "The company admin", "Company admin · desktop", "Chapter six. The company admin, and a second company."),
  {
    id: "6a",
    chapter: 6,
    say:
      "Imran is the bank's admin. The AI usage page shows every AI call the company made: per day, per feature, tokens, and " +
      "cost at the provider's list price. A daily limit caps the spend, and if AI is unavailable, every form still works by hand.",
    show: { kind: "clip", clip: { rec: "ch6-admin", from: "start", to: "end" } },
  },
  {
    id: "6b",
    chapter: 6,
    say: "Now a different company: Shwapno, a supermarket chain. Its dispatcher sees only Shwapno's jobs.",
    show: { kind: "clip", clip: { rec: "ch6-shwapno", from: "start", to: "open-meghna-job" } },
  },
  {
    id: "6c",
    chapter: 6,
    say:
      "Even with the address of the bank's job, she gets nothing. That isolation isn't only a check in the code. Postgres " +
      "row-level security filters every query by company, so one buggy query can't leak another company's data.",
    show: { kind: "clip", clip: { rec: "ch6-shwapno", from: "open-meghna-job", to: "end" } },
  },

  chapter(7, "The platform", "Platform admin · API", "Chapter seven. The people who run the platform."),
  {
    id: "7a",
    chapter: 7,
    say:
      "The platform team works through the API, documented in Swagger and signed in through the same Keycloak. Auto-approval " +
      "is an experiment behind a feature flag: twenty percent of companies may have work approved without a person, when the AI is sure.",
    show: { kind: "clip", clip: { rec: "ch7-swagger", from: "start", to: "flag-read+2" } },
  },
  {
    id: "7b",
    chapter: 7,
    say:
      "The admin widens it to fifty percent. A change needs a reason, and it carries the version the admin read, so two people " +
      "can't silently overwrite each other.",
    show: { kind: "clip", clip: { rec: "ch7-swagger", from: "flag-read+2", to: "flag-changed+2" } },
  },
  {
    id: "7c",
    chapter: 7,
    say: "Every change is kept: who made it, when, why, and from what to what.",
    show: { kind: "clip", clip: { rec: "ch7-swagger", from: "flag-changed+2", to: "audit+4" } },
  },
  {
    id: "7d",
    chapter: 7,
    say: "Rahim's payout is waiting. The admin records the bank transfer's reference, and the payout is done.",
    show: { kind: "clip", clip: { rec: "ch7-swagger", from: "audit+4", to: "payout-confirmed+3" } },
  },
  {
    id: "7e",
    chapter: 7,
    say: "And the ledger totals: debits equal credits, across every account. If they ever didn't, this would say so.",
    show: { kind: "clip", clip: { rec: "ch7-swagger", from: "payout-confirmed+3", to: "end" } },
  },
  chapter(8, "Under the hood", "", "Chapter eight. Under the hood."),
  {
    id: "8a",
    chapter: 8,
    say:
      "Back to that race. This test sends fifty accepts for one job at the same instant, against a real Postgres. Exactly one " +
      "wins, every time. The other forty-nine are told someone was first, and the database agrees with every answer.",
    show: { kind: "terminal", src: "race.txt", title: "./mvnw test -Dtest=FirstAcceptWinsTests" },
  },
  {
    id: "8b",
    chapter: 8,
    say:
      "One job, traced across the application and Kafka in Grafana: each step a span, so a slow or failed step is easy to find.",
    show: { kind: "image", src: "images/trace-across-kafka.png", caption: "One trace across Kafka (Grafana Tempo)" },
  },
  {
    id: "8c",
    chapter: 8,
    say: "The dashboard follows what matters: response times, offers accepted, and the AI calls and their failures.",
    show: { kind: "image", src: "images/observability-dashboard.png", caption: "The Dispatch dashboard (Grafana)" },
  },
  {
    id: "8d",
    chapter: 8,
    say:
      "Some measurements. Finding nearby technicians among fifty thousand takes under a millisecond, with a geographic index. " +
      "Matching on profile text raised precision from three percent to seventy-eight. And on a hundred test jobs, the AI check " +
      "never approved work it shouldn't have.",
    show: { kind: "numbers" },
  },
  {
    id: "8e",
    chapter: 8,
    say:
      "Emails go out through an outbox in the same transaction as the change, so a crash can't lose one. Locally, Mailpit catches them.",
    show: { kind: "clip", clip: { rec: "ch8-mail", from: "start", to: "end" } },
  },
  {
    id: "close",
    chapter: 9,
    say:
      "That's Dispatch: one job, every role, from a message to a paid technician. The code, the decisions behind it, and how " +
      "to run it yourself are on GitHub.",
    show: { kind: "close" },
  },
];
