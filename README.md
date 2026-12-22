# ScamCheck

**A free, offline, privacy-first scam-message checker for Indian phone users.**

Paste any SMS or WhatsApp message and get a verdict in plain English, with the
red flags explained and the exact words that caused each one. ScamCheck runs
fully on the device in the browser: no server, no account, no API key, no
network call, and no data leaves the phone.

Built solo, from scratch, for **ForgeHacks December 2026**, track **AI +
Cybersecurity**.

![Home screen](docs/screenshots/01-home.png)

---

## The problem

Cyber fraud is now an everyday household problem in India, and the message is
the first point of contact.

- In 2024 the National Cyber Crime Reporting Portal recorded **19,18,835
  financial-fraud complaints** and **₹22,848 crore** reported lost. In 2025 the
  count rose to **24,02,579 complaints** and **₹22,495 crore** (Ministry of Home
  Affairs, Rajya Sabha USQ 1341, 11 February 2026).
- "Digital arrest" scams alone went from about ₹340 crore lost in 2023 to
  **₹1,918 crore in 2024** across 1,23,672 cases, before falling to ₹644 crore
  in 2025 (ThePrint, 18 February 2026, citing MHA data).
- The 1930 helpline and CFCFRMS have blocked more than **₹8,189 crore** in
  fraud since 2021 — but only when people report fast.

The people who lose the most are often the least able to check a message: they
may not read English comfortably, they may not know that a bank never asks for
an OTP, and a fake KYC notice from a lookalike domain looks official. Existing
checkers are mostly English-only, online, ad-supported, or ask you to upload
your private messages to a server.

**ScamCheck is for them:** a small, free, offline app that answers one question —
*is this message trying to cheat me?*

---

## What it does

1. **Paste or type a message** — SMS or WhatsApp, in English, Hindi (Devanagari)
   or romanised Hinglish. Optionally add the UPI ID, phone number and amount the
   message asks for.
2. **Get a verdict**: **High risk**, **Suspicious**, or **Looks safe**, with a
   0–100 risk score and a bar.
3. **See the red flags**, each tied to the text: a request for an OTP/PIN, a UPI
   collect request, a link that is not the bank's domain, a 24-hour block
   threat, a prize that needs a fee, an arrest threat, and more. Every flag
   shows the words that triggered it.
4. **Get safe actions**: never share an OTP/PIN/CVV, do not approve unknown UPI
   collect requests, check the real domain, report to **1930**, complain at
   **cybercrime.gov.in**, and copy a ready complaint note with one tap.
5. **History** of the last 30 checks, kept only in this browser's
   `localStorage`, with a Clear history button.
6. **Works offline** as an installable PWA. Every asset is precached by a
   service worker; the checker works in airplane mode.

![High risk result](docs/screenshots/02-high-risk.png)

---

## How the AI works

The app pairs a **trained text classifier** with a **rule layer**. The rule
layer exists so that a scam does not depend on the model alone, and so the user
can see a concrete reason for every warning.

### 1. The model

A binary **logistic regression** classifier, implemented in plain JavaScript
(no TensorFlow, no runtime dependency):

- Features: word unigrams, character 3-grams and 4-grams (so romanised Hinglish
  spelling variants and Devanagari are covered), plus a few structural features
  (link count, short link, known domain, unknown domain, cheap TLD, money
  mention, length, digit count, shouting).
- Training: full-batch gradient descent with Adam, L2 regularisation,
  deterministic seed, in `scripts/train.mjs`.
- 3,214 non-zero weights, shipped as `src/model/weights.json` (**57 KB**).
- The L2 strength and epoch count were chosen by 5-fold cross-validation **on
  the training split only**. The test split was never used for tuning.

Why logistic regression and not a neural net? With 240 training messages a
larger model overfits and hides its reasoning. A linear model over n-grams is
small, fast (scoring takes ~1 ms), fully offline, and has inspectable weights.
TensorFlow.js would have added ~1 MB of runtime for no measurable gain here.

### 2. The rule layer

