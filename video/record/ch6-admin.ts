// Chapter 6: the company admin's AI usage page, then another company's dispatcher who sees none of Meghna Bank's
// jobs, not even by opening one's address.
import { DESKTOP, click, scene, scrollTo, settle, sleep } from "./lib.ts";

export async function ch6(jobId: string) {
  const admin = await scene("ch6-admin", { user: "admin.meghna", size: DESKTOP, path: "/work-orders" });
  const a = admin.page;
  admin.mark("start");
  await sleep(1500);
  await click(a, a.getByRole("link", { name: "AI usage" }));
  await settle(a);
  admin.mark("usage");
  await sleep(5000);
  await a.mouse.wheel(0, 500);
  await sleep(4500);
  admin.mark("usage-detail");
  await a.mouse.wheel(0, 600);
  await sleep(4500);
  await admin.finish();

  const other = await scene("ch6-shwapno", { user: "dispatcher.shwapno", size: DESKTOP, path: "/work-orders" });
  const o = other.page;
  other.mark("start");
  await sleep(4500);
  other.mark("open-meghna-job");
  await o.goto(`http://localhost:5173/work-orders/${jobId}`);
  await settle(o);
  await sleep(4500);
  other.mark("refused");
  await other.finish();
}
