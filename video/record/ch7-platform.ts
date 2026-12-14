// Chapter 7: the platform admin, in the API's own Swagger UI: raises the auto-approval experiment from 20% to 50%
// of companies with a reason, reads the audit of that change, confirms Rahim's payout and checks the ledger.
import type { Locator, Page } from "playwright";
import { API, DESKTOP, click, scene, scrollTo, sleep, type } from "./lib.ts";

const op = (p: Page, id: string) => p.locator(`#operations-${id}`);

async function open(p: Page, id: string) {
  const block = op(p, id);
  await scrollTo(p, block);
  await click(p, block.locator(".opblock-summary-control").first());
  await click(p, block.getByRole("button", { name: "Try it out" }));
  return block;
}
async function param(p: Page, block: Locator, name: string, value: string) {
  await type(p, block.locator(`tr[data-param-name="${name}"] input`), value, 30);
}
async function execute(p: Page, block: Locator) {
  await click(p, block.getByRole("button", { name: "Execute" }));
  const res = block.locator(".live-responses-table .response-col_status").first();
  await res.waitFor({ timeout: 15000 });
  await sleep(500);
  await scrollTo(p, block.locator(".live-responses-table").first());
}

export async function ch7() {
  const s = await scene("ch7-swagger", { user: "ops.admin", size: DESKTOP, path: `${API}/swagger-ui/index.html` });
  const p = s.page;
  await p.locator(".opblock").first().waitFor();
  s.mark("start");
  await sleep(2500);
  // Sign in to Swagger UI (Keycloak remembers ops.admin, so the popup closes by itself).
  await click(p, p.locator(".auth-wrapper .authorize"));
  const popup = p.waitForEvent("popup");
  await click(p, p.locator(".modal-ux .auth-btn-wrapper .authorize"));
  await (await popup).waitForEvent("close", { timeout: 20000 });
  await sleep(800);
  await click(p, p.locator(".modal-ux .btn-done"));
  s.mark("signed-in");

  const get = await open(p, "Feature_flags-get");
  await param(p, get, "key", "ai.auto-approve");
  await execute(p, get);
  s.mark("flag-read");
  await sleep(4000);
  const version = (await get.locator(".live-responses-table .response-col_description pre").first().innerText()).match(/"version":\s*(\d+)/)![1];
  await click(p, get.locator(".opblock-summary-control").first());

  const change = await open(p, "Feature_flags-change");
  await param(p, change, "key", "ai.auto-approve");
  await param(p, change, "If-Match", `"${version}"`);
  const body = change.locator("textarea.body-param__text");
  await scrollTo(p, body);
  await body.fill("");
  await type(p, body, `{
  "enabled": true,
  "rolloutPercent": 50,
  "allowTenants": [],
  "denyTenants": [],
  "reason": "Week 2 of the experiment: no wrong approvals in 20%, widening to 50%"
}`, 12);
  s.mark("flag-change");
  await sleep(1000);
  await execute(p, change);
  s.mark("flag-changed");
  await sleep(4500);
  await click(p, change.locator(".opblock-summary-control").first());

  const changes = await open(p, "Feature_flags-changes");
  await param(p, changes, "key", "ai.auto-approve");
  await execute(p, changes);
  s.mark("audit");
  await sleep(5000);
  await click(p, changes.locator(".opblock-summary-control").first());

  const payouts = await open(p, "Ledger_and_payouts-pendingPayouts");
  await execute(p, payouts);
  s.mark("payouts");
  await sleep(4000);
  const payoutId = (await payouts.locator(".live-responses-table .response-col_description pre").first().innerText()).match(/"id":\s*"([0-9a-f-]{36})"/)![1];
  await click(p, payouts.locator(".opblock-summary-control").first());

  const confirm = await open(p, "Ledger_and_payouts-confirm_1");
  await param(p, confirm, "id", payoutId);
  const ref = confirm.locator("textarea.body-param__text");
  await scrollTo(p, ref);
  await ref.fill("");
  await type(p, ref, '{ "bankReference": "BEFTN-20261215-004417" }', 18);
  await execute(p, confirm);
  s.mark("payout-confirmed");
  await sleep(4000);
  await click(p, confirm.locator(".opblock-summary-control").first());

  const totals = await open(p, "Ledger_and_payouts-totals");
  await execute(p, totals);
  s.mark("totals");
  await sleep(2500);
  // the verdict, "balanced": true, is the last line of the response
  await totals.locator(".live-responses-table .response-col_description pre").first()
    .evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
  await sleep(4000);
  await s.finish();
}
