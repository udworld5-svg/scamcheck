import { describe, it, expect } from "vitest";
import { normalize, tokenize, extractUrls, extractFeatures, hostOf } from "../src/lib/text.js";

describe("normalize", () => {
  it("lowercases and collapses whitespace", () => {
    expect(normalize("  HELLO   World \n")).toBe("hello world");
  });

  it("keeps Devanagari text", () => {
    expect(normalize("आपका KYC")).toBe("आपका kyc");
  });

  it("handles null safely", () => {
    expect(normalize(null)).toBe("");
  });
});

describe("tokenize", () => {
  it("splits on punctuation and keeps Hindi words", () => {
    const tokens = tokenize("Rs.4,999 bhejein आज रात");
    expect(tokens).toContain("rs");
    expect(tokens).toContain("आज");
    expect(tokens).toContain("bhejein");
  });
});

describe("extractUrls", () => {
  it("finds a plain http link and marks an unknown domain", () => {
    const urls = extractUrls("pay here http://bijli-bill-pay.top/now");
    expect(urls).toHaveLength(1);
    expect(urls[0].host).toBe("bijli-bill-pay.top");
    expect(urls[0].known).toBe(false);
    expect(urls[0].shortener).toBe(false);
  });

  it("marks short links", () => {
    const urls = extractUrls("update: bit.ly/kyc-fast");
    expect(urls[0].shortener).toBe(true);
    expect(urls[0].host).toBe("bit.ly");
  });

  it("knows a real bank domain", () => {
    const urls = extractUrls("statement at https://www.hdfcbank.com/statement");
    expect(urls[0].host).toBe("hdfcbank.com");
    expect(urls[0].known).toBe(true);
  });

  it("returns nothing for a message without links", () => {
    expect(extractUrls("Your OTP is 123456. Do not share.")).toEqual([]);
  });

  it("parses hosts without scheme", () => {
    expect(hostOf("https://WWW.SBI.co.in/x")).toBe("sbi.co.in");
  });
});

describe("extractFeatures", () => {
  it("adds shape features for links, money and shouting", () => {
    const feats = extractFeatures("URGENT!! Pay Rs 4,999 at http://x-kyc.xyz");
    expect(feats.has("shape:unknown_domain")).toBe(true);
    expect(feats.has("shape:money_ask")).toBe(true);
    expect(feats.has("shape:many_bangs")).toBe(true);
  });

  it("adds word and character n-gram features", () => {
    const feats = extractFeatures("otp bhejein");
    expect(feats.has("w:otp")).toBe(true);
    expect([...feats.keys()].some((k) => k.startsWith("c3:"))).toBe(true);
  });

  it("marks known domains and short links separately", () => {
    expect(extractFeatures("see https://www.hdfcbank.com").has("shape:known_domain")).toBe(true);
    expect(extractFeatures("see bit.ly/abc").has("shape:short_link")).toBe(true);
  });
});
