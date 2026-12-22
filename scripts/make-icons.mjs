// Draws the PWA icons with Chromium so the repo needs no image tools.

import { chromium } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public");
mkdirSync(OUT, { recursive: true });

const svg = (size) => `
<body style="margin:0">
  <div style="width:${size}px;height:${size}px;background:#0f5d5b;display:grid;place-items:center;font-family:'Segoe UI',Arial,sans-serif">
    <svg width="${size}" height="${size}" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <path d="M256 70 L410 128 V262 C410 352 344 418 256 446 C168 418 102 352 102 262 V128 Z" fill="#0a4342"/>
      <path d="M256 98 L384 146 V262 C384 338 328 394 256 420 C184 394 128 338 128 262 V146 Z" fill="none" stroke="#ffffff" stroke-width="10" stroke-opacity="0.35"/>
      <path d="M190 262 L236 308 L326 214" fill="none" stroke="#ffffff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </div>
</body>`;

const browser = await chromium.launch();
for (const size of [512, 192, 180]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(svg(size));
  const name = size === 180 ? "icon-180.png" : `icon-${size}.png`;
  await page.screenshot({ path: join(OUT, name), omitBackground: false });
  await page.close();
  console.log("wrote", name);
}
await browser.close();