Eleven explicit checks, each with a plain-English explanation, a weight, and the
matched text as evidence: OTP/PIN/CVV requests (with negation handling, so a real
"never share this OTP" is not flagged), UPI collect requests, lookalike or cheap
domains, police/arrest threats, prize bait, fee-to-claim, block/disconnect
threats, artificial urgency, job bait, Aadhaar/PAN/card requests, and callbacks to
personal mobile numbers. Genuine-message signals ("do not share", "no action
needed", "thank you") reduce the rule score.

### 3. Combining them

```
ruleRisk  = min(100, ruleScore * 2.2) / 100
finalRisk = 1 - (1 - p_model) * (1 - ruleRisk)     // noisy OR
```

Verdict bands: **≥ 70 High risk**, **40–69 Suspicious**, **< 40 Looks safe**.
Either signal can raise the alarm; a single decisive rule (an OTP request, an
arrest threat) already reaches the top band. The result screen shows both
component scores, so a user can see why.

### 4. Evaluation (held-out test set)

The dataset was split 80/20, stratified, with a fixed seed (42): **240 train /
60 test**, 30 scam and 30 legitimate messages in the test set. Nothing is
measured on training data.

| Measure | Model only | Model + rules |
| --- | --- | --- |
| Accuracy | **91.7%** | **93.3%** |
| Precision (scam) | **100.0%** | **100.0%** |
| Recall (scam) | **83.3%** | **86.7%** |
| F1 (scam) | **90.9%** | **92.9%** |
| Specificity (legit) | 100.0% | 100.0% |

Confusion matrix, model only, 60 test messages:

|  | Predicted scam | Predicted legit |
| --- | --- | --- |
| **Actual scam** | 25 (TP) | 5 (FN) |
| **Actual legit** | 0 (FP) | 30 (TN) |

Model + rules: 26 TP, 4 FN, 0 FP, 30 TN.

For an honest baseline, the rule layer alone (any red flag counts as a scam)
scored **75.0% accuracy** and **50.0% recall** on the same split: keyword rules
miss half the scams, which is exactly why the trained model is there. 5-fold
cross-validation accuracy on the training split was **94.2%**.

![How it works screen](docs/screenshots/04-how-it-works.png)

---

## Limitations (read this before trusting the numbers)

- **The dataset is synthetic.** All 300 messages were written for this project.
  They are realistic and cover nine scam families, but real traffic is more
  varied. Real-world accuracy **will be lower** than the table above. A pilot
  with real users and real reported messages is the next step.
- **60 test messages is small.** One message is 1.7 percentage points. Treat the
  numbers as a sanity check, not a benchmark.
- **Five scam messages were missed** by the model in the test set. They are
  mostly short messages with no link and no strong rule hit.
- **Hinglish spelling varies** (bhejo/bheju/bhej do). Character n-grams help,
  but a new spelling can still confuse the model.
- **Text only.** ScamCheck cannot check whether a bank account, UPI ID or phone
  number is real, and it does not open links.
- **The threshold is tuned for caution.** It says "Looks safe", never "Safe",
  and "Suspicious" means the evidence is mixed.
- **Not legal or financial advice.** Report fraud to 1930.

---

## Privacy

- No server, no API keys, no analytics, no crash reporting, no login.
- At runtime the app makes **no network requests** (verified by an end-to-end
  test that turns the browser offline and still checks a message).
- History is stored in `localStorage` on the device only. Clear history deletes
  it.
- The only network request the app ever makes is the initial download of the
  static files, which the service worker then caches for offline use.

---

## Run it

```bash
npm install
npm run build
npm run preview      # http://localhost:4173
```

Production build is in `dist/` (static files; the service worker is generated by
`scripts/build-sw.mjs` after `vite build`). Open the preview URL on a phone and
use "Add to Home screen" to install it as an offline app.

```bash
npm run dev          # dev server
npm run train        # retrain the model, rewrite src/model/weights.json + eval.json
npm test             # unit tests (Vitest)
npm run test:e2e     # end-to-end tests (Playwright, builds and previews automatically)
```

### Tests

- **63 unit tests** in 6 files (Vitest): parser, rule engine, feature
  extraction, model scoring, model training, end-to-end analysis and history.
- **9 Playwright end-to-end tests** on the production build: home screen, a fake
  KYC message giving High risk with red flags, a real bank SMS giving Looks
  safe, a UPI collect scam, the short-input error, history persisting across a
  reload and clearing, a history item reopening the checker, the evaluation
  table, and a full check with the browser offline.

---

## Data

`data/messages.json` — 300 short messages, 150 scam and 150 legitimate,
in English, romanised Hinglish and Hindi. **All synthetic, written for this
project**; no real person's message was scraped or copied. See
[data/README.md](data/README.md) for the scam families and fields.

---

## Project layout

```
data/messages.json          synthetic labelled dataset (300 messages)
scripts/train.mjs           training, cross-validation, held-out evaluation
scripts/build-sw.mjs        generates the offline service worker after build
scripts/make-icons.mjs      draws the PWA icons with Chromium
scripts/screenshots.mjs     captures docs/screenshots
scripts/make-demo.mjs       builds the demo video (slides + Piper voiceover + ffmpeg)
src/lib/text.js             normalisation, URL parsing, feature extraction
src/lib/parse.js            UPI IDs, phone numbers, amounts, links
src/lib/rules.js            rule layer with evidence
src/lib/model.js            logistic regression scorer + score combination
src/lib/analyze.js          verdict, red flags, safe actions, complaint note
src/lib/history.js          localStorage history
src/main.js                 UI
src/model/weights.json      trained weights (57 KB, shipped)
src/model/eval.json         evaluation numbers (also shown in the app)
tests/                      Vitest unit tests
e2e/                        Playwright end-to-end tests
docs/                       screenshots, Devpost description, video script
demo/                       narration, slides, final demo video
```

---

## Libraries and tools used (and credits)

Runtime: **none**. The app is plain JavaScript, CSS and HTML with no runtime
dependency. Everything is bundled by Vite; no CDN, no external font.

Development only:

- [Vite](https://vite.dev/) — build tool and preview server (MIT).
- [Vitest](https://vitest.dev/) — unit tests (MIT).
- [Playwright](https://playwright.dev/) — end-to-end tests, screenshots, icons
  (Apache-2.0).
- [Piper TTS](https://github.com/rhasspy/piper) with the `en_US-amy-medium`
  voice — demo video voiceover only (MIT). Not shipped in the app.
- [FFmpeg](https://ffmpeg.org/) — demo video encoding (LGPL/GPL build).
- [DejaVu fonts](https://dejavu-fonts.github.io/) — rendering the demo video
  slides (free licence).

No paid service, no API key and no cloud model is used at build time or runtime.

## How AI was used to build this

The project was built with **Buffy, the Freebuff coding agent**, in one agent
session: the synthetic dataset, the model and training script, the rule layer,
the UI, the tests, the screenshots and the demo video were all produced with the
agent, with each claim in this README checked by running the code. The demo
voiceover is synthesised locally with Piper. The shipped app uses no AI service
at runtime — only the weights trained during the build.
