import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    const issues = [];
    page.on("pageerror", (e) => issues.push(e.message));
    page.on("console", (m) => {
      if (["warning", "error"].includes(m.type())) issues.push(m.text());
    });
    await page.goto("http://localhost:1420");
    const click = (t) =>
      page.getByText(t, { exact: true }).first().click({ timeout: 4000 });
    const shot = async (name) => {
      const tall = name === "detail";
      if (tall)
        await page.setViewportSize({
          width: 1440,
          height: 1420,
        });
      await page.mouse.move(2, 2);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({
        fullPage: false,
        path: "screenshots/" + theme + "-" + name + ".png",
      });
    };
    await page.getByText("Открыть деморежим").waitFor({ timeout: 5000 });
    await shot("start");
    await click("Открыть деморежим");
    await shot("overview");
    const total = Number(await page.locator(".total").textContent());
    assert.equal(
      parseInt(await page.locator(".donut strong").textContent()),
      total,
    );
    for (const selector of [".distribution p strong", ".counts strong"]) {
      assert.equal(
        (await page.locator(selector).allTextContents()).reduce(
          (sum, v) => sum + Number(v),
          0,
        ),
        total,
      );
    }
    for (const selector of [
      ".brand button",
      "nav button",
      ".health h2 button",
      ".online",
      ".offline",
      ".distribution",
      ".attention .line",
      ".feed .line",
      ".chart .picker>button",
      ".search",
      "header .icon",
      "header .bell",
    ]) {
      const item = page.locator(selector).first();
      const before = await item.boundingBox();
      await item.hover();
      assert.deepEqual(await item.boundingBox(), before, selector);
    }
    for (const [w, h] of [
      [1024, 768],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
      [390, 844],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      for (const name of [
        "Обзор",
        "Устройства",
        "Метрики",
        "События",
        "Настройки",
      ]) {
        await page.locator('nav [title="' + name + '"]').click();
        await page.waitForTimeout(65);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " " + w,
        );
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot("settings");
    await click("События");
    await shot("events");
    await click("Метрики");
    await shot("metrics");
    await click("Устройства");
    await shot("devices");
    await page.getByRole("button", { name: "Состояние", exact: true }).click();
    await page.getByRole("option", { name: "Недоступно" }).click();
    await click("SW-EDGE-04");
    await shot("detail");
    await page.setViewportSize({ width: 1440, height: 900 });
    await click("Назад");
    assert.equal(await page.locator("tbody tr").count(), 3);
    await page.keyboard.press("Control+k");
    await page.keyboard.type("CORE-01");
    await page.keyboard.press("Enter");
    await page.getByText("Сетевые порты").waitFor({ timeout: 3000 });
    assert.deepEqual(issues, []);
    console.log(theme, "ok");
  }
} finally {
  await browser.close();
}
