import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(
    '<html lang="en"><title>Test</title><button></button><img src="bad"></html>',
  );
  await page.addScriptTag({ path: "dist/extension/inspect.js" });
  const result = await page.evaluate(() => globalThis.pagepulseResult);
  assert(result.issues.some((i) => i.selector === "button"));
  console.log("Extension detected unnamed button");
  await page.goto(process.env.TEST_URL || "http://localhost:3000");
  await page.waitForSelector("h1");
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
  await page.fill("input", "example.com");
  await page.click(".search button");
  await page.waitForSelector("progress");
  await page.waitForSelector(".ring", { timeout: 120000 });
  console.log("Mobile scores", await page.locator(".ring").allTextContents());
  await page.click("nav button:nth-child(2)");
  await page.waitForSelector(".timeline");
  await page.click(".export summary");
  const download = page.waitForEvent("download");
  await page.click(".export button:first-child");
  assert.equal((await download).suggestedFilename(), "pagepulse.json");
} finally {
  await browser.close();
}
