import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeMessage, buildComplaintNote, buildActions, verdictForScore } from "../src/lib/analyze.js";

const model = JSON.parse(readFileSync(join(process.cwd(), "src/model/weights.json"), "utf8"));

const SCAM = "Dear customer, your KYC has expired. Account will be frozen in 24 hours. Update now: http://hdfc-kyc-verify.xyz";
const SAFE = "Your A/c XX4432 has been debited Rs 1,250 on 21-12-26 to VPA bigbasket@ybl. Balance 32,880.15. Thank you.";

describe("analyzeMessage", () => {
  it("marks a KYC scam as high risk with red flags", () => {
    const r = analyzeMessage(SCAM, model);
    expect(r.ok).toBe(true);
    expect(r.verdict.key).toBe("high");
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.flags.length).toBeGreaterThanOrEqual(2);
    expect(r.breakdown.ruleHits).toBeGreaterThan(0);
    expect(r.actions.length).toBeGreaterThan(0);
    expect(r.actions.some((a) => a.title.includes("1930"))).toBe(true);
  });

  it("marks a normal bank SMS as looking safe", () => {
    const r = analyzeMessage(SAFE, model);
    expect(r.verdict.key).toBe("safe");
    expect(r.score).toBeLessThan(40);
    expect(r.flags).toEqual([]);
    expect(r.actions[0].title).toMatch(/Nothing looks wrong/);
  });

  it("works on romanised Hinglish", () => {
    const r = analyzeMessage("Bhai aapka account band ho jayega. Turant OTP bhejo 9876543210 par.", model);
    expect(r.verdict.key).toBe("high");
    expect(r.flags.some((f) => f.id === "asks_credentials")).toBe(true);
  });

  it("works on Hindi", () => {
    const r = analyzeMessage("आपका बिजली कनेक्शन आज रात काट दिया जाएगा। 2000 रुपये भेजें।", model);
    expect(r.verdict.key).toBe("high");
  });

  it("asks for more text when the message is too short", () => {
    const r = analyzeMessage("hi", model);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("short");
  });

  it("extracts the money details it finds", () => {
    const r = analyzeMessage("Pay Rs 4,999 to ramesh.cash@ybl or call 9876543210", model);
    expect(r.parsed.upiIds).toContain("ramesh.cash@ybl");
    expect(r.parsed.phones).toContain("9876543210");
    expect(r.parsed.amounts).toContain(4999);
  });

  it("includes user supplied details in the complaint note", () => {
    const r = analyzeMessage(SCAM, model, { upi: "scam@ybl", phone: "9876543210", amount: "5000" });
    const note = buildComplaintNote(r);
    expect(note).toContain("scam@ybl");
    expect(note).toContain("9876543210");
    expect(note).toContain("5,000");
    expect(note).toContain("High risk");
    expect(note).toContain(SCAM);
  });
});

describe("verdict bands", () => {
  it("maps scores to three clear bands", () => {
    expect(verdictForScore(85).key).toBe("high");
    expect(verdictForScore(70).key).toBe("high");
    expect(verdictForScore(69).key).toBe("suspicious");
    expect(verdictForScore(40).key).toBe("suspicious");
    expect(verdictForScore(39).key).toBe("safe");
  });
});

describe("buildActions", () => {
  it("does not repeat the same action", () => {
    const flags = [
      { id: "asks_credentials" },
      { id: "asks_credentials" },
      { id: "fake_link" },
    ];
    const actions = buildActions(flags, verdictForScore(90));
    const titles = actions.map((a) => a.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(actions.length).toBeLessThanOrEqual(5);
  });
});
