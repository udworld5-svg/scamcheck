// Pull structured details out of a message: links, UPI IDs, phone numbers,
// amounts. Used by the rule layer and shown back to the user.

import { extractUrls } from "./text.js";

const UPI_RE = /\b[a-zA-Z0-9][a-zA-Z0-9._-]{1,}@[a-zA-Z]{2,}\b(?![\w.])/g;
const PHONE_RE = /(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g;
const LANDLINE_RE = /(?:\+?91[\s-]?)?\b0?[1-9]\d{2,4}[\s-]?\d{6,8}\b/g;
const AMOUNT_RE = /(?:rs\.?|inr|₹)\s?([\d][\d,]*(?:\.\d{1,2})?)|(?:([\d][\d,]*)\s?(?:rupaye|rupees|rs|रुपये|रुपए))/gi;
const WORD_AMOUNT_RE = /\b(\d+(?:\.\d+)?)\s?(lakh|lac|crore|k)\b/gi;

const UPI_HANDLES = new Set([
  "ybl", "okaxis", "okhdfcbank", "okicici", "oksbi", "paytm", "apl", "axl",
  "upi", "ibl", "jupiteraxis", "yesg", "airtel", "naviaxis", "sliceaxis",
]);

function pickAmounts(text) {
  const out = new Set();
  for (const m of text.matchAll(AMOUNT_RE)) {
    const raw = (m[1] || m[2] || "").replace(/,/g, "");
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) out.add(value);
  }
  for (const m of text.matchAll(WORD_AMOUNT_RE)) {
    const mult = { k: 1000, lakh: 100000, lac: 100000, crore: 10000000 }[m[2].toLowerCase()];
    const value = Number(m[1]) * mult;
    if (Number.isFinite(value)) out.add(value);
  }
  return [...out];
}

function pickPhones(text) {
  const out = new Set();
  for (const m of text.matchAll(PHONE_RE)) out.add(m[0].replace(/[\s-]/g, ""));
  for (const m of text.matchAll(LANDLINE_RE)) {
    const digits = m[0].replace(/[\s-]/g, "");
    if (digits.length >= 10 && ![...out].some((p) => p.endsWith(digits.slice(-10)))) out.add(digits);
  }
  return [...out];
}

export function parseMessage(text) {
  const raw = String(text || "");
  const urls = extractUrls(raw);
  const upiIds = [...new Set([...raw.matchAll(UPI_RE)].map((m) => m[0].toLowerCase()))]
    .filter((id) => {
      const handle = id.split("@")[1];
      return UPI_HANDLES.has(handle) || /^(?:ok|paytm|ybl|apl|axl)/.test(handle);
    });
  return {
    text: raw,
    urls,
    upiIds,
    phones: pickPhones(raw),
    amounts: pickAmounts(raw),
    hasLink: urls.length > 0,
  };
}

/** Optional details the user adds by hand (UPI ID, phone, amount asked). */
export function parseUserDetails({ upi = "", phone = "", amount = "" }) {
  const cleanUpi = String(upi).trim().toLowerCase();
  return {
    upiId: /^[\w.-]{2,}@[a-z]{2,}$/.test(cleanUpi) ? cleanUpi : "",
    phone: String(phone).replace(/[^\d+]/g, ""),
    amount: Number(String(amount).replace(/[^\d.]/g, "")) || 0,
  };
}
