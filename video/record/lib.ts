// Helpers for the scripted screen recordings (docs/video/plan.md). Each scene records one browser window to
// public/rec/<name>.webm and writes public/rec/<name>.json with timed marks, so the edit can cut on exact moments
// and line up two windows recorded at the same time.
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const WEB = "http://localhost:5173";
export const API = "http://localhost:8080";
const KC = "http://localhost:8180/realms/dispatch/protocol/openid-connect/token";
export const OUT = new URL("../public/rec/", import.meta.url).pathname;

export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A visible cursor and click ripple: headless video has no pointer, and viewers need to see what is clicked.
const CURSOR = `
addEventListener("DOMContentLoaded", () => {
  const c = document.createElement("div");
  c.id = "__cursor";
  c.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;width:22px;height:22px;left:-40px;top:-40px;" +
    "transform:translate(-3px,-2px);transition:transform .08s";
  c.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 2l15 9.5-6.6 1.4 3.9 7.3-2.7 1.4-3.9-7.4L4 18.6z" ' +
    'fill="#0f172a" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c);
  addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
  addEventListener("mousedown", (e) => {
    c.style.transform = "translate(-3px,-2px) scale(.85)";
    const r = document.createElement("div");
    r.style.cssText = "position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;width:36px;height:36px;" +
      "left:" + (e.clientX - 18) + "px;top:" + (e.clientY - 18) + "px;background:rgba(37,99,235,.28);" +
      "transition:transform .45s ease-out,opacity .45s ease-out";
    document.body.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
    setTimeout(() => r.remove(), 500);
  }, true);
  addEventListener("mouseup", () => { c.style.transform = "translate(-3px,-2px)"; }, true);
});`;

let browser: Browser | undefined;
export async function launch() {
  browser ??= await chromium.launch({ args: ["--lang=en-GB"] });
  return browser;
}
export async function closeBrowser() {
  await browser?.close();
  browser = undefined;
}

export type Scene = {
  name: string;
  page: Page;
  context: BrowserContext;
  /** Notes a moment, in ms since the recording began. */
  mark: (label: string) => void;
  finish: () => Promise<void>;
};

/** Signs in first (not recorded), then opens a recording window already signed in at `path`. */
export async function scene(name: string, opts: { user: string; size: typeof DESKTOP; path: string; phone?: boolean }): Promise<Scene> {
  const b = await launch();
  const dir = join(OUT, `.tmp-${name}`);
  rmSync(dir, { recursive: true, force: true });
  const common = {
    viewport: opts.size,
    timezoneId: "Asia/Dhaka",
    locale: "en-GB",
    colorScheme: "light" as const,
    deviceScaleFactor: 1,
    ...(opts.phone ? { isMobile: true, hasTouch: false } : {}),
  };
  // Signs in inside the recorded window; the edit starts at the "ready" mark, after it.
  const context = await b.newContext({ ...common, recordVideo: { dir, size: opts.size } });
  await context.addInitScript(CURSOR);
  const page = await context.newPage();
  const started = Date.now();
  const marks: { label: string; ms: number; at: number }[] = [];
  const mark = (label: string) => marks.push({ label, ms: Date.now() - started, at: Date.now() });
  await signIn(page, opts.user);
  await page.goto(opts.path.startsWith("http") ? opts.path : WEB + opts.path);
  await page.mouse.move(opts.size.width * 0.6, opts.size.height * 0.55);
  await settle(page);
  mark("ready");
  return {
    name,
    page,
    context,
    mark,
    finish: async () => {
      mark("end");
      const file = await page.video()!.path(); // this window's, not a popup's
      await context.close();
      mkdirSync(OUT, { recursive: true });
      renameSync(file, join(OUT, `${name}.webm`));
      rmSync(dir, { recursive: true, force: true });
      writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ name, started, size: opts.size, marks }, null, 2));
      console.log(`recorded ${name}: ${marks.map((m) => `${m.label}@${(m.ms / 1000).toFixed(1)}s`).join(", ")}`);
    },
  };
}

export async function signIn(page: Page, user: string) {
  await page.goto(WEB);
  await page.locator("#username").fill(user);
  await page.locator("#password").fill("password"); // seed test user (infra/compose/keycloak)
  await page.locator("#kc-login").click();
  await page.waitForURL((u) => u.origin === WEB && !u.search.includes("code="));
}

/** Waits for the app to finish loading what it shows. */
export async function settle(page: Page) {
  // Not "networkidle": the live stream (SSE) keeps a request open for as long as the page is.
  await page.waitForLoadState("load");
  await page.locator('[aria-busy="true"]').first().waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  await sleep(400);
}

/** Glides the cursor to the element, then clicks: reads as a person, not a script. */
export async function click(page: Page, target: Locator, pause = 350) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 28 });
  await sleep(pause);
  await target.click();
}

export async function hover(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 28 });
}

/** Types like a person (fast but visible). */
export async function type(page: Page, target: Locator, text: string, delay = 28) {
  await click(page, target, 200);
  await target.pressSequentially(text, { delay });
}

/** Smooth scroll, so the viewer can follow. */
export async function scrollTo(page: Page, target: Locator) {
  await target.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  await sleep(900);
}

// ---- API, for steps that happen off camera ----

const tokens = new Map<string, { token: string; until: number }>();
export async function token(user: string) {
  const t = tokens.get(user);
  if (t && t.until > Date.now()) return t.token;
  const r = await fetch(KC, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "password", client_id: "dispatch-dev-cli", username: user, password: "password" }),
  });
  if (!r.ok) throw new Error(`token for ${user}: ${r.status}`);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  tokens.set(user, { token: j.access_token, until: Date.now() + (j.expires_in - 30) * 1000 });
  return j.access_token;
}

export async function api<T = unknown>(user: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const r = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${await token(user)}`, "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Runs SQL in the local Postgres container (off camera: setting up a moment the story needs). */
export function sql(query: string) {
  return execFileSync(
    "docker",
    ["compose", "-f", COMPOSE, "exec", "-T", "postgres", "psql", "-U", "dispatch", "-d", "dispatch", "-tAq", "-v", "ON_ERROR_STOP=1", "-c", query],
    { encoding: "utf8" },
  ).trim();
}
const COMPOSE = new URL("../../infra/compose/docker-compose.yml", import.meta.url).pathname;

/** Waits until `check` returns something truthy. */
export async function until<T>(what: string, check: () => Promise<T | undefined | null | false>, timeoutMs = 60000): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await check().catch(() => undefined);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(500);
  }
}

export type Offer = { id: string; workOrderId: string; title: string; status: string };
export const RAHIM = "01930000-0000-7000-8000-0000000000a1";

export async function rahimsOffer(workOrderId: string) {
  return until(`Rahim's offer for ${workOrderId}`, async () => {
    const page = await api<{ items: Offer[] }>("tech.rahim", "GET", "/api/me/offers?limit=50");
    return page.items.find((o) => o.workOrderId === workOrderId && o.status === "OFFERED");
  });
}
