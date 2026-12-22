import { webkit } from "playwright";
import assert from "node:assert/strict";
const browser = await webkit.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
  });
  const issues = [];
  page.on("pageerror", (err) => issues.push(err.message));
  page.setDefaultTimeout(4500);
  await page.goto("http://localhost:1420");
  await page.getByText("Открыть деморежим").tap();
  await page.locator(".graph svg").first().waitFor();
  const blur = () =>
    page
      .locator("aside")
      .evaluate(
        (el) =>
          getComputedStyle(el).backdropFilter ||
          getComputedStyle(el).webkitBackdropFilter,
      );
  console.log("WebKit", await blur());
  await page.locator(".chart .controls .picker>button").tap();
  await page.locator(".chart .controls .popup button").first().tap();
  assert.equal(
    await page.locator(".chart .controls .picker>button").textContent(),
    "5 мин",
  );
  await page.locator("nav [title=Настройки]").tap();
  for (const mode of ["balanced", "minimal", "full"]) {
    await page
      .locator(".segments")
      .first()
      .locator("input")
      .nth(["full", "balanced", "minimal"].indexOf(mode))
      .check();
    console.log(mode, await blur());
  }
  await page.locator("nav [title=Устройства]").tap();
  await page.locator("tbody button").first().tap();
  await page.locator(".ports button").nth(1).tap();
  await page.getByText("Порт 2 ·", { exact: false }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("nav [title=Обзор]").tap();
  await page.waitForTimeout(500);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: "/tmp/netwatch-mobile.png" });
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
