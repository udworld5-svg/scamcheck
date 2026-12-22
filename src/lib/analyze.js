// Combines the model probability with the rule layer into one verdict, a risk
// score, the red flags, and the safe actions to take.

import { parseMessage, parseUserDetails } from "./parse.js";
import { runRules } from "./rules.js";
import { scamProbability, combineScores } from "./model.js";

export const VERDICTS = {
  high: { key: "high", label: "High risk", shortLabel: "High risk", tone: "danger" },
  suspicious: { key: "suspicious", label: "Suspicious", shortLabel: "Suspicious", tone: "warn" },
  safe: { key: "safe", label: "Looks safe", shortLabel: "Looks safe", tone: "ok" },
};

export function verdictForScore(score) {
  if (score >= 70) return VERDICTS.high;
  if (score >= 40) return VERDICTS.suspicious;
  return VERDICTS.safe;
}

const ACTIONS = {
  asks_credentials: {
    title: "Never share your OTP, PIN, CVV or password",
    detail: "Your bank will never ask for them. If you already shared one, call your bank now and block the card.",
  },
  upi_collect: {
    title: "Do not approve the UPI request",
    detail: "Approving a collect request pays money out of your account. Only approve it when you are buying something and you know the seller.",
  },
  fake_link: {
    title: "Do not open the link. Type the bank's real website yourself",
    detail: "Check the spelling of the domain on your card, passbook or the official app before you log in anywhere.",
  },
  digital_arrest: {
    title: "Cut the call. No agency arrests you on a video call",
    detail: "Police, CBI and courts never demand money on WhatsApp. Talk to a family member and report the number.",
  },
  prize_bait: {
    title: "Ignore the prize. You cannot win a draw you never entered",
    detail: "Never pay a tax or fee to receive a prize. Delete the message.",
  },
  pay_to_claim: {
    title: "Do not pay any fee, tax or deposit",
    detail: "A real refund, job, loan or prize never needs money from you first.",
  },
  threat_disconnect: {
    title: "Check your bill in the official app, not through this message",
    detail: "Open the electricity or telecom app directly or call the number printed on your bill.",
  },
  urgency: {
    title: "Slow down. A real notice does not need action in minutes",
    detail: "Scammers add short deadlines so you do not check. Verify through an official channel first.",
  },
  job_bait: {
    title: "Do not pay for a job or join a Telegram group for one",
    detail: "Real employers never charge a joining, kit or training fee.",
  },
  asks_personal_data: {
    title: "Do not send Aadhaar, PAN, card or bank details",
    detail: "Share documents only in person at a branch or on a website you typed yourself.",
  },
  unknown_mobile_callback: {
    title: "Do not call the number in the message",
    detail: "Call the helpline printed on your card or bill instead.",
  },
};

const GENERAL_ACTIONS = [
  {
    title: "Report the fraud to 1930",
    detail: "Call the national cyber-fraud helpline 1930. It is free and works 24 hours. Report fast if money is gone.",
  },
  {
    title: "File a complaint at cybercrime.gov.in",
    detail: "The official government portal takes your complaint online. Keep the message and any screenshots.",
  },
];

export function buildActions(flags, verdict) {
  const actions = [];
  const seen = new Set();
  for (const flag of flags) {
    const a = ACTIONS[flag.id];
    if (!a || seen.has(a.title)) continue;
    seen.add(a.title);
    actions.push(a);
  }
  for (const a of GENERAL_ACTIONS) {
    if (seen.has(a.title)) continue;
    seen.add(a.title);
    actions.push(a);
  }
  if (verdict.key === "safe") {
    actions.unshift({
      title: "Nothing looks wrong here, but stay careful",
      detail: "Still never share an OTP, and check any link before you open it.",
    });
  }
  return actions.slice(0, 5);
}

function inr(value) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

/** Short complaint note the user can copy and send to 1930 or the bank. */
export function buildComplaintNote({ text, verdict, score, flags, parsed, details }) {
  const lines = [];
  lines.push("Fraud complaint - scam message received");
  lines.push(`Date: ${new Date().toLocaleDateString("en-IN")}`);
  lines.push(`Risk check: ${verdict.label} (score ${score}/100)`);
  if (details && details.upiId) lines.push(`UPI ID in message: ${details.upiId}`);
  if (details && details.phone) lines.push(`Phone number in message: ${details.phone}`);
  if (details && details.amount) lines.push(`Amount asked: Rs ${inr(details.amount)}`);
  if (parsed.upiIds.length) lines.push(`UPI ID found: ${parsed.upiIds.join(", ")}`);
  if (parsed.phones.length) lines.push(`Numbers found: ${parsed.phones.slice(0, 3).join(", ")}`);
  if (parsed.urls.length) lines.push(`Links found: ${parsed.urls.map((u) => u.host).join(", ")}`);
  if (parsed.amounts.length) lines.push(`Amounts found: Rs ${parsed.amounts.map(inr).join(", ")}`);
  if (flags.length) {
    lines.push("Red flags:");
    for (const f of flags) lines.push(`- ${f.title}`);
  }
  lines.push("Message text:");
  lines.push(`"${text.trim().slice(0, 500)}"`);
  lines.push("I did not share any OTP, PIN or password.");
  return lines.join("\n");
}

/**
 * Main entry point: analyse one message.
 * @param {string} text
 * @param {{bias:number, features:Record<string,number>}} model
 * @param {{upi?:string, phone?:string, amount?:string}} [userDetails]
 */
export function analyzeMessage(text, model, userDetails = {}) {
  const rawText = String(text || "").trim();
  if (rawText.length < 8) {
    return {
      ok: false,
      reason: "short",
      message: "Add a little more of the message so the check has something to read.",
    };
  }
  const parsed = parseMessage(rawText);
  const details = parseUserDetails(userDetails);
  const rules = runRules(rawText, parsed);
  const ml = scamProbability(model, rawText, parsed);
  const score = combineScores(ml.prob, rules.score);
  const verdict = verdictForScore(score);
  return {
    ok: true,
    text: rawText,
    verdict,
    score,
    flags: rules.flags,
    actions: buildActions(rules.flags, verdict),
    parsed,
    details,
    explanation: rules.flags.length
      ? `${rules.flags.length} red flag${rules.flags.length > 1 ? "s" : ""} found in this message.`
      : verdict.key === "safe"
        ? "No common scam pattern and no risky link in this message."
        : "The wording looks like known scam messages, but no single strong rule matched.",
    breakdown: {
      mlProb: Number(ml.prob.toFixed(4)),
      mlScore: Math.round(ml.prob * 100),
      ruleScore: rules.score,
      ruleHits: rules.matchedRuleCount,
      featureCount: ml.featureCount,
    },
  };
}
