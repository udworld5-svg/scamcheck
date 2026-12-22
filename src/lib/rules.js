// Rule layer. The model gives a probability, but a scam must not depend on the
// model alone, so these explicit checks each add evidence with a plain-English
// explanation and the exact text that triggered them.

const CREDENTIAL_PATTERNS = [
  /\b(?:share|send|tell|give|bata|bhej|bhejo|bhejiye|bhejdo|daal|enter|provide|confirm|verify)\b[^.!?\n]{0,40}\b(?:otp|o\.t\.p|pin|cvv|mpin|password|passcode)\b/i,
  /\b(?:otp|pin|cvv|mpin|password)\b[^.!?\n]{0,25}\b(?:share|send|batao|bata|bhej|bhejo|bhejiye|bhejdo|daal|daaliye|dein|batayein)\b/i,
  /\b(?:atm pin|upi pin|card number and cvv|debit card number)\b/i,
];

const RULES = [
  {
    id: "asks_credentials",
    weight: 32,
    title: "Asks for OTP, PIN, CVV or a password",
    detail: "No bank, wallet or company ever asks you to share an OTP, PIN, CVV or password. This is always a scam.",
    test(text) {
      for (const re of CREDENTIAL_PATTERNS) {
        const m = text.match(re);
        if (!m || m.index === undefined) continue;
        // "Never share this OTP" is genuine safety advice, not a request.
        const prefix = text.slice(Math.max(0, m.index - 34), m.index);
        if (/(?:do not|don'?t|never|not|kisi ko na|na dein|na batayein|न बताएं|न दें)\s*$/i.test(prefix)) continue;
        return { evidence: snippetAround(text, m.index, m[0].length) };
      }
      return null;
    },
  },
  {
    id: "upi_collect",
    weight: 26,
    title: "Asks you to approve a UPI collect request",
    detail: "Approving a collect request takes money out of your account. It never adds money. Scammers say approval will send you money.",
    patterns: [
      /\bcollect request\b/i,
      /\b(?:approve|accept)\b[^.!?\n]{0,40}\b(?:request|collect)\b/i,
      /\brequest\b[^.!?\n]{0,30}\b(?:approve|accept)\b/i,
      /\b(?:pin|upi pin)\b[^.!?\n]{0,25}\b(?:daal|daalkar|accept)\b/i,
      /\bpayment request\b/i,
    ],
  },
  {
    id: "fake_link",
    weight: 24,
    title: "Link is not the company's real domain",
    detail: "The link uses a lookalike or cheap domain. Real banks and companies use their own domain name, for example hdfcbank.com.",
    test(text, parsed) {
      const bad = parsed.urls.filter((u) => !u.known);
      if (!bad.length) return null;
      const risky = bad.find(
        (u) =>
          u.shortener ||
          /\.(?:xyz|top|online|site|website|click|support|cyou|help|icu|biz|link|store|live|club)$/.test(u.host) ||
          /(?:hdfc|sbi|icici|axis|kotak|pnb|bob|kyc|upi|bank|rbi|amazon|flipkart|delhivery|indiapost|bescom|jio|airtel|netbank)/.test(u.host),
      );
      return { evidence: `link: ${(risky || bad[0]).host}` };
    },
  },
  {
    id: "digital_arrest",
    weight: 30,
    title: "Police or arrest threat on a call or message",
    detail: "No police, CBI, ED or court contacts you on WhatsApp to pay a fine. This is the 'digital arrest' scam.",
    patterns: [
      /\bdigital arrest\b/i,
      /\b(?:cbi|enforcement directorate|cyber cell|cyber crime branch|narcotics|supreme court)\b/i,
      /\b(?:arrest warrant|non-bailable warrant|look-out notice|fir (?:is )?(?:registered|filed)|money laundering)\b/i,
      /(?:गिरफ्तारी|पुलिस|केस दर्ज|वारंट)/i,
      /\bpolice (?:case|complaint|station)\b/i,
    ],
  },
  {
    id: "prize_bait",
    weight: 18,
    title: "You have won a prize or lottery",
    detail: "You cannot win a lottery you never entered. A prize that needs a fee, tax or your card details first is a scam.",
    patterns: [
      /\b(?:won|winner|lucky (?:draw|winner)|prize|crorepati|jackpot|inaam|jeeta)\b/i,
      /(?:बधाई हो|इनाम|लकी ड्रॉ)/i,
      /\b(?:lucky (?:spin|draw|winner)|congrats|congratulations)\b[^.!?\n]{0,40}\b(?:rs|₹|lakh|crore)\b/i,
    ],
  },
  {
    id: "pay_to_claim",
    weight: 20,
    title: "Asks you to pay a fee to get money or service",
    detail: "A real refund, prize, job or loan never needs an advance fee, tax or deposit from you.",
    patterns: [
      /\b(?:processing fee|registration fee|joining fee|clearance fee|release fee|file charge|security (?:money|deposit)|visa fee|kit fee|penalty|settlement|handling charge)\b/i,
      /\b(?:pay|bhejein|bhejo|jama|transfer|deposit|send)\b[^.!?\n]{0,45}\b(?:rs\.?|₹|inr|rupaye|rupees|रुपये|रुपए)\b/i,
      /\b(?:rs\.?|₹|inr)\s?[\d,]+[^.!?\n]{0,40}\b(?:bhejein|bhejo|jama|transfer|deposit)\b/i,
      /(?:रुपये|रुपए)[^।\n]{0,25}(?:भेजें|भेजो|जमा|ट्रांसफर)/i,
      /(?:भेजें|भेजो|जमा करें|ट्रांसफर)[^।\n]{0,25}(?:रुपये|रुपए|₹)/i,
    ],
  },
  {
    id: "threat_disconnect",
    weight: 16,
    title: "Threatens to block, freeze or disconnect",
    detail: "Real providers do not send a link and a deadline to stop disconnection. Check your own bill or account directly.",
    patterns: [
      /\b(?:disconnect(?:ed|ion)?|connection (?:will be )?cut|power cut|kat jayega|kat diya|band ho jayega)\b/i,
      /(?:काट दिया|काट देंगे|काट जाएगा|बंद हो जाएगा|बंद कर दिया)/i,
      /\b(?:account|card|sim|number)\b[^.!?\n]{0,30}\b(?:blocked|frozen|suspended|deactivated|banned)\b/i,
      /\b(?:blocked|frozen|suspended|deactivated)\b[^.!?\n]{0,25}\b(?:account|card|sim)\b/i,
    ],
  },
  {
    id: "urgency",
    weight: 12,
    title: "Pressure to act in minutes or hours",
    detail: "Short deadlines exist to stop you from checking. Real companies give you time and a way to verify.",
    patterns: [
      /\b(?:within|in|only)\s?\d{1,3}\s?(?:minutes?|mins?|hours?|hrs?)\b/i,
      /\b(?:aaj raat|tonight|turant|immediately|right now|abhi|last warning|final (?:notice|warning)|last attempt|expires today|24 ghante)\b/i,
      /(?:आज रात|अभी|अंतिम सूचना|24 घंटे)/i,
      /\b\d{1,2}\s?(?:baje|pm)\b[^.!?\n]{0,25}\b(?:cut|band|disconnect)\b/i,
    ],
  },
  {
    id: "job_bait",
    weight: 16,
    title: "Job offer that needs money or Telegram",
    detail: "Real employers do not ask for a fee, kit money or a Telegram group before hiring.",
    patterns: [
      /\b(?:work from home|ghar baithe|part[- ]time job|typing job|data entry job|daily (?:income|earning)|earn rs|kamao|kamaayein)\b/i,
      /\b(?:registration|joining|kit|training|security)\b[^.!?\n]{0,20}\b(?:fee|charge|money|deposit)\b/i,
      /\b(?:telegram|t\.me\/)\b/i,
    ],
  },
  {
    id: "asks_personal_data",
    weight: 18,
    title: "Asks for Aadhaar, PAN, card or bank details",
    detail: "Never send Aadhaar, PAN, card or bank details on WhatsApp or SMS. No genuine support asks for them this way.",
    patterns: [
      /\b(?:send|share|bhej|whatsapp|photo|photo of|upload|provide|confirm)\b[^.!?\n]{0,45}\b(?:aadhaar|aadhar|pan card|pan|card details|bank details|account number|cvv|debit card)\b/i,
      /\b(?:aadhaar|aadhar|pan card|card details|bank details)\b[^.!?\n]{0,35}\b(?:send|share|bhej|whatsapp|photo|upload)\b/i,
      /आधार/i,
    ],
  },
  {
    id: "unknown_mobile_callback",
    weight: 8,
    title: "Asks you to call an unknown mobile number",
    detail: "Bank helplines are toll-free numbers printed on your card or website. A personal mobile number is a warning sign.",
    test(text, parsed) {
      const mobile = parsed.phones.find((p) => /^(?:\+?91)?[6-9]\d{9}$/.test(p));
      if (!mobile) return null;
      if (!/\b(?:call|contact|dial|whatsapp|phone|par|karein)\b/i.test(text)) return null;
      return { evidence: `number: ${mobile}` };
    },
  },
];

// Signs that a message behaves like a genuine bank or delivery notice.
const SAFE_SIGNALS = [
  { id: "no_share_advice", weight: -18, re: /\b(?:do not|don'?t|never|kisi ko na|na batayein|न बताएं)\b[^.!?\n]{0,30}\b(?:share|forward|batayein|batao|दें|बताएं)\b/i },
  { id: "no_action_needed", weight: -12, re: /\b(?:no action is needed|no action required|no payment is due|kuch karne ki zarurat nahi)\b/i },
  { id: "thanks", weight: -6, re: /\b(?:thank you|thanks|dhanyavad|dhanyawad|धन्यवाद)\b/i },
  { id: "official_channel", weight: -10, re: /\b(?:in the|on the|via the)\s(?:[a-z0-9]+\s)?(?:app|portal)\b/i },
];

function snippetAround(text, index, length) {
  const start = Math.max(0, index - 22);
  const end = Math.min(text.length, index + length + 34);
  let out = text.slice(start, end).replace(/\s+/g, " ").trim();
  if (start > 0) out = `…${out}`;
  if (end < text.length) out = `${out}…`;
  return out;
}

/** Run every rule. Returns flags (each with evidence) and one score 0-100. */
export function runRules(text, parsed) {
  const raw = String(text || "");
  const flags = [];
  let score = 0;
  let safeBonus = 0;

  for (const rule of RULES) {
    let hit = null;
    if (rule.test) {
      hit = rule.test(raw, parsed);
    } else {
      for (const re of rule.patterns) {
        const m = raw.match(re);
        if (m && m.index !== undefined) {
          hit = { evidence: snippetAround(raw, m.index, m[0].length) };
          break;
        }
      }
    }
    if (!hit) continue;
    flags.push({
      id: rule.id,
      title: rule.title,
      detail: rule.detail,
      evidence: hit.evidence,
      weight: rule.weight,
    });
    score += rule.weight;
  }

  for (const s of SAFE_SIGNALS) {
    if (s.re.test(raw)) safeBonus += s.weight;
  }

  const finalScore = Math.max(0, Math.min(100, score + Math.max(safeBonus, -30)));
  return { score: finalScore, flags, safeBonus, matchedRuleCount: flags.length };
}

export const RULE_COUNT = RULES.length;
