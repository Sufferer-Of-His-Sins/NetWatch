import test from "node:test";
import assert from "node:assert/strict";
import { merge, sample, alert, device } from "../src/model.ts";
import { demo } from "../src/demo.ts";
test("bounded chronological journal with replay", () => {
  const events = Array.from({ length: 300 }, (_, ts) => ({
    ts,
    kind: "device_down",
    device_id: "sw",
    details: {},
  }));
  const rows = merge(events, events);
  assert.equal(rows.length, 200);
  assert.equal(rows[0].ts, 299);
  assert.equal(rows.at(-1).ts, 100);
});
test("reject invalid telemetry", () => {
  const { history, events, devices } = demo();
  device.array().parse(devices);
  alert.array().parse(events);
  const row = sample.parse(history(0)[0]);
  assert(!sample.safeParse({ ...row, cpu: null }).success);
  assert(!sample.safeParse({ ...row, ports: [{}] }).success);
});
import { chartRows } from "../src/model.ts";
test("long gaps break the trace without adding a measurement", () => {
  const rows = demo().history(0).slice(0, 5);
  rows[4].ts += 800;
  const chart = chartRows(rows);
  assert.equal(chart[4].cpu, null);
  assert.deepEqual(
    chart.filter((s) => s.cpu !== null),
    rows,
  );
});
