// Text normalisation and feature extraction shared by the trainer and the app.
// Keeping one implementation means the browser scores messages with exactly
// the feature set the model was trained on.

const URL_WITH_SCHEME = /https?:\/\/[^\s<>"']+/gi;
const SHORT_LINK = /\b(?:bit\.ly|tiny\.cc|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|goo\.gl|ow\.ly|shorturl\.at|t\.me)\/[^\s<>"']*/gi;
const BARE_SUSPICIOUS =
  /\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:xyz|top|online|site|website|click|support|cyou|help|icu|biz|link|shop|store|live|club|info)(?:\/[^\s<>"']*)?/gi;

export const SHORTENERS = new Set([
  "bit.ly", "tiny.cc", "tinyurl.com", "cutt.ly", "rb.gy", "is.gd",
  "goo.gl", "ow.ly", "shorturl.at", "t.me",
]);

// Domains we treat as well known and legitimate. A message that names a bank
// but links somewhere else is a red flag, so the list is used for exactly that.
export const KNOWN_DOMAINS = new Set([
  "hdfcbank.com", "icicibank.com", "onlinesbi.sbi", "sbi.co.in", "axisbank.com",
  "kotak.com", "pnbindia.in", "bankofbaroda.in", "canarabank.com",
  "unionbankofindia.co.in", "idfcfirstbank.com", "yesbank.in", "indusind.com",
  "rbi.org.in", "npci.org.in", "bhimupi.org.in", "amazon.in", "flipkart.com",
  "indiapost.gov.in", "delhivery.com", "bluedart.com", "fedex.com",
  "meesho.com", "bescom.karnataka.gov.in", "airtel.in", "jio.com", "myntra.com",
  "swiggy.com", "zomato.com", "paytm.com", "phonepe.com", "google.com",
  "irctc.co.in", "licindia.in", "bsnl.co.in",
]);

export function normalize(text) {
  return String(text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function hostOf(url) {
  return String(url)
    .replace(/^[a-z]+:\/\//i, "")
    .split(/[/?#]/)[0]
    .replace(/^www\./i, "")
    .toLowerCase();
}

export function extractUrls(text) {
  // UPI IDs and email addresses look like domains (name@bank, tea.shop@ybl).
  // Mask them first so they are never reported as links.
  const raw = String(text || "").replace(/[\w.+-]+@[\w.-]+/g, " ");
  const found = new Map();
  const add = (u) => {
    const cleaned = u.replace(/[.,;:!?)\]]+$/, "");
    if (!cleaned) return;
    const host = hostOf(cleaned);
    if (!host || !host.includes(".")) return;
    // The same link can match more than one pattern. Key on host + path so it
    // is reported once, with or without the scheme.
    const key = cleaned.replace(/^[a-z]+:\/\//i, "").replace(/^www\./i, "").toLowerCase();
    if (!found.has(key)) found.set(key, { url: cleaned, host });
  };
  for (const re of [URL_WITH_SCHEME, SHORT_LINK, BARE_SUSPICIOUS]) {
    for (const m of raw.matchAll(re)) add(m[0]);
  }
  return [...found.values()].map((entry) => ({
    ...entry,
    shortener: SHORTENERS.has(entry.host),
    known: KNOWN_DOMAINS.has(entry.host),
  }));
}

const WORD_RE = /[\p{L}\p{N}]+/gu;

export function tokenize(text) {
  return normalize(text).match(WORD_RE) || [];
}

function charNgrams(token) {
  const out = [];
  const padded = ` ${token} `;
  for (const n of [3, 4]) {
    for (let i = 0; i + n <= padded.length; i += 1) {
      out.push(`c${n}:${padded.slice(i, i + n)}`);
    }
  }
  return out;
}

function bucket(value, edges) {
  for (let i = 0; i < edges.length; i += 1) if (value <= edges[i]) return i;
  return edges.length;
}

/** Feature map for one message. Sparse: feature name -> 1 (or a small weight). */
export function extractFeatures(text, parsed = null) {
  const raw = String(text || "");
  const words = tokenize(raw);
  const feats = new Map();
  const bump = (key, amount = 1) => feats.set(key, (feats.get(key) || 0) + amount);

  for (const w of words) {
    if (w.length < 2) continue;
    bump(`w:${w}`);
    if (/^\d+$/.test(w) && w.length >= 5) bump("shape:long_number");
  }

  // Character n-grams catch spelling variants and romanised Hinglish forms.
  for (const w of words) {
    if (w.length < 3 || /^\d+$/.test(w)) continue;
    for (const g of charNgrams(w)) bump(g);
  }

  const urls = parsed ? parsed.urls : extractUrls(raw);
  const letters = raw.replace(/[^\p{L}]/gu, "").length;
  const upper = raw.replace(/[^\p{Lu}]/gu, "").length;

  bump(`num:urls_${bucket(urls.length, [0, 1, 2])}`);
  if (urls.some((u) => u.shortener)) bump("shape:short_link");
  if (urls.some((u) => u.known)) bump("shape:known_domain");
  if (urls.some((u) => !u.known && !u.shortener)) bump("shape:unknown_domain");
  if (urls.some((u) => /\.(?:xyz|top|online|site|website|click|support|cyou|help|icu|biz|link|store|live)$/.test(u.host))) {
    bump("shape:cheap_tld");
  }
  if (/\d/.test(raw) && /(?:rs\.?|inr|₹)/i.test(raw)) bump("shape:money_ask");
  if (/[!]{2,}/.test(raw)) bump("shape:many_bangs");
  if (letters > 10 && upper / letters > 0.3) bump("shape:shouting");

  bump(`num:length_${bucket(words.length, [5, 12, 25])}`);
  bump(`num:digits_${bucket((raw.match(/\d/g) || []).length, [2, 8, 20])}`);
  return feats;
}

export const FEATURE_HELPERS = { extractUrls, tokenize, charNgrams };
