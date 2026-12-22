# Demo video script — ScamCheck

**File:** `demo/scamcheck-demo.mp4` (4.7 MB, 4,917,343 bytes)
**Length:** 2:58 (178.4 s) · **Format:** H.264 mp4, 1280×720, 30 fps, AAC stereo voiceover, mean volume −20.5 dB
**Voice:** local Piper TTS (`en_US-amy-medium`), plus on-screen captions baked
into every slide.

Every slide carries the caption text in large type, so the video works with the
sound off. The narration below is the exact voiceover script.

| # | Time (approx.) | Visual | On-screen caption | Voiceover |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:18 | Title slide: ScamCheck mark, three stat chips | "ScamCheck — a free scam-message checker for Indian phones. Runs on the device. Nothing is sent anywhere." | Every day, lakhs of Indians get fake bank messages, fake KYC notices and fake arrest threats on SMS and WhatsApp. Many people cannot tell them from the real thing. ScamCheck checks the message for you, on your own phone. |
| 2 | 0:18–0:40 | Home screen on a phone | "The problem: a fake bank SMS looks like a real one" | The messages are written to look official. A fake KYC notice copies the bank's tone. A collect request promises money. A delivery message asks for a small fee. If you are not confident in English, it is very hard to see the trap. And every message wants you to act fast. |
| 3 | 0:40–0:56 | Result screen: High risk, 100/100, three red flags | "Checking a fake KYC message — High risk · 100 out of 100" | Here is a fake KYC message. Paste it, press Check, and the answer comes back in well under a second. 100 out of 100: High risk. Three red flags, written in plain words. |
| 4 | 0:56–1:12 | Red-flag list with quoted evidence | "Every red flag points at the text" | Each red flag shows the exact words that caused it. The link is not the bank's domain. The message threatens to block the account in 24 hours. You can see the reason, not just a number. |
| 5 | 1:12–1:29 | Result screen: Looks safe, 0/100 | "A real bank message — Looks safe · 0 out of 100" | Now a real bank SMS. A real debit, a real UPI ID, and the line that tells you never to share an OTP. It comes back Looks safe, with a score of zero. No false alarm on a normal message. |
| 6 | 1:29–1:50 | Safe-actions list | "Clear steps, not just a warning" | Then the app says what to do. Never share the OTP or the PIN. Do not approve an unknown UPI request. Report the fraud on 1930, or on cybercrime dot gov dot in. One tap copies a short complaint note that you can send to the helpline. |
| 7 | 1:50–2:18 | Evaluation slide with three big numbers | "Measured on messages it never saw — 91.7% accuracy, 100% precision, 93.3% with rules" | The AI is a logistic regression trained from scratch on 300 synthetic messages, with word features and character n-gram features that also cover Hinglish spelling. On 60 held-out messages it reached 91.7 percent accuracy with 100 percent precision. With the rule layer, 93.3 percent. These are real numbers from the test split, and the app shows the same table. |
| 8 | 2:18–2:36 | Home screen with the privacy line | "Stays on this phone — 57 KB model, works in airplane mode" | Everything runs on the device. The whole model is 57 kilobytes. The app installs as a PWA and still works in airplane mode, because every file is cached. There is no account, no server and no network call. |
| 9 | 2:36–2:50 | History screen | "History, only on this device" | Your last checks stay in this browser, so you can show them to a family member or to the police. Nothing is uploaded. When you are done, the Clear history button deletes every saved message. |
| 10 | 2:50–2:58 | Closing slide with repo URL | "Free. Offline. Private." | ScamCheck. Free, offline and private. Built for the people who need it most. |

## How the video is made

`scripts/make-demo.mjs`:

1. renders one 1280×720 slide per segment with Chromium (captions + real app
   screenshots from `docs/screenshots/`);
2. synthesises the voiceover with Piper;
3. builds one H.264/AAC segment per slide with ffmpeg (audio length + 1 s), then
   concatenates them with a copy concat.

Read `demo/narration.json` to edit the script and re-run:

```bash
node scripts/make-demo.mjs
```

Environment: `PIPER_MODEL` (path to an `.onnx` voice), `FFMPEG`, `FFPROBE`.
The video assets are for submission only and are not part of the app bundle.
