// Chapter 1: the dispatcher posts the vault camera job with the AI intake and skill suggestions.
import { DESKTOP, click, scene, scrollTo, settle, sleep, type } from "./lib.ts";

export const MESSAGE =
  "Vault camera 2 at our Gulshan Avenue branch has shown no picture since last night, the recorder says no signal. " +
  "Need a CCTV technician tomorrow between 10am and 2pm. We can pay up to 3,500 taka.";

export async function ch1() {
  const s = await scene("ch1-post", { user: "dispatcher.meghna", size: DESKTOP, path: "/work-orders" });
  const { page, mark } = s;
  await sleep(2500); // the list, with the Live dot
  mark("list");
  await click(page, page.getByRole("button", { name: "New work order" }).first());
  await settle(page);
  await sleep(1200);
  mark("form");
  await type(page, page.locator("#message"), MESSAGE, 14);
  await sleep(700);
  mark("fill");
  await click(page, page.getByRole("button", { name: "Fill the form" }));
  await page.getByText(/^Filled \d+ field/).waitFor({ timeout: 60000 });
  mark("filled");
  await sleep(3000);
  await scrollTo(page, page.getByLabel("Latitude"));
  await type(page, page.getByLabel("Latitude"), "23.7925", 40);
  await type(page, page.getByLabel("Longitude"), "90.4155", 40);
  await sleep(600);
  mark("suggest");
  await click(page, page.getByRole("button", { name: "Suggest from description" }));
  await page.getByText("Suggested by AI:").waitFor({ timeout: 60000 });
  mark("suggested");
  await sleep(2500);
  const skills = page.getByLabel("Required skills");
  if (!(await skills.inputValue()).includes("cctv")) await click(page, page.getByRole("button", { name: "Add skill cctv" }));
  await sleep(800);
  const budget = page.getByLabel("Budget (BDT)");
  if (!(await budget.inputValue())) await type(page, budget, "3500", 60);
  const checklist = page.getByLabel("Checklist");
  await scrollTo(page, checklist);
  await checklist.fill("");
  await type(page, checklist, "Photo of the vault camera mounted and working\nPhoto of the camera board you replaced", 20);
  await sleep(1200);
  mark("publish");
  await click(page, page.getByRole("button", { name: "Publish", exact: true }));
  await page.waitForURL(/\/work-orders\/[0-9a-f-]{36}$/);
  await settle(page);
  mark("published");
  await sleep(4000);
  await s.finish();
  return page.url().split("/").pop()!;
}
