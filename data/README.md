# Data

`messages.json` holds 300 short labelled messages used to train and test the
ScamCheck classifier.

- 150 scam messages across nine families: fake KYC expiry, UPI collect-request
  fraud, fake bank alerts, lottery and prize scams, fake job offers, fake
  courier and customs notices, electricity-bill disconnection, "digital arrest"
  threats, and fake loan offers.
- 150 legitimate messages: real-style bank transaction alerts and OTP messages,
  delivery updates, utility bills and receipts, travel and appointment notices,
  payments and work messages.
- Languages: English, romanised Hinglish, and Hindi in Devanagari script.

**All messages are synthetic examples written for this project.** They imitate
the style of fraud and bank SMS that people in India receive, but no real
person's message was copied, scraped or collected. Any number, UPI ID, name and
amount in the file is invented, and the domains used for scams are made-up
lookalikes.

Fields: `id`, `label` (`scam` or `legit`), `family`, `lang` (`en`, `hinglish`,
`hi`), `text`.

The training script splits the file 80/20 with a fixed seed and a stratified
split, so the test messages are never used for training. Run `npm run train` to
reproduce the weights and the evaluation numbers.
