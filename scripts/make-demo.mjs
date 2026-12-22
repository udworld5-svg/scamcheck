// Builds the demo video: one 1280x720 slide per narration segment, a Piper
// voiceover for each, then an H.264/AAC mp4.
// Needs: playwright chromium, piper (with a voice model), ffmpeg, ffprobe.
//
// Usage: node scripts/make-demo.mjs
// Env: PIPER_MODEL (path to .onnx), FFMPEG, FFPROBE, PIPER

import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(ROOT, "docs/screenshots");
const DEMO = join(ROOT, "demo");
const SLIDES = join(DEMO, "slides");
const AUDIO = join(DEMO, "audio");
const SEGS = join(DEMO, "segments");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FFPROBE = process.env.FFPROBE || "ffprobe";
const PIPER = process.env.PIPER || "piper";
const PIPER_MODEL = process.env.PIPER_MODEL || "/tmp/piper/amy.onnx";

const segments = JSON.parse(readFileSync(join(DEMO, "narration.json"), "utf8"));
for (const dir of [SLIDES, AUDIO, SEGS]) mkdirSync(dir, { recursive: true });

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} failed (${res.status}): ${(res.stderr || "").slice(0, 600)}`);
  }
  return res.stdout;
}

/* ---------- 1. slides ---------- */

// Images are inlined as data URLs: a file:// image is blocked inside setContent.
const imageCache = new Map();
const dataUrl = (file) => {
  if (!imageCache.has(file)) {
    const ext = file.endsWith(".png") ? "png" : "jpeg";
    imageCache.set(file, `data:image/${ext};base64,${readFileSync(file).toString("base64")}`);
  }
  return imageCache.get(file);
};

const slideHtml = (seg) => {
  const imageFile = seg.image && existsSync(join(SHOTS, seg.image)) ? join(SHOTS, seg.image) : null;
  const image = imageFile ? dataUrl(imageFile) : null;
  const stats = (seg.stats || [])
    .map((s) => `<li>${s}</li>`)
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: 1280px; height: 720px; background: #fbf8f3; color: #17201f;
      font-family: "DejaVu Sans", system-ui, sans-serif; overflow: hidden; }
    .wrap { width: 100%; height: 100%; display: grid;
      grid-template-columns: ${image ? "1fr 420px" : "1fr"}; align-items: center;
      padding: ${image ? "64px 56px 64px 72px" : "72px 96px"}; gap: 32px; }
    .bar { position: fixed; top: 0; left: 0; right: 0; height: 10px; background: #0f5d5b; }
    .eyebrow { color: #0f5d5b; font-size: 22px; font-weight: 700; letter-spacing: 1px;
      text-transform: uppercase; margin-bottom: 18px; }
    h1 { font-size: ${image ? "58px" : "76px"}; line-height: 1.08; letter-spacing: -1.5px; font-weight: 800; }
    h1.big { font-size: 96px; letter-spacing: -3px; color: #0a4342; }
    p { font-size: 26px; line-height: 1.45; color: #3d4a48; margin-top: 16px; }
    ul.stats { list-style: none; margin-top: 34px; display: grid; gap: 14px; }
    ul.stats li { background: #ffffff; border: 1px solid #e6e0d6; border-left: 6px solid #0f5d5b;
      border-radius: 14px; padding: 16px 22px; font-size: 26px; font-weight: 600; }
    .phone { justify-self: center; height: 600px; border-radius: 26px; overflow: hidden;
      box-shadow: 0 24px 60px rgba(23,32,31,0.22); border: 8px solid #17201f; background: #fff; }
    .phone img { height: 100%; width: auto; display: block; }
    .brand { display: flex; align-items: center; gap: 18px; margin-bottom: 26px; }
    .mark { width: 74px; height: 74px; border-radius: 20px; background: #0f5d5b; color: #fff;
      display: grid; place-items: center; font-size: 26px; font-weight: 800; letter-spacing: 1px; }
    .small { font-size: 22px; color: #4d5a58; margin-top: 28px; }
  </style></head><body><div class="bar"></div>
  <div class="wrap">
    <div>
      ${
        seg.id === "01-title" || seg.id === "09-close"
          ? `<div class="brand"><div class="mark">SC</div><div style="font-size:30px;font-weight:700;color:#0a4342">ScamCheck</div></div>`
          : ""
      }
      <div class="eyebrow">${seg.eyebrow}</div>
      <h1 class="${seg.id === "01-title" || seg.id === "09-close" ? "big" : ""}">${seg.title}</h1>
      ${seg.lines.map((l) => `<p>${l}</p>`).join("")}
      ${stats ? `<ul class="stats">${stats}</ul>` : ""}
      ${seg.id === "09-close" ? `<p class="small">github.com/udworld5-svg/scamcheck</p>` : ""}
    </div>
    ${image ? `<div class="phone"><img src="${image}"></div>` : ""}
  </div></body></html>`;
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
for (const seg of segments) {
  await page.setContent(slideHtml(seg), { waitUntil: "load" });
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(SLIDES, `${seg.id}.png`) });
  console.log("slide", seg.id);
}
await browser.close();

/* ---------- 2. voiceover ---------- */

for (const seg of segments) {
  const out = join(AUDIO, `${seg.id}.wav`);
  run(PIPER, ["--model", PIPER_MODEL, "--length_scale", "1.06", "--output_file", out], { input: seg.voice });
  console.log("voice", seg.id);
}

/* ---------- 3. segment videos ---------- */

const duration = (file) =>
  Number(run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());

const list = [];
let total = 0;
for (const seg of segments) {
  const audio = join(AUDIO, `${seg.id}.wav`);
  const secs = duration(audio) + 1.0;
  total += secs;
  const out = join(SEGS, `${seg.id}.mp4`);
  run(FFMPEG, [
    "-y", "-loop", "1", "-i", join(SLIDES, `${seg.id}.png`), "-i", audio,
    "-af", "adelay=350|350,apad=pad_dur=0.6",
    "-c:v", "libx264", "-preset", "medium", "-tune", "stillimage", "-r", "30",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
    "-t", secs.toFixed(2), "-movflags", "+faststart", out,
  ]);
  list.push(`file '${out}'`);
  console.log("segment", seg.id, secs.toFixed(2) + "s");
}

writeFileSync(join(SEGS, "list.txt"), list.join("\n") + "\n");
const finalOut = join(DEMO, "scamcheck-demo.mp4");
run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", join(SEGS, "list.txt"), "-c", "copy", finalOut]);

const finalDur = duration(finalOut);
console.log(`\nwrote ${finalOut}`);
console.log(`planned ${total.toFixed(1)}s, actual ${finalDur.toFixed(1)}s`);
