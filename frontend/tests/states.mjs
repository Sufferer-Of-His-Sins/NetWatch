import { chromium } from "playwright";
import assert from "node:assert/strict";
// Browser-only IPC fixture. No sockets or commands leave the test page.
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    colorScheme: "dark",
  });
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.setDefaultTimeout(4500);
  await page.addInitScript(() => {
    window.isTauri = true;
    const device_id = "CORE-" + "N".repeat(58);
    const device = {
      device_id,
      online: true,
      type: "switch",
      firmware: "1.0",
      last_seen: 1700000000,
    };
    const rows = Array.from({ length: 100 }, (_, i) => ({
      ts: 1700000000 + i,
      cpu: i % 50,
      ram: 65,
      uptime: i,
      ports: [],
    }));
    window.calls = 0;
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        if (cmd === "disconnect") return;
        if (cmd === "connect") {
          window.calls++;
          if (window.offline) throw Error("Connection refused");
          window.channel = args.events;
        }
        const list = window.empty ? [] : [device];
        if (args.q?.type === "Command_request")
          throw Error("unexpected command");
        const data =
          cmd === "connect"
            ? list
            : {
                list_devices: list,
                metrics_history: rows,
                device_details: { ...device, ...rows.at(-1) },
                alerts: [],
              }[args.q.query];
        return { status: "ok", data };
      },
    };
  });
  await page.goto("http://localhost:1420");
  const shot = async (n) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: "screenshots/state-" + n + ".png" });
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.locator(".start .primary").click();
  await page.locator(".limit").waitFor();
  await page.locator(".graph svg").first().waitFor();
  await page.mouse.move(380, 550);
  await shot("history");
  const rect = () => page.locator(".health").boundingBox();
  const before = await rect();
  await page.locator(".health").hover();
  assert.deepEqual(await rect(), before);
  await button("Обновить").click();
  assert.deepEqual(await rect(), before);
  await button("Период").focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("option", { name: "15 мин" }).waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Период" }).getByText("1 ч").waitFor();
  await button("Устройства").click();
  await page.locator(".context>button").click();
  await shot("menu");
  await page.keyboard.press("Escape");
  await page.locator("tbody button").first().click();
  await page.locator(".deviceHero").waitFor();
  await button("Перезагрузить").click();
  await page.locator("dialog[open]").waitFor();
  await shot("dialog");
  await page.keyboard.press("Escape");
  await button("Назад").click();
  await button("Обзор").click();
  await page.evaluate(() => {
    window.offline = true;
    window.channel.onmessage({
      type: "lost",
      reason: "unexpected end of file",
    });
  });
  await page.getByText(/Данные устарели/).waitFor();
  await button("Нет связи").click();
  await shot("offline");
  assert.equal(await page.locator(".toast").count(), 1);
  assert.deepEqual(await rect(), before);
  await page.waitForFunction(() => window.calls >= 2, null, { timeout: 6500 });
  assert.equal(await page.locator(".toast").count(), 0);
  await page.evaluate(() => {
    window.offline = false;
  });
  await page
    .getByRole("dialog", { name: "Нет связи" })
    .getByText("Подключиться")
    .click();
  await button("В сети").waitFor();
  await page.evaluate(() => {
    window.empty = true;
  });
  await button("Обновить").click();
  await page.locator(".distribution").getByText("Нет устройств").waitFor();
  await shot("empty");
  assert.deepEqual(issues, []);
  console.log("IPC states OK");
} finally {
  await browser.close();
}
