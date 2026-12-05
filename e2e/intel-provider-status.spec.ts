import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Locator, type Page, type TestInfo } from "playwright/test";
import { InlineStatus } from "../src/components/intel/IntelProviderStatus";
import type { ProviderTile } from "../src/lib/intel/providerStatus";

// Isolated fixtures: no application session, provider requests, or database writes.
const providers: ProviderTile[] = [
  {
    id: "insiders",
    label: "Insider trades",
    state: "stale",
    reason: "FMP is temporarily unavailable; SEC EDGAR timed out. The last good insider rows remain cached.",
  },
  {
    id: "congress",
    label: "Congressional trades",
    state: "error",
    reason: `FMP senate and house disclosures are temporarily unavailable. Reference: ${"upstream-timeout-".repeat(18)}. Retry later.`,
  },
  {
    id: "whales",
    label: "Unusual Whales",
    state: "off",
    reason: "Unusual Whales is optional and is currently paused. Other intel sources remain available.",
  },
  {
    id: "short-volume",
    label: "Short volume",
    state: "live",
    description: "FINRA daily short sale volume is available.",
  },
];

function compiledStyles(directory: string): string {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return compiledStyles(path);
      return entry.name.endsWith(".css") ? readFileSync(path, "utf8") : "";
    })
    .join("\n");
}

async function showFixture(page: Page) {
  // Use the build's actual Tailwind CSS, including the popover and focus styles.
  // Blocking all requests also prevents CSS font URLs from leaving this fixture.
  await page.route("**/*", (route) => route.abort());
  const css = compiledStyles(join(process.cwd(), ".next/static"));
  expect(css.length, "Run npm run build before the browser regression").toBeGreaterThan(0);
  const markup = renderToStaticMarkup(
    createElement("main", { style: { maxWidth: 620, margin: "0 auto", padding: 16 } },
      createElement("h1", { style: { fontSize: 20, marginBottom: 16 } }, "Intel source status — test fixtures"),
      ...providers.map((provider) => createElement("article", {
        key: provider.id,
        "data-testid": `source-${provider.id}`,
        // Match the source card's overflow boundary: a native popover must escape it.
        style: { overflow: "hidden", border: "1px solid #343438", borderRadius: 12, marginBottom: 12, padding: 12 },
      },
      createElement("header", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } },
        createElement("h2", { style: { fontSize: 14 } }, provider.label),
        createElement(InlineStatus, { providers, id: provider.id }),
      ),
      provider.state === "stale"
        ? createElement("p", { "data-testid": "cached-row", style: { marginTop: 8, fontSize: 13 } },
          "Cached fixture: ACME — insider purchase — 2026-12-03")
        : null,
      )),
    ),
  );
  await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#060608;color:#ededef;font-family:Arial,sans-serif">${markup}</body></html>`);
  await page.addStyleTag({ content: css });
}

function sourceButton(page: Page, provider: ProviderTile) {
  return page.getByRole("button", { name: new RegExp(`^${provider.label}: .*\\. Source details$`) });
}

async function assertFits(page: Page, dialog: Locator) {
  const size = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(size).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(size!.x).toBeGreaterThanOrEqual(0);
  expect(size!.x + size!.width).toBeLessThanOrEqual(viewport!.width);
  expect(size!.y).toBeGreaterThanOrEqual(0);
  expect(size!.y + size!.height).toBeLessThanOrEqual(viewport!.height);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: false });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

test.describe("INTEL-FREE source reasons on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("tap exposes cached, failed and paused source reasons without clipping rows", async ({ page }, testInfo) => {
    await showFixture(page);
    const row = page.getByTestId("cached-row");
    await expect(row).toBeVisible();
    await expect(page.getByTestId("source-short-volume")).toContainText("live");
    await expect(page.getByTestId("source-short-volume").getByRole("button")).toHaveCount(0);

    for (const provider of providers.filter((entry) => entry.state !== "live")) {
      const button = sourceButton(page, provider);
      const target = await button.boundingBox();
      expect(target).not.toBeNull();
      expect(target!.width).toBeGreaterThanOrEqual(44);
      expect(target!.height).toBeGreaterThanOrEqual(44);
      await button.tap();

      const dialog = page.getByRole("dialog", { name: provider.label });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleDescription(provider.reason!);
      await expect(dialog.getByText(provider.reason!, { exact: true })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
      await expect(row).toHaveText("Cached fixture: ACME — insider purchase — 2026-12-03");
      await assertFits(page, dialog);
      if (provider.state === "error") {
        await attachScreenshot(page, testInfo, "intel-source-reason-phone");
      }

      await dialog.getByRole("button", { name: "Close", exact: true }).tap();
      await expect(dialog).toBeHidden();
      await expect(button).toBeFocused();
      await expect(row).toBeVisible();
    }
  });
});

test.describe("INTEL-FREE source reasons with a keyboard", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test("Tab and Enter open source details; Escape and Close dismiss them", async ({ page }, testInfo) => {
    await showFixture(page);
    for (const provider of providers.filter((entry) => entry.state !== "live")) {
      const button = sourceButton(page, provider);
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");

      const dialog = page.getByRole("dialog", { name: provider.label });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleDescription(provider.reason!);
      await expect(dialog.getByText(provider.reason!, { exact: true })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
      await assertFits(page, dialog);
      if (provider.state === "stale") {
        await attachScreenshot(page, testInfo, "intel-source-reason-desktop");
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(button).toBeFocused();
    }

    const pausedButton = sourceButton(page, providers[2]);
    await expect(pausedButton).toBeFocused();
    await page.keyboard.press("Space");
    const dialog = page.getByRole("dialog", { name: providers[2].label });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(pausedButton).toBeFocused();
    await expect(page.getByTestId("cached-row")).toBeVisible();
  });
});
