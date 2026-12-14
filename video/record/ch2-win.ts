// Chapter 2: Rahim wins the job on his phone; the dispatcher's page flips to Assigned live. Then a second job
// that another technician took first. Desktop and phone are recorded at the same time; marks line them up.
import { DESKTOP, PHONE, RAHIM, api, click, rahimsOffer, scene, sleep, sql } from "./lib.ts";

/** A second CCTV job nearby, published off camera, so Rahim has two offers. */
async function secondJob() {
  const tomorrow = new Date(Date.now() + 6 * 3600000 + 86400000); // Dhaka is UTC+6
  const at = (h: number) => new Date(Date.UTC(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), h - 6)).toISOString();
  const wo = await api<{ id: string }>("dispatcher.meghna", "POST", "/api/work-orders", {
    title: "ATM booth camera recorder keeps rebooting",
    description: "The recorder in the Gulshan 2 ATM booth restarts every few minutes, so there are gaps in the footage.",
    siteAddress: "ATM booth, Gulshan 2 circle, Dhaka",
    site: { latitude: 23.7946, longitude: 90.4143 },
    requiredSkills: ["cctv"],
    timeWindow: { startsAt: at(15), endsAt: at(18) },
    budget: { minor: 250000, currency: "BDT" },
    checklist: ["Photo of the recorder running"],
  });
  await api("dispatcher.meghna", "POST", `/api/work-orders/${wo.id}/publish`);
  return wo.id;
}

export async function ch2(jobId: string) {
  const otherId = await secondJob();
  const offer = await rahimsOffer(jobId);
  await rahimsOffer(otherId);

  const desk = await scene("ch2-desk", { user: "dispatcher.meghna", size: DESKTOP, path: `/work-orders/${jobId}` });
  const phone = await scene("ch2-phone", { user: "tech.rahim", size: PHONE, path: "/tech", phone: true });
  const p = phone.page;
  desk.mark("start");
  phone.mark("start");
  await sleep(4000); // two offers: pay, place, time left
  const card = p.getByRole("article").filter({ hasText: offer.title });
  phone.mark("accept");
  desk.mark("accept");
  await click(p, card.getByRole("button", { name: "Accept job" }));
  await desk.page.getByText("Assigned", { exact: true }).first().waitFor({ timeout: 15000 });
  desk.mark("assigned");
  phone.mark("assigned");
  await sleep(4500);

  // Another technician takes the second job a moment before Rahim taps (as if they were quicker).
  await click(p, p.getByRole("link", { name: "Jobs" }));
  await sleep(2500);
  const rival = sql(
    `SELECT technician_id FROM offer WHERE work_order_id = '${otherId}' AND technician_id <> '${RAHIM}' LIMIT 1`,
  );
  sql(`UPDATE work_order SET status = 'ASSIGNED', technician_id = '${rival}' WHERE id = '${otherId}';
       UPDATE offer SET status = 'ACCEPTED' WHERE work_order_id = '${otherId}' AND technician_id = '${rival}'`);
  const other = p.getByRole("article").filter({ hasText: "ATM booth camera recorder" });
  phone.mark("taken");
  await click(p, other.getByRole("button", { name: "Accept job" }));
  await other.getByText("Another technician accepted this job first.").waitFor({ timeout: 10000 });
  phone.mark("lost");
  await sleep(4000);
  await Promise.all([desk.finish(), phone.finish()]);
}
