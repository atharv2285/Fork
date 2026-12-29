import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const dir = process.env.MEDIA || "../docs/media";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir, size: { width: 1440, height: 900 } },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = async (name) => {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.waitForTimeout(700);
  };
  await page.goto("http://127.0.0.1:7310/");
  await page.getByText("timeout after commit", { exact: true }).waitFor();
  await page.screenshot({ path: dir + "/debugger.png" });
  await click("Fork");
  await page
    .getByRole("dialog")
    .getByText("Idempotent tool", { exact: false })
    .first()
    .click();
  await click("Create branch");
  await page.getByText("Passed", { exact: true }).waitFor();
  await click("Compare branches");
  await page.getByText("State diff against baseline").first().click();
  await page.screenshot({ path: dir + "/compare.png" });
  await click("Close");
  await click("Export");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByText("Convert to regression test").click(),
  ]);
  assert.ok(download.suggestedFilename().endsWith(".zip"));
  await click("Close");
  await click("Scenarios");
  await page
    .getByText("Lost shipping receipt", { exact: false })
    .first()
    .click();
  await page.getByText("2 shipped", { exact: true }).first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Inspect");
  await page.screenshot({ path: dir + "/mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  await page.close();
  await page.video().saveAs(dir + "/walkthrough.webm");
} finally {
  await browser.close();
}
