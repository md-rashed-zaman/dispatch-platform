// Chapters 3 to 5: the company funds the job (held, not released), Rahim does the work and sends photos, the AI
// checks them, the dispatcher sends it back once, Rahim adds the missing photo, and the dispatcher approves.
import type { Page } from "playwright";
import { DESKTOP, PHONE, click, scene, scrollTo, settle, sleep, type } from "./lib.ts";

const PHOTOS = new URL("../../evals/audit/photos/", import.meta.url).pathname;

async function addPhoto(p: Page, file: string) {
  const add = p.getByRole("button", { name: "Add photo" });
  await scrollTo(p, add);
  const chooser = p.waitForEvent("filechooser");
  await click(p, add);
  await (await chooser).setFiles(PHOTOS + file);
  // uploaded: the pending tile (spinner) is replaced by the photo
  await p.waitForFunction(() => !document.querySelector("li .animate-spin"), null, { timeout: 30000 });
  await sleep(1200);
}

export async function ch3(jobId: string) {
  const desk = await scene("ch3-desk", { user: "dispatcher.meghna", size: DESKTOP, path: `/work-orders/${jobId}` });
  const phone = await scene("ch3-phone", { user: "tech.rahim", size: PHONE, path: `/tech/jobs/${jobId}`, phone: true });
  const [d, p] = [desk.page, phone.page];
  desk.mark("start");
  phone.mark("start");
  await sleep(2500);
  // Rahim tries to start before the money is in.
  phone.mark("too-early");
  await click(p, p.getByRole("button", { name: "Start job" }));
  await p.getByText("hasn't funded this job yet").waitFor();
  await sleep(3500);
  desk.mark("fund");
  await scrollTo(d, d.getByRole("button", { name: "Fund this job" }));
  await click(d, d.getByRole("button", { name: "Fund this job" }));
  await d.getByRole("button", { name: "Pay", exact: true }).waitFor();
  desk.mark("provider");
  await sleep(2500);
  await click(d, d.getByRole("button", { name: "Pay", exact: true }));
  await d.waitForURL((u) => u.pathname === `/work-orders/${jobId}`);
  await d.getByText("Funded", { exact: true }).waitFor({ timeout: 30000 });
  desk.mark("funded");
  phone.mark("funded");
  await sleep(3500);
  phone.mark("started");
  await click(p, p.getByRole("button", { name: "Start job" }));
  await p.getByRole("button", { name: "Submit for approval" }).waitFor();
  await sleep(3000);
  await Promise.all([desk.finish(), phone.finish()]);
}

export async function ch4(jobId: string) {
  const desk = await scene("ch4-desk", { user: "dispatcher.meghna", size: DESKTOP, path: "/work-orders" });
  const phone = await scene("ch4-phone", { user: "tech.rahim", size: PHONE, path: `/tech/jobs/${jobId}`, phone: true });
  const p = phone.page;
  desk.mark("start");
  phone.mark("start");
  await sleep(2000);
  phone.mark("photo");
  await addPhoto(p, "cctv-mounted-1.jpg");
  phone.mark("notes");
  await type(p, p.getByLabel(/Notes for the company/), "Replaced the camera board, the picture is back. Tested with the branch manager.", 22);
  await sleep(1000);
  phone.mark("submit");
  await click(p, p.getByRole("button", { name: "Submit for approval" }));
  await p.getByText("Being checked").first().waitFor();
  const row = desk.page.getByRole("row").filter({ hasText: "Vault camera" });
  await row.getByText("Needs your approval").waitFor({ timeout: 15000 });
  desk.mark("needs-approval");
  phone.mark("needs-approval");
  await sleep(4000);
  await Promise.all([desk.finish(), phone.finish()]);
}

export async function ch5(jobId: string) {
  const desk = await scene("ch5-desk", { user: "dispatcher.meghna", size: DESKTOP, path: "/work-orders" });
  const phone = await scene("ch5-phone", { user: "tech.rahim", size: PHONE, path: `/tech/jobs/${jobId}`, phone: true });
  const [d, p] = [desk.page, phone.page];
  desk.mark("start");
  phone.mark("start");
  await sleep(1500);
  await click(d, d.getByRole("row").filter({ hasText: "Vault camera" }).getByRole("link").first());
  await settle(d);
  const ai = d.locator("section").filter({ has: d.getByRole("heading", { name: "AI check" }) });
  await ai.getByText("The AI recommends; you decide.").waitFor({ timeout: 120000 });
  desk.mark("ai-check");
  await scrollTo(d, ai);
  await sleep(6000); // time to read each item and its evidence
  desk.mark("send-back");
  await click(d, d.getByRole("button", { name: "Send back" }));
  await type(d, d.locator("#reason"), "Please add a photo of the camera board you replaced.", 24);
  await sleep(800);
  await click(d, d.getByRole("dialog").getByRole("button", { name: "Send back" }));
  desk.mark("sent-back");
  phone.mark("sent-back");
  await p.getByText("Sent back by the company").waitFor({ timeout: 20000 });
  phone.mark("phone-sees");
  desk.mark("phone-sees");
  await sleep(4000);
  phone.mark("photo2");
  await addPhoto(p, "cctv-parts-1.jpg");
  await click(p, p.getByRole("button", { name: "Submit for approval" }));
  await p.getByText("Being checked").first().waitFor();
  phone.mark("resubmitted");
  desk.mark("resubmitted");
  // the old round's check gives way to the new one
  await ai.getByText("AI check running…").waitFor({ timeout: 15000 });
  await ai.getByText("The AI recommends; you decide.").waitFor({ timeout: 120000 });
  await sleep(1500);
  desk.mark("ai-check2");
  await scrollTo(d, ai);
  await sleep(5000);
  const approve = d.getByRole("button", { name: "Approve" });
  if (await approve.isVisible()) {
    desk.mark("approve");
    await click(d, approve);
  }
  await d.getByText("Approved", { exact: true }).first().waitFor({ timeout: 20000 });
  desk.mark("approved");
  await p.getByText(/Approved by the company|Approved and paid/).waitFor({ timeout: 30000 });
  phone.mark("approved");
  desk.mark("phone-approved");
  await sleep(4000);
  await Promise.all([desk.finish(), phone.finish()]);
}
