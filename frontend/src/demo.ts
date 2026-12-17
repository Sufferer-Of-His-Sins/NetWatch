import { now, type Sample, type Device } from "./model.ts";
export function demo() {
  const end = now();
  const devices: Device[] = Array.from({ length: 48 }, (_, i) => ({
    device_id:
      ["SW", "RT", "ONT", "FW"][i < 22 ? 0 : i < 34 ? 1 : i < 44 ? 2 : 3] +
      "-" +
      (i % 2 ? "EDGE" : "CORE") +
      "-" +
      String(i + 1).padStart(2, "0"),
    type: i < 22 ? "switch" : i < 34 ? "router" : i < 44 ? "ont" : "firewall",
    online: ![3, 24, 39].includes(i),
    last_seen: end - ([3, 24, 39].includes(i) ? i * 86 : i % 10),
    firmware: "2.4." + (i % 9),
  }));
  const history = (i: number): Sample[] =>
    Array.from({ length: 61 }, (_, j) => ({
      ts: devices[i].last_seen - (60 - j) * 15,
      uptime: 534990 + i * 100 + j * 15,
      cpu: Math.round(
        34 +
          10 * Math.sin(j / 3 + i) +
          8 * Math.cos(j * 2.35) +
          19 * Math.sin(j / 6) ** 12,
      ),
      ram: Math.round(
        57 + 6 * Math.cos(j / 4 + i) + 4 * Math.sin(j * 1.6) + j / 6,
      ),
      ports: Array.from({ length: 8 }, (_, k) => ({
        id: k + 1,
        state: k === 5 || (k === 7 && j > 45) ? "down" : "up",
        rx: 44520 + k * 100 + j,
        tx: 12450 + k * 33 + j,
      })),
    }));
  const events = [3, 0, 24, 1, 39, 12, 16].map((i, j) => ({
    device_id: devices[i].device_id,
    kind: [
      "device_down",
      "cpu_high",
      "device_down",
      "device_up",
      "device_down",
      "port_down",
      "ram_high",
    ][j],
    ts: end - [258, 754, 2064, 2400, 3354, 4500, 5100][j],
    details: [{}, { cpu: 92 }, {}, {}, {}, { port: 6 }, { ram: 91 }][j],
  }));
  return { devices, events, history, end };
}
