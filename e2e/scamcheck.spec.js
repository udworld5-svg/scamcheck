import { test, expect } from "@playwright/test";

const SCAM = "Dear SBI customer, your KYC has expired. Your account will be blocked in 24 hours. Update now at http://sbi-kyc-verify.xyz";
const SAFE = "Your SBI A/c XX8891 has been debited Rs 450 on 22-12-26 to VPA tea.shop@ybl. Balance 12,300. Do not share your OTP with anyone.";

async function checkMessage(page, text) {
  await page.fill("#message-input", text);
  await page.click("#check-button");
  await expect(page.locator(".verdict-label")).toBeVisible();
}

test.describe("ScamCheck", () => {
  test("home screen shows the promise and the three tabs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "ScamCheck" })).toBeVisible();
    await expect(page.locator(".privacy-line")).toHaveText(/Nothing is sent anywhere/);
    await expect(page.locator("#message-input")).toBeVisible();
    await expect(page.locator(".tab")).toHaveCount(3);
    await expect(page.locator("link[rel=manifest]")).toHaveCount(1);
  });

  test("a fake KYC message is High risk with red flags", async ({ page }) => {
    await page.goto("/");
    await checkMessage(page, SCAM);
    await expect(page.locator(".verdict-label")).toHaveAttribute("data-verdict", "high");
    await expect(page.locator(".verdict-label")).toHaveText("High risk");
    const score = Number(await page.locator(".score-number").innerText().then((t) => t.split("/")[0]));
    expect(score).toBeGreaterThanOrEqual(70);
    const flags = page.locator(".flag");
    expect(await flags.count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator(".flag-title").first()).toBeVisible();
    const flagText = await page.locator(".flag").allInnerTexts();
    expect(flagText.join(" ")).toMatch(/KYC|blocked|Link|domain|hours/i);
    expect(flagText.join(" ")).toMatch(/link|domain/i);
    await expect(page.getByText("Report the fraud to 1930")).toBeVisible();
    await expect(page.locator("#copy-note")).toBeVisible();
  });

  test("a real bank SMS looks safe", async ({ page }) => {
    await page.goto("/");
    await checkMessage(page, SAFE);
    await expect(page.locator(".verdict-label")).toHaveAttribute("data-verdict", "safe");
    await expect(page.locator(".verdict-label")).toHaveText("Looks safe");
    const score = Number(await page.locator(".score-number").innerText().then((t) => t.split("/")[0]));
    expect(score).toBeLessThan(40);
    await expect(page.locator(".flag")).toHaveCount(0);
  });

  test("a UPI collect scam is caught", async ({ page }) => {
    await page.goto("/");
    await checkMessage(page, "Hello, I sent you Rs 5,000 by mistake. Please approve the UPI collect request to return it.");
    await expect(page.locator(".verdict-label")).toHaveAttribute("data-verdict", "high");
    const flags = (await page.locator(".flag").allInnerTexts()).join(" ");
    expect(flags).toMatch(/UPI collect request/i);
  });

  test("too short input shows a clear error", async ({ page }) => {
    await page.goto("/");
    await page.fill("#message-input", "hi");
    await page.click("#check-button");
    await expect(page.locator("#input-error")).toBeVisible();
    await expect(page.locator("#input-error")).toHaveText(/more of the message/i);
  });

  test("history saves checks, survives a reload and can be cleared", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto("/");
    await checkMessage(page, SCAM);
    await checkMessage(page, SAFE);

    await page.click('.tab[data-view="history"]');
    await expect(page.locator(".history-item")).toHaveCount(2);
    await expect(page.locator(".history-item").first()).toContainText("Looks safe");

    await page.reload();
    await page.click('.tab[data-view="history"]');
    await expect(page.locator(".history-item")).toHaveCount(2);

    await page.click("#clear-history");
    await expect(page.locator(".history-item")).toHaveCount(0);
    await expect(page.locator(".empty-state")).toContainText("No messages checked yet");
  });

  test("history item reopens the message in the checker", async ({ page }) => {
    await page.goto("/");
    await checkMessage(page, SCAM);
    await page.click('.tab[data-view="history"]');
    await page.locator(".history-item").first().click();
    await expect(page.locator(".verdict-label")).toHaveAttribute("data-verdict", "high");
    await expect(page.locator("#message-input")).toHaveValue(SCAM);
  });

  test("how it works shows the evaluation numbers", async ({ page }) => {
    await page.goto("/");
    await page.click('.tab[data-view="how"]');
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await expect(page.locator("#eval-table tr")).toHaveCount(4);
    await expect(page.locator("#confusion")).toContainText("True scam, caught");
    await expect(page.locator("#eval-detail")).toContainText("cross-validation");
    await expect(page.getByText("the training messages are synthetic", { exact: false })).toBeVisible();
  });

  test("the app still checks messages with no network", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "ScamCheck" })).toBeVisible();
    await checkMessage(page, SCAM);
    await expect(page.locator(".verdict-label")).toHaveAttribute("data-verdict", "high");
    await context.setOffline(false);
  });
});
