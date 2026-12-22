// Captures the screenshots used by the README and the demo video.
// Needs `npm run build && npm run preview` running on port 4173.

import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs/screenshots");
mkdirSync(OUT, { recursive: true });

const BASE = process.env.BASE_URL || "http://127.0.0.1:4173";
const SCAM = "Dear SBI customer, your KYC has expired. Your account will be blocked in 24 hours. Update now at http://sbi-kyc-verify.xyz";
const SAFE = "Your SBI A/c XX8891 has been debited Rs 450 on 22-12-26 to VPA tea.shop@ybl. Balance 12,300. Do not share your OTP with anyone.";

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

async function shot(name, target) {
  const path = join(OUT, name);
  if (target) await target.screenshot({ path });
  else await page.screenshot({ path });
  console.log("saved", name);
}

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => navigator.serviceWorker.ready.catch(() => {}));
await page.waitForTimeout(400);
await shot("01-home.png");

await page.fill("#message-input", SCAM);
await page.click("#check-button");
await page.waitForSelector(".verdict-card");
await page.waitForTimeout(600);
await page.locator(".verdict-card").screenshot({ path: join(OUT, "02-high-risk-card.png") });
console.log("saved 02-high-risk-card.png");
await page.screenshot({ path: join(OUT, "02-high-risk.png") });
console.log("saved 02-high-risk.png");
await page.locator("#result").screenshot({ path: join(OUT, "02-high-risk-full.png") });
console.log("saved 02-high-risk-full.png");
await page.locator(".flag-list").screenshot({ path: join(OUT, "06-red-flags.png") });
await page.locator(".action-list").screenshot({ path: join(OUT, "07-safe-actions.png") });
console.log("saved 06-red-flags.png and 07-safe-actions.png");

await page.click("#reset-check");
await page.fill("#message-input", SAFE);
await page.click("#check-button");
await page.waitForSelector(".verdict-card");
await page.waitForTimeout(600);
await page.locator(".verdict-card").screenshot({ path: join(OUT, "03-safe-card.png") });
await page.screenshot({ path: join(OUT, "03-safe.png") });
console.log("saved 03-safe-card.png and 03-safe.png");

await page.click('.tab[data-view="history"]');
await page.waitForTimeout(400);
await page.screenshot({ path: join(OUT, "05-history.png") });
console.log("saved 05-history.png");

await page.click('.tab[data-view="how"]');
await page.waitForTimeout(400);
await page.screenshot({ path: join(OUT, "04-how-it-works.png") });
await page.locator("#view-how").screenshot({ path: join(OUT, "04-how-it-works-full.png") });
console.log("saved 04-how-it-works.png and 04-how-it-works-full.png");

await browser.close();
