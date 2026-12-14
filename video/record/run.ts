// Records the scenes: node record/run.ts [scene...]   (no args: all, in story order)
import { closeBrowser } from "./lib.ts";
import { execSync } from "node:child_process";
import { ch1 } from "./ch1-post.ts";
import { ch2 } from "./ch2-win.ts";
import { ch3, ch4, ch5 } from "./ch3-5-work.ts";
import { ch6 } from "./ch6-admin.ts";
import { ch7 } from "./ch7-platform.ts";
import { ch8 } from "./ch8-mail.ts";
import { readFileSync, writeFileSync } from "node:fs";

// The story's job id, kept between runs so a later chapter can be retaken alone.
const STATE = new URL("../public/rec/state.json", import.meta.url).pathname;
const state: { jobId?: string } = (() => { try { return JSON.parse(readFileSync(STATE, "utf8")); } catch { return {}; } })();
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2));

const scenes: Record<string, () => Promise<unknown>> = {
  // The story starts from the seeds: no offers or payments from an earlier take.
  ch1: async () => {
    const seed = (f: string) => execSync(`docker compose -f ../infra/compose/docker-compose.yml exec -T postgres psql -q -U dispatch -d dispatch -v ON_ERROR_STOP=1 < ../infra/seed/${f}`, { stdio: "ignore" });
    seed("dev-seed.sql");
    seed("video-seed.sql");
    await fetch("http://localhost:8025/api/v1/messages", { method: "DELETE" }); // Mailpit: only this take's emails
    state.jobId = await ch1();
    save();
  },
  ch2: () => ch2(state.jobId!),
  ch3: () => ch3(state.jobId!),
  ch4: () => ch4(state.jobId!),
  ch5: () => ch5(state.jobId!),
  ch6: () => ch6(state.jobId!),
  ch7: () => ch7(),
  ch8: () => ch8(),
};
const wanted = process.argv.slice(2);
try {
  for (const [name, run] of Object.entries(scenes)) if (!wanted.length || wanted.includes(name)) await run();
} finally {
  await closeBrowser();
}
