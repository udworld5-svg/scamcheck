import { describe, it, expect } from "vitest";
import { runRules, RULE_COUNT } from "../src/lib/rules.js";
import { parseMessage } from "../src/lib/parse.js";

const run = (text) => runRules(text, parseMessage(text));

describe("credential rule", () => {
  it("flags a request to share an OTP", () => {
    const r = run("Your card is blocked. Call 7700112233 and share the OTP to reactivate.");
    const flag = r.flags.find((f) => f.id === "asks_credentials");
    expect(flag).toBeTruthy();
    expect(flag.evidence.toLowerCase()).toContain("otp");
  });

  it("flags UPI PIN and CVV requests", () => {
    expect(run("Please enter your UPI PIN to receive money").flags.some((f) => f.id === "asks_credentials")).toBe(true);
    expect(run("Send your card number and CVV to confirm").flags.some((f) => f.id === "asks_credentials")).toBe(true);
  });

  it("does not flag genuine 'never share this OTP' advice", () => {
    for (const text of [
      "123456 is your OTP. Do not share this OTP with anyone.",
      "NEVER share this OTP, not even with bank staff.",
      "Aapka OTP 556677 hai. Kisi ko na dein.",
    ]) {
      expect(run(text).flags.some((f) => f.id === "asks_credentials")).toBe(false);
    }
  });
});

describe("scam family rules", () => {
  it("flags a UPI collect request", () => {
    const r = run("I sent money by mistake, please approve the collect request to get it back.");
    expect(r.flags.some((f) => f.id === "upi_collect")).toBe(true);
  });

  it("flags a digital arrest threat", () => {
    const r = run("This is CBI. You are under digital arrest. Transfer 2 lakh for verification.");
    expect(r.flags.some((f) => f.id === "digital_arrest")).toBe(true);
  });

  it("flags a fake KYC link", () => {
    const r = run("Your KYC expired. Your account will be blocked. Update in 24 hours at http://sbi-kyc-verify.xyz");
    expect(r.flags.some((f) => f.id === "fake_link")).toBe(true);
    expect(r.flags.some((f) => f.id === "threat_disconnect")).toBe(true);
    expect(r.flags.some((f) => f.id === "urgency")).toBe(true);
  });

  it("does not flag a real bank domain", () => {
    const r = run("Your statement is ready at https://www.hdfcbank.com/statement");
    expect(r.flags.some((f) => f.id === "fake_link")).toBe(false);
  });

  it("flags prize bait and a fee to claim", () => {
    const r = run("Congratulations! You won Rs 25 lakh. Pay the processing fee of Rs 4,500 to claim.");
    expect(r.flags.some((f) => f.id === "prize_bait")).toBe(true);
    expect(r.flags.some((f) => f.id === "pay_to_claim")).toBe(true);
  });

  it("flags a work from home job with a fee", () => {
    const r = run("Work from home job. Earn 3000 daily. Pay registration fee to join our telegram group.");
    expect(r.flags.some((f) => f.id === "job_bait")).toBe(true);
  });

  it("flags Devanagari scam text", () => {
    const r = run("आपका बिजली कनेक्शन आज रात काट दिया जाएगा। तुरंत भुगतान करें।");
    expect(r.flags.length).toBeGreaterThan(0);
    expect(r.score).toBeGreaterThan(0);
  });
});

describe("safe messages", () => {
  it("finds no red flags in a normal transaction SMS", () => {
    const r = run("Your A/c XX4432 has been debited Rs 1,250 on 21-12-26. Balance 32,880.15. Thank you.");
    expect(r.flags).toEqual([]);
    expect(r.score).toBe(0);
  });

  it("rewards 'no action needed' wording", () => {
    expect(run("Your KYC is complete. No action is needed from your side.").score).toBe(0);
  });
});

describe("rule output shape", () => {
  it("gives every flag a title, detail and evidence", () => {
    const r = run("You won a lottery. Share your OTP to claim at http://win-prize.top");
    expect(r.flags.length).toBeGreaterThan(1);
    for (const f of r.flags) {
      expect(f.title.length).toBeGreaterThan(5);
      expect(f.detail.length).toBeGreaterThan(10);
      expect(f.evidence.length).toBeGreaterThan(0);
      expect(f.weight).toBeGreaterThan(0);
    }
  });

  it("caps the score at 100 and keeps it non negative", () => {
    const r = run(
      "CBI digital arrest. Share your OTP, CVV and UPI PIN. Approve the collect request. Pay the processing fee within 10 minutes or your connection will be cut. http://x.top",
    );
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.score).toBeGreaterThanOrEqual(55);
  });

  it("has at least ten rules", () => {
    expect(RULE_COUNT).toBeGreaterThanOrEqual(10);
  });
});
