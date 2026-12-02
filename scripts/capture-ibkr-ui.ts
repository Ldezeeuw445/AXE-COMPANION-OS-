/**
 * Local screenshot harness for IBKR UI fixtures.
 * Serves renderToStaticMarkup of the components on 127.0.0.1 only — not a Next route.
 *
 *   npx tsx --import ./scripts/bundler-resolve.mjs scripts/capture-ibkr-ui.ts
 */
import http from "node:http";
import { mkdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { IbkrUiHarness } from "../src/lib/ibkr/uiHarness";

const outDir = process.env.IBKR_SHOT_DIR ?? "/opt/cursor/artifacts";
mkdirSync(outDir, { recursive: true });

const body = renderToStaticMarkup(createElement(IbkrUiHarness));
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    html, body { background: #030406; color: #fff; margin: 0; }
  </style>
</head>
<body>${body}</body>
</html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});

async function main() {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("harness listen failed");
  const base = `http://127.0.0.1:${addr.port}/`;

  const browser = await chromium.launch();
  const shots = [
    { name: "ibkr-connect-card-desktop-1440", width: 1440, height: 900, sel: "[data-testid=ibkr-accounts-connect] [data-testid=ibkr-connect-card]" },
    { name: "ibkr-connect-card-mobile-390", width: 390, height: 844, sel: "[data-testid=ibkr-accounts-connect] [data-testid=ibkr-connect-card]" },
    { name: "ibkr-accounts-connected-desktop-1440", width: 1440, height: 900, sel: "[data-testid=ibkr-accounts-connected]" },
    { name: "ibkr-accounts-connected-mobile-390", width: 390, height: 844, sel: "[data-testid=ibkr-accounts-connected]" },
    { name: "ibkr-cockpit-readonly-desktop-1440", width: 1440, height: 1100, sel: "[data-testid=ibkr-cockpit-preview]" },
    { name: "ibkr-cockpit-readonly-mobile-390", width: 390, height: 844, sel: "[data-testid=ibkr-cockpit-preview]" },
  ];

  for (const shot of shots) {
    const page = await browser.newPage({
      deviceScaleFactor: 2,
      viewport: { width: shot.width, height: shot.height },
    });
    await page.goto(base, { waitUntil: "networkidle", timeout: 60_000 });
    const loc = page.locator(shot.sel).first();
    await loc.waitFor({ state: "visible", timeout: 20_000 });
    const path = `${outDir}/${shot.name}.png`;
    await loc.screenshot({ path, type: "png" });
    console.log("Wrote", path);
    await page.close();
  }

  await browser.close();
  server.close();
  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
