# ScamCheck — Devpost submission description

**Track:** AI + Cybersecurity
**Built:** solo, from scratch, during ForgeHacks December 2026
**Repo:** https://github.com/udworld5-svg/scamcheck
**Demo video:** `demo/scamcheck-demo.mp4`

---

## Inspiration

Almost everyone in India who owns a phone has received a message like this:

> *"Dear customer, your KYC has expired. Your account will be frozen in 24 hours. Update now: http://hdfc-kyc-verify.xyz"*

It copies the bank's tone, it gives a deadline, and it points to a domain that
looks right at a glance. The people who fall for it are usually the least able
to check: a parent who reads Hindi better than English, an aunt who does not
know that a bank never asks for an OTP, a cousin who is told that a parcel with
drugs in his name has been found and that he is "under digital arrest".

India's own numbers show the scale. In 2024 the National Cyber Crime Reporting
Portal recorded 19,18,835 financial-fraud complaints and ₹22,848 crore reported
lost; in 2025 the count rose to 24,02,579 complaints, with ₹22,495 crore
reported lost (Ministry of Home Affairs, Rajya Sabha USQ 1341, February 2026).
"Digital arrest" losses alone reached ₹1,918 crore in 2024 across 1,23,672
cases. Help exists — the 1930 helpline and CFCFRMS have blocked over ₹8,189
crore — but only for people who realise in time that the message is fake.

The tools that exist are English-first, online, ad-supported, or ask the user to
paste a private message into a server. For a family that shares one phone and
one data pack, none of that is good enough.

## What it does

ScamCheck is a small, free app that answers one question: **is this message
trying to cheat me?**

1. Paste or type an SMS or WhatsApp message — English, Hindi (Devanagari) or
   romanised Hinglish. Optionally add the UPI ID, phone number and amount the
   message asks for.
2. Get a verdict — **High risk**, **Suspicious** or **Looks safe** — with a
   0–100 risk score and a bar.
3. See every red flag in plain language, each one tied to the exact words that
   triggered it: "asks you to approve a UPI collect request", "asks for
   OTP/PIN", "link is not the bank's real domain", "threatens disconnection in
   24 hours", "you have won a prize that needs a fee", "arrest threat".
4. Get concrete next steps: never share an OTP/PIN/CVV, do not approve unknown
   UPI collect requests, check the real domain, report to **1930**, complain at
   **cybercrime.gov.in**, and copy a ready-made complaint note with one tap.
5. Review the last 30 checks in a history stored only on the device, and clear
   it with one button.

It is an installable PWA: after the first load it works with no network at all.

## How we built it

**Fully on-device, no server.** Vite + vanilla JavaScript. No backend, no
database, no login, no API key, no analytics, no runtime library. The trained
model ships as a 57 KB JSON file.

**Real AI, not only keyword rules.** We wrote 300 short labelled messages
ourselves — 150 scam across nine families (fake KYC, UPI collect requests, fake
bank alerts, lottery, fake jobs, fake courier/customs, electricity
disconnection, digital arrest, fake loans) and 150 legitimate messages (bank
alerts, real OTPs, delivery updates, bills, travel, payments, work), in English,
Hinglish and Hindi. All of them are synthetic; no real person's message was
scraped or copied.

On top of that data we trained a **binary logistic regression** classifier over
word unigrams, character 3–4 grams (which handle Hinglish spelling variation and
Devanagari) and a few structural features (short links, unknown domains, money
mentions). Training runs in Node at build time with a deterministic seed, and
hyperparameters are chosen by 5-fold cross-validation **on the training split
only**.

**A rule layer with evidence.** Eleven explicit checks — OTP/PIN/CVV requests
(with negation handling so genuine "never share this OTP" advice is not
flagged), UPI collect requests, lookalike domains, police/arrest threats, prize
bait, fee-to-claim, block/disconnect threats, urgency, job bait, personal-data
requests, and callbacks to personal mobiles. Each check has a weight and returns
the matched text, so the user sees the reason, not a black-box score. The model
probability and the rule score are combined with a noisy-OR, so a scam does not
depend on the model alone.

**Honest evaluation.** 80/20 stratified split, fixed seed, 240 train / 60 test,
and every number measured on the held-out 60 messages:

| Measure | Model only | Model + rules |
| --- | --- | --- |
| Accuracy | 91.7% | 93.3% |
| Precision (scam) | 100.0% | 100.0% |
| Recall (scam) | 83.3% | 86.7% |
| F1 (scam) | 90.9% | 92.9% |

Confusion matrix (model only): 25 true positives, 5 false negatives, 0 false
positives, 30 true negatives. The rule layer alone reaches only 50% recall on
the same split, which is why the trained model matters. The same table is shown
inside the app, on the "How it works" screen, together with the limitations.

**Privacy first, by construction.** No network calls at runtime; an end-to-end
test turns the browser offline and still runs a check. History lives in
`localStorage`, and the Clear history button deletes it.

## Challenges we ran into

- **Hinglish is not one language.** "Bhejo", "bhejein", "bhej do", "daal do" all
  mean the same thing in a scam. Word-only models missed them, so character
  n-grams became the backbone of the feature set.
- **The rule layer caused false positives before it prevented them.** "Do not
  share this OTP" is genuine advice, but early versions flagged it as a
  credential request. We added negation handling before the match.
- **Combining scores is a design decision, not a formula.** An early weighted
  average diluted a confident model score and made a 100% accurate model look
  worse (76.7% end-to-end). Switching to a noisy-OR raised end-to-end accuracy
  to 93.3% without adding any false positives.
- **Offline is easy to claim and harder to prove.** The service worker initially
  missed cached assets because the cached responses carried a `Vary` header. The
  fix was to match with `ignoreVary` and to return a real 504 for uncached
  non-navigation requests instead of the HTML shell. The offline path is now
  covered by an automated test.

## What we are proud of

- A working, tested, installable app that a person can hand to a parent today,
  with no sign-up and no data leaving the phone.
- Real, honest numbers from a held-out split — including the five missed scams —
  shown inside the product, not only in the README.
- Explanations that point at the actual text: the user learns *why*, and can
  argue with the app.
- A dataset written from scratch that covers the scam families that actually
  cost Indians money, in the languages people really receive them in.

## What we learned

That a small linear model over character n-grams is genuinely useful for
romanised Indian languages, that a rule layer makes an ML product explainable
and safer, and that the hardest part of a fraud tool is not the model — it is
earning enough trust for someone to actually use it under pressure.

## What's next

- A pilot with real, consented, reported messages to replace the synthetic test
  set, and per-family precision/recall reporting.
- A Hindi UI toggle (the model already reads Hindi; the interface is simple
  English today).
- On-device screenshot reading (paste an image of a message), using local OCR.
- Shareable "family mode": check a message and send the explanation as an image.

## Built with

Vanilla JavaScript, Vite, Vitest, Playwright, a from-scratch logistic regression
trained in Node, plain CSS, a hand-written service worker. Piper TTS and FFmpeg
were used only to produce the demo video. No paid services, no cloud AI, no API
keys.

## Limitations, stated plainly

The training data is synthetic, so real-world accuracy will be lower than the
test numbers. The test set is only 60 messages. Very short scams with no link
and no urgent wording can be missed. ScamCheck reads text only: it cannot tell
you whether a UPI ID or phone number is real, and it does not open links.
