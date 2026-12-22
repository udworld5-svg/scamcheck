import { describe, it, expect } from "vitest";
import { parseMessage, parseUserDetails } from "../src/lib/parse.js";

describe("parseMessage", () => {
  it("finds a UPI ID and ignores email addresses", () => {
    const parsed = parseMessage("Approve request to ramesh.cash@ybl or write to help@bank.com");
    expect(parsed.upiIds).toEqual(["ramesh.cash@ybl"]);
  });

  it("finds Indian mobile numbers", () => {
    const parsed = parseMessage("Call 9876543210 or +91 91234 56780 now");
    expect(parsed.phones).toContain("9876543210");
    expect(parsed.phones.some((p) => p.endsWith("9123456780"))).toBe(true);
  });

  it("finds Rs amounts with commas and decimals", () => {
    const parsed = parseMessage("Pay Rs 1,250.50 or Rs. 4,999 today");
    expect(parsed.amounts).toContain(1250.5);
    expect(parsed.amounts).toContain(4999);
  });

  it("understands word amounts", () => {
    expect(parseMessage("You won 1.5 crore").amounts).toContain(15000000);
    expect(parseMessage("send 2 lakh now").amounts).toContain(200000);
  });

  it("classifies links", () => {
    const parsed = parseMessage("update at http://kyc-verify.xyz and bit.ly/abc");
    expect(parsed.hasLink).toBe(true);
    expect(parsed.urls.map((u) => u.host)).toEqual(["kyc-verify.xyz", "bit.ly"]);
  });

  it("does not treat ordinary text as a UPI ID", () => {
    expect(parseMessage("Your OTP is 448219, valid 10 minutes").upiIds).toEqual([]);
  });
});

describe("parseUserDetails", () => {
  it("keeps a valid UPI ID and drops junk", () => {
    expect(parseUserDetails({ upi: " Test.User@YBL " }).upiId).toBe("test.user@ybl");
    expect(parseUserDetails({ upi: "not a upi" }).upiId).toBe("");
  });

  it("cleans phone and amount", () => {
    const d = parseUserDetails({ phone: "+91 98765-43210", amount: "Rs 4,999" });
    expect(d.phone).toBe("+919876543210");
    expect(d.amount).toBe(4999);
  });
});
