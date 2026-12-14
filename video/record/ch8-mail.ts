// Chapter 8: the emails Dispatch sent during the story, caught locally by Mailpit (nothing leaves the machine).
import { DESKTOP, click, scene, sleep } from "./lib.ts";

export async function ch8() {
  const s = await scene("ch8-mail", { user: "dispatcher.meghna", size: DESKTOP, path: "http://localhost:8025/" });
  const p = s.page;
  await p.locator(".message").first().waitFor({ timeout: 15000 });
  s.mark("start");
  await sleep(3500);
  await click(p, p.locator(".message").first());
  await sleep(1000);
  s.mark("email");
  await sleep(5000);
  await s.finish();
}
